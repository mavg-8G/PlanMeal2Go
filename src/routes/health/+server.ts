import { json } from '@sveltejs/kit';
import { sql } from 'kysely';
import { database } from '$lib/server/db';

export async function GET() {
  try {
    await sql`SELECT name FROM schema_migrations LIMIT 1`.execute(database());
    return json({ status: 'ok' });
  } catch {
    return json({ status: 'unavailable' }, { status: 503 });
  }
}
