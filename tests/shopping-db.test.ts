import { deleteTestHousehold } from './database-cleanup';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectDatabase, databaseOptions } from '../scripts/database.mjs';
import { migrate } from '../scripts/migrate.mjs';
import { calendarWeek } from '../src/lib/calendar';
import { groupShoppingNeeds } from '../src/lib/shopping';
import { deleteMeal, saveMeal } from '../src/lib/server/calendar';
import { acceptInvitation, createHousehold, createInvitation } from '../src/lib/server/households';
import { inventorySnapshot, planPreparation, removePreparation } from '../src/lib/server/inventory';
import {
  addShoppingNeed, listShoppingNeeds, listShoppingPurchases, registerPurchase, removeShoppingNeed, updateShoppingNeed
} from '../src/lib/server/shopping';

const suffix = randomUUID();
const owner = { id: `owner-${suffix}`, username: `owner-${suffix}` };
const partner = { id: `partner-${suffix}`, username: `partner-${suffix}` };
const initialWeek = calendarWeek('2027-01-04');
const nextWeek = calendarWeek('2027-01-11');
const lettuce = { product: 'Lechuga', unit: 'piezas', quantity: 1000 };
const chicken = { product: 'Pechuga', unit: 'piezas', quantity: 2000 };
const stock = { location: 'refrigerador' as const, target: '2027-01-07' };

describe.skipIf(!process.env.TEST_DB_HOST)('compras compartidas con MariaDB', () => {
  let db: ReturnType<typeof connectDatabase>;
  let migrated = false;
  const homes: string[] = [];

  beforeAll(async () => {
    db = connectDatabase(databaseOptions(process.env, 'TEST_'));
    await migrate(db);
    migrated = true;
    for (const person of [owner, partner]) {
      await sql`INSERT INTO \`user\` (id, name, username, email) VALUES (${person.id}, ${person.id}, ${person.username}, ${person.username + "@example.test"})`.execute(db);
    }
  });

  afterAll(async () => {
    if (!db) return;
    try {
      if (migrated) {
        for (const id of homes) await deleteTestHousehold(db, id);
        await sql`DELETE FROM \`user\` WHERE id IN (${owner.id}, ${partner.id})`.execute(db);
      }
    } finally { await db.destroy(); }
  });

  async function home() {
    const id = await createHousehold(db, owner.id, 'Nuestra compra', 'America/Lima');
    homes.push(id);
    return id;
  }

  async function meal(householdId: string, name: string, date = '2027-01-05') {
    const result = await saveMeal(db, householdId, owner.id, { name, date, slot: 'lunch', participants: [owner.id] });
    if (result.code !== 'saved') throw new Error('No se pudo crear la comida de prueba.');
    return result.id;
  }

  function purchase(item = lettuce, overrides = {}) {
    return { ...item, id: randomUUID(), week: initialWeek.start, date: initialWeek.start, ...overrides };
  }

  it('comparte los pendientes y aplica compras parciales sin duplicar la cobertura', async () => {
    const id = await home();
    const token = (await createInvitation(db, id, owner.id, partner.username))!;
    await acceptInvitation(db, token, partner);
    const early = await meal(id, 'Ensalada de martes');
    const later = await meal(id, 'Ensalada de jueves', '2027-01-07');
    const earlierNeed = await addShoppingNeed(db, id, owner.id, { mealId: early }, lettuce);
    const laterNeed = await addShoppingNeed(db, id, partner.id, { mealId: later }, lettuce);
    const concurrentPurchase = purchase();
    await Promise.all([
      registerPurchase(db, id, partner.id, concurrentPurchase), registerPurchase(db, id, owner.id, concurrentPurchase)
    ]);
    expect(groupShoppingNeeds(await listShoppingNeeds(db, id, initialWeek))).toMatchObject([
      { product: 'Lechuga', pending: 1000, needs: [{ id: laterNeed }] }
    ]);
    expect((await listShoppingNeeds(db, id, initialWeek)).find(({ id: needId }) => needId === earlierNeed)?.covered).toBe(1000);
    expect(await listShoppingPurchases(db, id, initialWeek.start)).toHaveLength(1);
    expect(await inventorySnapshot(db, id)).toMatchObject({ stock: [] });
  });

  it('registra el paquete completo en inventario y reserva solo lo asignado', async () => {
    const id = await home();
    const dinner = await meal(id, 'Pollo');
    const need = (await addShoppingNeed(db, id, owner.id, { mealId: dinner }, chicken))!;
    const receipt = purchase(chicken, { quantity: 4000, stock });
    expect(await registerPurchase(db, id, owner.id, receipt)).toBe(await registerPurchase(db, id, owner.id, receipt));
    expect((await inventorySnapshot(db, id)).stock).toMatchObject([{ name: 'Pechuga', balance: 4000, reserved: 2000, free: 2000 }]);
    expect(groupShoppingNeeds(await listShoppingNeeds(db, id, initialWeek))).toEqual([]);
    expect(await updateShoppingNeed(db, id, owner.id, need, { ...chicken, quantity: 1000 })).toBe('saved');
    expect((await inventorySnapshot(db, id)).stock).toMatchObject([{ balance: 4000, reserved: 1000, free: 3000 }]);
    expect(await removeShoppingNeed(db, id, owner.id, need)).toBe(true);
    expect((await inventorySnapshot(db, id)).stock).toMatchObject([{ balance: 4000, reserved: 0, free: 4000 }]);
    expect(await listShoppingPurchases(db, id, initialWeek.start)).toMatchObject([{ quantity: 4000, coverage: [{ quantity: 2000 }] }]);
  });

  it('mueve solo el pendiente con la comida y conserva la compra al cancelarla', async () => {
    const id = await home();
    const dinner = await meal(id, 'Pollo');
    await addShoppingNeed(db, id, owner.id, { mealId: dinner }, chicken);
    await addShoppingNeed(db, id, owner.id, { week: initialWeek.start }, { ...lettuce, product: 'Café' });
    await registerPurchase(db, id, owner.id, purchase(chicken, { quantity: 1000, stock }));
    await saveMeal(db, id, owner.id, { name: 'Pollo', date: nextWeek.start, slot: 'lunch', participants: [owner.id] }, dinner);
    expect(groupShoppingNeeds(await listShoppingNeeds(db, id, initialWeek))).toMatchObject([{ product: 'Café' }]);
    expect(groupShoppingNeeds(await listShoppingNeeds(db, id, nextWeek))).toMatchObject([{ product: 'Pechuga', pending: 1000 }]);
    await deleteMeal(db, id, owner.id, dinner);
    expect(await listShoppingNeeds(db, id, nextWeek)).toEqual([]);
    expect(await listShoppingPurchases(db, id, initialWeek.start)).toMatchObject([{ quantity: 1000 }]);
    expect((await inventorySnapshot(db, id)).stock).toMatchObject([{ balance: 1000, reserved: 0 }]);
  });

  it('quita una preparación, libera la tanda comprada y conserva el historial', async () => {
    const id = await home();
    const dinner = await meal(id, 'Cena de prueba');
    await planPreparation(db, id, owner.id, dinner, 'Ensalada', 4000);
    const { preparations: [prep] } = await inventorySnapshot(db, id);
    await addShoppingNeed(db, id, owner.id, { mealId: dinner, preparationId: prep.id }, lettuce);
    await registerPurchase(db, id, owner.id, purchase(lettuce, { stock }));
    expect(await removePreparation(db, id, owner.id, dinner, prep.id)).toBe(true);
    expect(await listShoppingNeeds(db, id, initialWeek)).toEqual([]);
    expect((await inventorySnapshot(db, id)).stock[0]).toMatchObject({ balance: 1000, free: 1000 });
    expect(await listShoppingPurchases(db, id, initialWeek.start)).toMatchObject([
      { coverage: [{ quantity: 1000, source: 'Cena de prueba · Ensalada' }] }
    ]);
  });

  it('registra dos compras genuinas concurrentes sin cubrir dos veces y aísla los hogares', async () => {
    const id = await home();
    const other = await home();
    const need = (await addShoppingNeed(db, id, owner.id, { week: initialWeek.start }, lettuce))!;
    const first = purchase();
    const second = purchase();
    expect(await registerPurchase(db, id, partner.id, first)).toBeNull();
    expect(await updateShoppingNeed(db, other, owner.id, need, lettuce)).toBeNull();
    expect(await removeShoppingNeed(db, other, owner.id, need)).toBeNull();
    await Promise.all([registerPurchase(db, id, owner.id, first), registerPurchase(db, id, owner.id, second)]);
    const purchases = await listShoppingPurchases(db, id, initialWeek.start);
    expect(purchases).toHaveLength(2);
    expect(purchases.flatMap(({ coverage }) => coverage)).toEqual([{ quantity: 1000, source: null }]);
  });
});
