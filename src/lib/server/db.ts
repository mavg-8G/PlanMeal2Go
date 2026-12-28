import { env } from '$env/dynamic/private';
import { connectDatabase, databaseOptions } from '../../../scripts/database.mjs';

export type Database = ReturnType<typeof connectDatabase>;
let connection: Database | undefined;

export function database() {
  return connection ??= connectDatabase(databaseOptions(env));
}

export async function closeDatabase() {
  await connection?.destroy();
}
