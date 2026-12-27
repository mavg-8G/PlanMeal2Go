import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { MealSlot } from '../calendar';
import {
  allocateStock, compareSchedule, portions, stockByTarget,
  type Allocation, type Batch, type MealStatus, type Preparation
} from '../inventory';
import type { Database } from './db';
import { isUuid } from './forms';
import { householdForMember, lockHousehold } from './households';
import { archivePreparationNeeds } from './shopping-reservations';

export type BatchInfo = Omit<Batch, 'id' | 'balance'>;
export type InventoryMeal = {
  id: string; name: string; date: string; slot: MealSlot; status: MealStatus; revision: number;
};

export async function lockedInventory<T>(
  db: Database, householdId: string, userId: string,
  work: (transaction: Database, household: NonNullable<Awaited<ReturnType<typeof householdForMember>>>) => Promise<T>
) {
  if (!isUuid(householdId)) return null;
  return db.transaction().execute(async (transaction) => {
    await lockHousehold(transaction, householdId);
    const household = await householdForMember(transaction, householdId, userId);
    if (!household) return null;
    return work(transaction, household);
  });
}

export async function inventoryMeal(db: Database, householdId: string, mealId: string) {
  if (!isUuid(mealId)) return null;
  const { rows } = await sql<InventoryMeal>`
    SELECT id, name, CONVERT(char(10), meal_date, 23) AS [date], slot, status, record_revision AS revision
    FROM dbo.meals WHERE household_id = ${householdId} AND id = ${mealId} AND status <> N'cancelled'
  `.execute(db);
  return rows[0] ?? null;
}

export async function inventorySnapshot(db: Database, householdId: string) {
  const { rows: batches } = await sql<Batch>`
    SELECT b.id, b.kind, b.name, b.unit, b.location, CONVERT(char(10), b.stocked_on, 23) AS [date],
      CONVERT(char(10), b.target_on, 23) AS target, CONVERT(int, COALESCE(s.balance, 0)) AS balance
    FROM dbo.inventory_batches AS b
    LEFT JOIN (
      SELECT batch_id, SUM(CONVERT(bigint, delta_milli)) AS balance
      FROM dbo.inventory_movements WHERE household_id = ${householdId} GROUP BY batch_id
    ) AS s ON s.batch_id = b.id
    WHERE b.household_id = ${householdId}
  `.execute(db);
  const { rows: preparations } = await sql<Preparation>`
    SELECT p.id, p.meal_id AS mealId, m.name AS mealName, m.status, m.slot, CONVERT(char(10), m.meal_date, 23) AS [date],
      p.name, p.expected_milli AS expected, p.batch_id AS batchId, p.entry_mode AS mode
    FROM dbo.meal_preparations AS p JOIN dbo.meals AS m ON m.household_id = p.household_id AND m.id = p.meal_id
    WHERE p.household_id = ${householdId} AND p.archived_at IS NULL
  `.execute(db);
  const { rows: allocations } = await sql<Allocation>`
    SELECT a.id, a.meal_id AS mealId, m.name AS mealName, CONVERT(char(10), m.meal_date, 23) AS [date], m.slot,
      a.batch_id AS batchId, a.preparation_id AS preparationId, a.quantity_milli AS quantity, a.created_at AS created
    FROM dbo.meal_allocations AS a JOIN dbo.meals AS m ON m.household_id = a.household_id AND m.id = a.meal_id
    WHERE a.household_id = ${householdId} AND m.status = N'planned'
  `.execute(db);
  return { ...allocateStock(batches, preparations, allocations), preparations };
}

export async function insertBatch(db: Database, householdId: string, lot: BatchInfo, id: string = randomUUID()) {
  const { rows: [batch] } = await sql<{ id: string }>`
    INSERT INTO dbo.inventory_batches (id, household_id, kind, name, unit, stocked_on, location, target_on) OUTPUT inserted.id
    VALUES (${id}, ${householdId}, ${lot.kind}, ${lot.name}, ${lot.unit}, CONVERT(date, ${lot.date}, 23),
      ${lot.location}, CONVERT(date, ${lot.target}, 23))
  `.execute(db);
  return batch.id;
}

export async function stockMovement(
  db: Database, householdId: string, batchId: string, kind: 'entry' | 'yield' | 'consume' | 'discard',
  delta: number, mealId: string | null = null
) {
  if (!delta) return;
  await sql`
    INSERT INTO dbo.inventory_movements (household_id, batch_id, meal_id, kind, delta_milli)
    VALUES (${householdId}, ${batchId}, ${mealId}, ${kind}, ${delta})
  `.execute(db);
}

export function addStock(db: Database, householdId: string, userId: string, lot: BatchInfo, quantity: number, receipt: string = randomUUID()) {
  if (!isUuid(receipt) || quantity <= 0 || (lot.kind === 'cooked' && quantity % 1000)) return null;
  return lockedInventory(db, householdId, userId, async (transaction) => {
    const existing = await sql<{ id: string }>`
      SELECT id FROM dbo.inventory_batches WHERE household_id = ${householdId} AND id = ${receipt}
    `.execute(transaction);
    if (existing.rows.length) return existing.rows[0].id;
    const id = await insertBatch(transaction, householdId, lot, receipt);
    await stockMovement(transaction, householdId, id, 'entry', quantity);
    return id;
  });
}

export function updateStock(
  db: Database, householdId: string, userId: string, batchId: string, location: Batch['location'], target: string | null
) {
  if (!isUuid(batchId)) return null;
  return lockedInventory(db, householdId, userId, async (transaction) => {
    const { rows } = await sql`
      UPDATE dbo.inventory_batches SET location = ${location}, target_on = CONVERT(date, ${target}, 23)
      OUTPUT inserted.id WHERE household_id = ${householdId} AND id = ${batchId}
    `.execute(transaction);
    return rows.length === 1;
  });
}

export function discardStock(db: Database, householdId: string, userId: string, batchId: string, quantity: number) {
  if (!isUuid(batchId)) return null;
  return lockedInventory(db, householdId, userId, async (transaction) => {
    const { stock } = await inventorySnapshot(transaction, householdId);
    const batch = stock.find(({ id }) => id === batchId);
    if (!batch) return null;
    if (quantity <= 0 || quantity > batch.balance || (batch.kind === 'cooked' && quantity % 1000)) return false;
    await stockMovement(transaction, householdId, batch.id, 'discard', -quantity);
    return true;
  });
}

export function planPreparation(
  db: Database, householdId: string, userId: string, mealId: string, name: string, expected: number | null, id?: string
) {
  if (id && !isUuid(id)) return null;
  return lockedInventory(db, householdId, userId, async (transaction) => {
    const meal = await inventoryMeal(transaction, householdId, mealId);
    if (meal?.status !== 'planned') return null;
    const statement = id
      ? sql`UPDATE dbo.meal_preparations SET name = ${name}, expected_milli = ${expected} OUTPUT inserted.id
          WHERE household_id = ${householdId} AND meal_id = ${meal.id} AND id = ${id} AND archived_at IS NULL`
      : sql`INSERT INTO dbo.meal_preparations (household_id, meal_id, name, expected_milli) OUTPUT inserted.id
          VALUES (${householdId}, ${meal.id}, ${name}, ${expected})`;
    return (await statement.execute(transaction)).rows.length === 1;
  });
}

export function removePreparation(db: Database, householdId: string, userId: string, mealId: string, id: string) {
  if (!isUuid(id)) return null;
  return lockedInventory(db, householdId, userId, async (transaction) => {
    const meal = await inventoryMeal(transaction, householdId, mealId);
    if (meal?.status !== 'planned') return null;
    const { rows } = await sql`
      UPDATE dbo.meal_preparations SET archived_at = SYSUTCDATETIME() OUTPUT inserted.id
      WHERE household_id = ${householdId} AND meal_id = ${meal.id} AND id = ${id} AND archived_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM dbo.meal_allocations WHERE preparation_id = ${id})
    `.execute(transaction);
    if (!rows.length) return false;
    await archivePreparationNeeds(transaction, householdId, id);
    return true;
  });
}

export function reserveStock(
  db: Database, householdId: string, userId: string, mealId: string,
  source: { kind: 'batch' | 'prep'; id: string }, quantity: number
) {
  if (!isUuid(source.id)) return null;
  return lockedInventory(db, householdId, userId, async (transaction) => {
    const meal = await inventoryMeal(transaction, householdId, mealId);
    if (meal?.status !== 'planned') return null;
    const { stock, preparations, forecasts, reservations } = await inventorySnapshot(transaction, householdId);
    const prep = source.kind === 'prep' ? preparations.find(({ id }) => id === source.id) : undefined;
    const batch = stock.find(({ id }) => id === (source.kind === 'batch' ? source.id : prep?.batchId));
    if (!batch && !prep) return null;
    if (prep && (prep.mealId === meal.id || prep.status === 'cancelled' || compareSchedule(meal, prep) < 0)) return 'schedule';
    if (quantity <= 0 || ((!batch || batch.kind === 'cooked') && quantity % 1000)) return 'quantity';

    const current = reservations.find((r) => r.mealId === meal.id &&
      (source.kind === 'batch' ? r.batchId === source.id : r.preparationId === source.id));
    const free = batch?.free ?? forecasts.find(({ id }) => id === prep?.id)?.free ?? 0;
    if (quantity > Math.max(current?.quantity ?? 0, free + (current?.filled ?? 0))) return 'unavailable';
    if (current) {
      await sql`UPDATE dbo.meal_allocations SET quantity_milli = ${quantity} WHERE id = ${current.id}`.execute(transaction);
    } else {
      await sql`
        INSERT INTO dbo.meal_allocations (household_id, meal_id, batch_id, preparation_id, quantity_milli)
        VALUES (${householdId}, ${meal.id}, ${source.kind === 'batch' ? source.id : null},
          ${source.kind === 'prep' ? source.id : null}, ${quantity})
      `.execute(transaction);
    }
    return 'saved';
  });
}

export function releaseStock(db: Database, householdId: string, userId: string, mealId: string, allocationId: string) {
  if (!isUuid(allocationId)) return null;
  return lockedInventory(db, householdId, userId, async (transaction) => {
    const meal = await inventoryMeal(transaction, householdId, mealId);
    if (meal?.status !== 'planned') return null;
    const { rows } = await sql`
      DELETE FROM dbo.meal_allocations OUTPUT deleted.id
      WHERE household_id = ${householdId} AND meal_id = ${meal.id} AND id = ${allocationId}
    `.execute(transaction);
    return rows.length === 1;
  });
}

export function supplyOptions(snapshot: Awaited<ReturnType<typeof inventorySnapshot>>, meal: InventoryMeal) {
  const ownBatches = new Set(snapshot.preparations.filter((prep) => prep.mealId === meal.id).map((prep) => prep.batchId));
  const batches = snapshot.stock.filter((batch) => !ownBatches.has(batch.id)).sort(stockByTarget);
  return {
    batches,
    forecasts: snapshot.forecasts.filter((prep) => prep.mealId !== meal.id && compareSchedule(meal, prep) >= 0),
    reservations: snapshot.reservations.filter((entry) => entry.mealId === meal.id)
  };
}

export function cookedBatch(name: string, date: string, location: Batch['location'], target: string | null): BatchInfo {
  return { kind: 'cooked', name, unit: portions, date, location, target };
}
