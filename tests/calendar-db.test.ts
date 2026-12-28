import { deleteTestHousehold } from './database-cleanup';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectDatabase, databaseOptions } from '../scripts/database.mjs';
import { migrate } from '../scripts/migrate.mjs';
import { calendarWeek, type MealInput } from '../src/lib/calendar';
import { deleteMeal, listWeekMeals, saveMeal } from '../src/lib/server/calendar';
import { acceptInvitation, createHousehold, createInvitation, removeMember } from '../src/lib/server/households';

const suffix = randomUUID();
const owner = { id: `owner-${suffix}`, name: 'Álex', username: `owner-${suffix}` };
const partner = { id: `partner-${suffix}`, name: 'Cris', username: `partner-${suffix}` };
const other = { id: `other-${suffix}`, name: 'Sol', username: `other-${suffix}` };
const week = calendarWeek('2027-01-05');

describe.skipIf(!process.env.TEST_DB_HOST)('calendario con MariaDB', () => {
  let db: ReturnType<typeof connectDatabase>;
  let householdId: string;
  let otherHousehold: string;
  let migrated = false;

  beforeAll(async () => {
    db = connectDatabase(databaseOptions(process.env, 'TEST_'));
    await migrate(db);
    migrated = true;
    for (const person of [owner, partner, other]) {
      await sql`INSERT INTO \`user\` (id, name, username, email) VALUES (${person.id}, ${person.name}, ${person.username}, ${person.username + "@example.test"})`.execute(db);
    }
    householdId = await createHousehold(db, owner.id, 'Nuestra casa', 'America/Lima');
    otherHousehold = await createHousehold(db, other.id, 'Otra casa', 'UTC');
    const invitation = await createInvitation(db, householdId, owner.id, partner.username);
    expect(await acceptInvitation(db, invitation!, partner)).toBe(householdId);
  });

  afterAll(async () => {
    if (!db) return;
    try {
      if (migrated) {
        for (const id of [householdId, otherHousehold].filter(Boolean)) {
          await deleteTestHousehold(db, id);
        }
        await sql`DELETE FROM \`user\` WHERE id IN (${owner.id}, ${partner.id}, ${other.id})`.execute(db);
      }
    } finally {
      await db.destroy();
    }
  });

  it('muestra dos almuerzos del mismo día y filtra por comensal sin ocultar a los demás invitados', async () => {
    const dishes: MealInput[] = [
      { name: 'Pollo', date: '2027-01-05', slot: 'lunch', participants: [owner.id] },
      { name: 'Sopa', date: '2027-01-05', slot: 'lunch', participants: [partner.id] },
      { name: 'Ensalada', date: '2027-01-07', slot: 'snack', participants: [owner.id, partner.id] }
    ];
    for (const dish of dishes) expect(await saveMeal(db, householdId, owner.id, dish)).toMatchObject({ code: 'saved' });
    const all = await listWeekMeals(db, householdId, owner.id, week, 'hogar');
    expect(all.map(({ name }) => name).sort()).toEqual(['Ensalada', 'Pollo', 'Sopa']);
    const mine = await listWeekMeals(db, householdId, owner.id, week, 'mi-semana');
    const theirs = await listWeekMeals(db, householdId, partner.id, week, 'mi-semana');
    expect(mine.map(({ name }) => name)).toEqual(['Pollo', 'Ensalada']);
    expect(theirs.map(({ name }) => name)).toEqual(['Sopa', 'Ensalada']);
    expect(theirs[1].participants.map(({ id }) => id)).toEqual([owner.id, partner.id]);
  });

  it('rechaza comensales ajenos y evita consultar, editar o eliminar comidas de otro hogar', async () => {
    const dish: MealInput = { name: 'Privada por hogar', date: '2027-01-09', slot: 'breakfast', participants: [other.id] };
    expect(await saveMeal(db, householdId, owner.id, dish)).toEqual({ code: 'participants' });
    expect(await saveMeal(db, otherHousehold, owner.id, dish)).toEqual({ code: 'missing' });
    expect(await listWeekMeals(db, householdId, other.id, week, 'hogar')).toEqual([]);
    expect(await saveMeal(db, otherHousehold, other.id, dish)).toMatchObject({ code: 'saved' });
    const [saved] = await listWeekMeals(db, otherHousehold, other.id, week, 'hogar');
    expect(await saveMeal(db, householdId, owner.id, { ...dish, participants: [owner.id] }, saved.id)).toEqual({ code: 'missing' });
    expect(await deleteMeal(db, householdId, owner.id, saved.id)).toBe(false);
    expect(await deleteMeal(db, otherHousehold, owner.id, saved.id)).toBe(false);
  });

  it('mueve una comida a otra semana, reemplaza sus comensales y permite eliminarla', async () => {
    const dish: MealInput = { name: 'Avena', date: '2027-01-10', slot: 'breakfast', participants: [owner.id] };
    expect(await saveMeal(db, householdId, owner.id, dish)).toMatchObject({ code: 'saved' });
    const saved = (await listWeekMeals(db, householdId, owner.id, week, 'hogar')).find(({ name }) => name === dish.name)!;
    const edited = { ...dish, name: 'Avena con fruta', date: '2027-01-11', participants: [partner.id] };
    expect(await saveMeal(db, householdId, partner.id, edited, saved.id)).toMatchObject({ code: 'saved' });
    expect((await listWeekMeals(db, householdId, owner.id, week, 'hogar')).some(({ id }) => id === saved.id)).toBe(false);
    const next = calendarWeek(edited.date);
    expect(await listWeekMeals(db, householdId, owner.id, next, 'mi-semana')).toEqual([]);
    expect(await listWeekMeals(db, householdId, partner.id, next, 'mi-semana')).toMatchObject([{ id: saved.id, name: edited.name }]);
    expect(await deleteMeal(db, householdId, partner.id, saved.id)).toBe(true);
    expect(await listWeekMeals(db, householdId, partner.id, next, 'hogar')).toEqual([]);
  });

  it('conserva el menú y retira al comensal cuando sale del hogar', async () => {
    const id = await createHousehold(db, owner.id, 'Casa temporal', 'UTC');
    try {
      const invitation = await createInvitation(db, id, owner.id, partner.username);
      await acceptInvitation(db, invitation!, partner);
      const dish: MealInput = { name: 'Tostadas', date: '2027-01-08', slot: 'snack', participants: [partner.id] };
      expect(await saveMeal(db, id, owner.id, dish)).toMatchObject({ code: 'saved' });
      expect(await removeMember(db, id, owner.id, partner.id)).toBe(true);
      expect(await listWeekMeals(db, id, owner.id, week, 'hogar')).toMatchObject([{ name: 'Tostadas', participants: [] }]);
      expect(await listWeekMeals(db, id, partner.id, week, 'mi-semana')).toEqual([]);
    } finally {
      await deleteTestHousehold(db, id);
    }
  });
});
