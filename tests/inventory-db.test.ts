import { deleteTestHousehold } from './database-cleanup';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectDatabase, databaseOptions } from '../scripts/database.mjs';
import { migrate } from '../scripts/migrate.mjs';
import { deleteMeal, saveMeal } from '../src/lib/server/calendar';
import { acceptInvitation, createHousehold, createInvitation } from '../src/lib/server/households';
import {
  addStock, cookedBatch, discardStock, inventorySnapshot, planPreparation, reserveStock
} from '../src/lib/server/inventory';
import { mealRecord, registerMeal, type RecordInput } from '../src/lib/server/meal-record';

const suffix = randomUUID();
const owner = { id: `owner-${suffix}`, username: `owner-${suffix}` };
const partner = { id: `partner-${suffix}`, username: `partner-${suffix}` };
const date = '2027-01-05';

describe.skipIf(!process.env.TEST_DB_HOST)('inventario con MariaDB', () => {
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
    const id = await createHousehold(db, owner.id, 'Nuestra cocina', 'America/Lima');
    homes.push(id);
    return id;
  }

  async function meal(household: string, name: string, day = date, participants = [owner.id]) {
    const result = await saveMeal(db, household, owner.id, { name, date: day, slot: 'lunch', participants });
    if (result.code !== 'saved') throw new Error('No se pudo crear la comida de prueba.');
    return result.id;
  }

  function record(overrides: Partial<RecordInput> = {}): RecordInput {
    return { revision: 0, participants: [owner.id], usage: [], outputs: [], confirmLosses: [], ...overrides };
  }

  const output = (name: string, total: number, served: number) => ({
    preparationId: null, name, mode: 'yield' as const, total, served, location: 'refrigerador' as const, target: '2027-01-08'
  });

  it('convierte solo la mitad de las pechugas y lleva cuentas independientes por preparación', async () => {
    const id = await home();
    const raw = (await addStock(db, id, owner.id, { kind: 'raw', name: 'Pechuga', unit: 'piezas', date, location: 'refrigerador', target: null }, 4000))!;
    const cooking = await meal(id, 'Pollo y ensalada');
    const actual = record({ usage: [{ batchId: raw, quantity: 2000 }], outputs: [output('Pollo', 4000, 2000), output('Ensalada', 9000, 1000)] });
    expect(await registerMeal(db, id, owner.id, cooking, actual)).toEqual({ code: 'saved' });
    expect(await registerMeal(db, id, owner.id, cooking, actual)).toEqual({ code: 'stale' });
    expect((await inventorySnapshot(db, id)).stock).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Pechuga', balance: 2000 }),
      expect.objectContaining({ name: 'Pollo', balance: 2000 }),
      expect.objectContaining({ name: 'Ensalada', balance: 8000 })
    ]));
    const prepared = (await inventorySnapshot(db, id)).preparations.find((prep) => prep.name === 'Pollo')!;
    const salad = (await inventorySnapshot(db, id)).preparations.find((prep) => prep.name === 'Ensalada')!;
    expect(await registerMeal(db, id, owner.id, cooking, {
      ...actual, revision: 1, outputs: [
        { ...output('Pollo', 4000, 3000), preparationId: prepared.id },
        { ...output('Ensalada', 9000, 1000), preparationId: salad.id }
      ]
    })).toEqual({ code: 'saved' });
    expect((await inventorySnapshot(db, id)).stock.find((lot) => lot.id === prepared.batchId)?.balance).toBe(1000);
    expect((await mealRecord(db, id, cooking)).totals).toContainEqual({ kind: 'consume', batchId: prepared.batchId, delta: -3000 });
  });

  it('registra solo sobrantes y puede descontar crudos sin volver a restar lo servido', async () => {
    const id = await home();
    const raw = (await addStock(db, id, owner.id, { kind: 'raw', name: 'Pechuga', unit: 'piezas', date, location: 'refrigerador', target: null }, 4000))!;
    const leftoverOnly = { ...output('Pollo', 2000, 0), mode: 'leftovers' as const };
    const first = await meal(id, 'Registro rápido');
    expect(await registerMeal(db, id, owner.id, first, record({
      usage: [{ batchId: raw, quantity: 2000 }], outputs: [leftoverOnly]
    }))).toEqual({ code: 'saved' });
    const second = await meal(id, 'Otro registro');
    expect(await registerMeal(db, id, owner.id, second, record({
      outputs: [{ ...leftoverOnly, name: 'Ensalada' }]
    }))).toEqual({ code: 'saved' });
    expect((await inventorySnapshot(db, id)).stock).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: raw, balance: 2000 }),
      expect.objectContaining({ name: 'Pollo', balance: 2000 }),
      expect.objectContaining({ name: 'Ensalada', balance: 2000 })
    ]));
  });

  it('resuelve una previsión con rendimiento menor y libera reservas al consumir menos o cancelar', async () => {
    const id = await home();
    const cooking = await meal(id, 'Preparar pollo');
    const next = await meal(id, 'Reutilizar pollo', '2027-01-07');
    expect(await planPreparation(db, id, owner.id, cooking, 'Pollo', 4000)).toBe(true);
    const prep = (await inventorySnapshot(db, id)).preparations[0];
    expect(await reserveStock(db, id, owner.id, next, { kind: 'prep', id: prep.id }, 2000)).toBe('saved');
    expect(await registerMeal(db, id, owner.id, cooking, record({
      outputs: [{ ...output('Pollo', 3000, 2000), preparationId: prep.id }]
    }))).toEqual({ code: 'saved' });
    const physical = await inventorySnapshot(db, id);
    expect(physical.reservations[0]).toMatchObject({ mealId: next, quantity: 2000, filled: 1000, anticipated: false });
    expect(await deleteMeal(db, id, owner.id, next)).toBe(true);
    expect((await inventorySnapshot(db, id)).stock[0]).toMatchObject({ balance: 1000, free: 1000 });

    const batch = (await addStock(db, id, owner.id, cookedBatch('Sopa', date, 'refrigerador', null), 2000))!;
    const lunch = await meal(id, 'Sopa del jueves', '2027-01-07');
    expect(await reserveStock(db, id, owner.id, lunch, { kind: 'batch', id: batch }, 2000)).toBe('saved');
    expect(await registerMeal(db, id, owner.id, lunch, record({ usage: [{ batchId: batch, quantity: 1000 }] }))).toEqual({ code: 'saved' });
    expect((await inventorySnapshot(db, id)).stock.find((lot) => lot.id === batch)).toMatchObject({ balance: 1000, free: 1000 });
  });

  it('pide autorización si el consumo toma otra reserva, y el descarte reduce los saldos', async () => {
    const id = await home();
    const batch = (await addStock(db, id, owner.id, cookedBatch('Pollo', date, 'refrigerador', '2027-01-06'), 3000))!;
    const first = await meal(id, 'Hoy');
    const second = await meal(id, 'Almuerzo del jueves', '2027-01-07');
    expect(await reserveStock(db, id, owner.id, second, { kind: 'batch', id: batch }, 2000)).toBe('saved');
    const actual = record({ usage: [{ batchId: batch, quantity: 2000 }] });
    expect(await registerMeal(db, id, owner.id, first, actual)).toEqual({
      code: 'reserved', affected: [{ id: second, name: 'Almuerzo del jueves' }]
    });
    expect(await registerMeal(db, id, owner.id, first, { ...actual, confirmLosses: [second] })).toEqual({ code: 'saved' });
    expect((await inventorySnapshot(db, id)).reservations[0]).toMatchObject({ filled: 1000, afterTarget: true });
    expect(await discardStock(db, id, owner.id, batch, 1000)).toBe(true);
    const discarded = await inventorySnapshot(db, id);
    expect(discarded.stock[0]).toMatchObject({ balance: 0, reserved: 0 });
    expect(discarded.reservations[0]).toMatchObject({ filled: 0 });
  });

  it('serializa reservas de dos usuarios y rechaza accesos desde otro hogar', async () => {
    const id = await home();
    const invitation = await createInvitation(db, id, owner.id, partner.username);
    await acceptInvitation(db, invitation!, partner);
    const batch = (await addStock(db, id, owner.id, cookedBatch('Sopa', date, 'refrigerador', null), 1000))!;
    const one = await meal(id, 'Álex', '2027-01-06');
    const two = await meal(id, 'Cris', '2027-01-07', [partner.id]);
    const source = { kind: 'batch' as const, id: batch };
    const competing = await Promise.all([
      reserveStock(db, id, owner.id, one, source, 1000), reserveStock(db, id, partner.id, two, source, 1000)
    ]);
    expect(competing.sort()).toEqual(['saved', 'unavailable']);
    const other = await home();
    expect(await discardStock(db, other, owner.id, batch, 1000)).toBeNull();
    expect(await reserveStock(db, other, owner.id, one, source, 1000)).toBeNull();
    expect(await registerMeal(db, other, owner.id, one, record())).toEqual({ code: 'missing' });
  });
});
