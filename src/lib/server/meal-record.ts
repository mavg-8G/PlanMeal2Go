import { sql } from 'kysely';
import { maxQuantity, stockLosses, type OutputMode, type StockLocation } from '../inventory';
import { replaceMealParticipants } from './calendar';
import type { Database } from './db';
import { listHouseholdMembers } from './households';
import { cookedBatch, insertBatch, inventoryMeal, inventorySnapshot, lockedInventory, stockMovement } from './inventory';

type Usage = { batchId: string; quantity: number };
type Output = {
  preparationId: string | null; name: string; mode: OutputMode;
  total: number; served: number; location: StockLocation; target: string | null;
};
export type RecordInput = {
  revision: number; participants: string[]; usage: Usage[]; outputs: Output[]; confirmLosses: string[];
};

type Totals = { batchId: string; kind: 'consume' | 'yield'; delta: number };

export async function mealRecord(db: Database, householdId: string, mealId: string) {
  const { rows: totals } = await sql<Totals>`
    SELECT batch_id AS batchId, kind, CONVERT(int, SUM(CONVERT(bigint, delta_milli))) AS delta
    FROM dbo.inventory_movements WHERE household_id = ${householdId} AND meal_id = ${mealId}
    GROUP BY batch_id, kind
  `.execute(db);
  const { rows: diners } = await sql<{ id: string; name: string }>`
    SELECT d.user_id AS id, d.name FROM dbo.meal_record_diners AS d
    WHERE d.household_id = ${householdId} AND d.meal_id = ${mealId}
  `.execute(db);
  const { rows: planned } = await sql<{ id: string }>`
    SELECT user_id AS id FROM dbo.meal_participants WHERE household_id = ${householdId} AND meal_id = ${mealId}
  `.execute(db);
  return { totals, diners, participants: (diners.length ? diners : planned).map(({ id }) => id) };
}

export async function registerMeal(db: Database, householdId: string, userId: string, mealId: string, record: RecordInput) {
  return lockedInventory(db, householdId, userId, async (transaction) => {
    const meal = await inventoryMeal(transaction, householdId, mealId);
    if (!meal) return { code: 'missing' } as const;
    if (meal.revision !== record.revision) return { code: 'stale' } as const;
    const members = new Map((await listHouseholdMembers(transaction, householdId)).map(({ id, name }) => [id, name]));
    const previous = await mealRecord(transaction, householdId, meal.id);
    const dinerNames = new Map([...previous.diners.map(({ id, name }) => [id, name] as const), ...members]);
    const participants = [...new Set(record.participants)];
    if (!participants.length || participants.some((id) => !dinerNames.has(id))) return { code: 'participants' } as const;

    const snapshot = await inventorySnapshot(transaction, householdId);
    const preparations = new Map(snapshot.preparations.filter((p) => p.mealId === meal.id).map((p) => [p.id, p]));
    const ownBatches = new Set([...preparations.values()].map(({ batchId }) => batchId));
    const stock = new Map(snapshot.stock.map((batch) => [batch.id, batch]));
    const yields = new Map<string, number>();
    const consumed = new Map<string, number>();
    const oldYields = new Map(previous.totals.filter((total) => total.kind === 'yield').map((total) => [total.batchId, total.delta]));
    const oldConsumed = new Map(previous.totals.filter((total) => total.kind === 'consume').map((total) => [total.batchId, -total.delta]));
    for (const use of record.usage) {
      const batch = stock.get(use.batchId);
      if (!batch || ownBatches.has(use.batchId) || consumed.has(use.batchId) || use.quantity <= 0 ||
        (batch.kind === 'cooked' && use.quantity % 1000)) return { code: 'usage' } as const;
      consumed.set(use.batchId, use.quantity);
    }

    const included = new Set<string>();
    for (const output of record.outputs) {
      const prep = output.preparationId ? preparations.get(output.preparationId) : undefined;
      if (output.total < 0 || output.total > maxQuantity || output.served < 0 || output.served > output.total ||
          output.total % 1000 || output.served % 1000 || (output.mode === 'leftovers' && output.served) ||
          (output.preparationId && (!prep || included.has(output.preparationId)))) return { code: 'output' } as const;
      if (prep) included.add(prep.id);
      if (prep?.batchId) {
        yields.set(prep.batchId, output.total);
        consumed.set(prep.batchId, output.served);
      }
    }
    if ([...preparations.values()].some((p) => !included.has(p.id))) return { code: 'output' } as const;

    const nextBalances = new Map<string, number>();
    const changed = new Set([...oldYields.keys(), ...oldConsumed.keys(), ...yields.keys(), ...consumed.keys()]);
    for (const id of changed) {
      const batch = stock.get(id);
      if (!batch) return { code: 'usage' } as const;
      const next = batch.balance + (yields.get(id) ?? 0) - (oldYields.get(id) ?? 0)
        - (consumed.get(id) ?? 0) + (oldConsumed.get(id) ?? 0);
      if (next < 0 || next > maxQuantity) return { code: 'balance', name: batch.name } as const;
      nextBalances.set(id, next);
    }
    const affected = stockLosses(snapshot.reservations, nextBalances, meal.id);
    if (affected.some(({ id }) => !record.confirmLosses.includes(id))) return { code: 'reserved', affected } as const;

    for (const output of record.outputs) {
      const existing = output.preparationId ? preparations.get(output.preparationId) : undefined;
      const lot = cookedBatch(output.name, meal.date, output.location, output.target);
      let batchId = existing?.batchId;
      if (!batchId) {
        batchId = await insertBatch(transaction, householdId, lot);
        changed.add(batchId);
        yields.set(batchId, output.total);
        consumed.set(batchId, output.served);
      } else {
        await sql`
          UPDATE dbo.inventory_batches SET name = ${lot.name}, location = ${lot.location}, target_on = CONVERT(date, ${lot.target}, 23)
          WHERE household_id = ${householdId} AND id = ${batchId}
        `.execute(transaction);
      }
      if (existing) {
        await sql`
          UPDATE dbo.meal_preparations SET name = ${output.name}, batch_id = ${batchId}, entry_mode = ${output.mode}
          WHERE household_id = ${householdId} AND meal_id = ${meal.id} AND id = ${existing.id}
        `.execute(transaction);
      } else {
        await sql`
          INSERT INTO dbo.meal_preparations (household_id, meal_id, name, batch_id, entry_mode)
          VALUES (${householdId}, ${meal.id}, ${output.name}, ${batchId}, ${output.mode})
        `.execute(transaction);
      }
    }
    for (const id of changed) {
      await stockMovement(transaction, householdId, id, 'yield', (yields.get(id) ?? 0) - (oldYields.get(id) ?? 0), meal.id);
      await stockMovement(transaction, householdId, id, 'consume', (oldConsumed.get(id) ?? 0) - (consumed.get(id) ?? 0), meal.id);
    }
    await replaceMealParticipants(transaction, householdId, meal.id, participants.filter((id) => members.has(id)));
    await sql`DELETE FROM dbo.meal_record_diners WHERE household_id = ${householdId} AND meal_id = ${meal.id}`.execute(transaction);
    for (const id of participants) {
      await sql`
        INSERT INTO dbo.meal_record_diners (household_id, meal_id, user_id, name)
        VALUES (${householdId}, ${meal.id}, ${id}, ${dinerNames.get(id)!})
      `.execute(transaction);
    }
    await sql`
      UPDATE dbo.meals SET status = N'completed', completed_at = COALESCE(completed_at, SYSUTCDATETIME()),
        record_revision = record_revision + 1
      WHERE household_id = ${householdId} AND id = ${meal.id}
    `.execute(transaction);
    return { code: 'saved' } as const;
  });
}
