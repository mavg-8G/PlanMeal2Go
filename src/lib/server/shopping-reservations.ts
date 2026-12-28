import { sql } from 'kysely';
import type { Database } from './db';

export async function reducePurchaseReservations(
  db: Database, householdId: string, need: { id: string; mealId: string | null; quantity: number }, nextQuantity: number
) {
  if (!need.mealId || nextQuantity >= need.quantity) return;
  const { rows } = await sql<{ batchId: string | null; quantity: number }>`
    SELECT p.batch_id AS batchId, c.quantity_milli AS quantity
    FROM shopping_coverage AS c JOIN shopping_purchases AS p
      ON p.household_id = c.household_id AND p.id = c.purchase_id
    WHERE c.household_id = ${householdId} AND c.need_id = ${need.id}
    ORDER BY p.created_at, p.id
  `.execute(db);

  let before = need.quantity;
  let after = nextQuantity;
  for (const coverage of rows) {
    const original = Math.min(coverage.quantity, before);
    const retained = Math.min(coverage.quantity, after);
    before -= original;
    after -= retained;
    const release = original - retained;
    if (!coverage.batchId || !release) continue;
    await sql`
      DELETE FROM meal_allocations
      WHERE household_id = ${householdId} AND meal_id = ${need.mealId} AND batch_id = ${coverage.batchId}
        AND quantity_milli <= ${release}
    `.execute(db);
    await sql`
      UPDATE meal_allocations SET quantity_milli = quantity_milli - ${release}
      WHERE household_id = ${householdId} AND meal_id = ${need.mealId} AND batch_id = ${coverage.batchId};
    `.execute(db);
  }
}

export async function archivePreparationNeeds(db: Database, householdId: string, preparationId: string) {
  const { rows } = await sql<{ id: string; mealId: string; quantity: number }>`
    SELECT id, meal_id AS mealId, quantity_milli AS quantity FROM shopping_needs
    WHERE household_id = ${householdId} AND preparation_id = ${preparationId} AND archived_at IS NULL
  `.execute(db);
  await sql`
    UPDATE shopping_needs SET archived_at = UTC_TIMESTAMP(3)
    WHERE household_id = ${householdId} AND preparation_id = ${preparationId} AND archived_at IS NULL
  `.execute(db);
  for (const need of rows) await reducePurchaseReservations(db, householdId, need, 0);
}
