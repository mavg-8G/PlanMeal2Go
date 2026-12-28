import { sql } from 'kysely';
import type { Database } from '../src/lib/server/db';

export async function deleteTestHousehold(db: Database, id: string) {
  // Delete dependent rows in order because InnoDB checks foreign keys during cascades.
  await db.transaction().execute(async (transaction) => {
    const tables = ['shopping_coverage', 'shopping_purchases', 'shopping_needs', 'inventory_movements',
      'meal_allocations', 'meal_preparations', 'meal_participants', 'meal_record_diners'];
    for (const table of tables) {
      await sql`DELETE FROM ${sql.table(table)} WHERE household_id = ${id}`.execute(transaction);
    }
    await sql`DELETE FROM households WHERE id = ${id}`.execute(transaction);
  });
}
