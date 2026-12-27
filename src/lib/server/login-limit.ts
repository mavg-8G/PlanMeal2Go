import { sql } from 'kysely';
import type { Database } from './db';

export async function allowLogin(db: Database, email: string) {
  return db.transaction().execute(async (transaction) => {
    const { rows: [entry] } = await sql<{ attempts: number; active: boolean }>`
      SELECT attempts, CAST(CASE WHEN window_end > SYSUTCDATETIME() THEN 1 ELSE 0 END AS bit) AS active
      FROM dbo.login_attempts WITH (UPDLOCK, HOLDLOCK) WHERE email = ${email}
    `.execute(transaction);

    if (entry?.active && entry.attempts >= 10) return false;
    if (entry) {
      await sql`
        UPDATE dbo.login_attempts SET attempts = ${entry.active ? entry.attempts + 1 : 1},
        window_end = CASE WHEN ${entry.active} = 1 THEN window_end ELSE DATEADD(minute, 15, SYSUTCDATETIME()) END
        WHERE email = ${email}
      `.execute(transaction);
    } else {
      await sql`
        INSERT INTO dbo.login_attempts (email, attempts, window_end)
        VALUES (${email}, 1, DATEADD(minute, 15, SYSUTCDATETIME()))
      `.execute(transaction);
    }
    return true;
  });
}

export async function clearLoginAttempts(db: Database, email: string) {
  await sql`DELETE FROM dbo.login_attempts WHERE email = ${email}`.execute(db);
}
