import { sql } from 'kysely';
import type { Database } from './db';

export async function allowLogin(db: Database, email: string) {
  return db.transaction().execute(async (transaction) => {
    await sql`
      INSERT INTO login_attempts (email, attempts, window_end)
      VALUES (${email}, 0, UTC_TIMESTAMP(3) + INTERVAL 15 MINUTE)
      ON DUPLICATE KEY UPDATE email = VALUES(email)
    `.execute(transaction);

    const { numAffectedRows } = await sql`
      UPDATE login_attempts
      SET attempts = CASE WHEN window_end > UTC_TIMESTAMP(3) THEN attempts + 1 ELSE 1 END,
          window_end = CASE WHEN window_end > UTC_TIMESTAMP(3) THEN window_end
                            ELSE UTC_TIMESTAMP(3) + INTERVAL 15 MINUTE END
      WHERE email = ${email} AND (window_end <= UTC_TIMESTAMP(3) OR attempts < 10)
    `.execute(transaction);
    return numAffectedRows === 1n;
  });
}

export async function clearLoginAttempts(db: Database, email: string) {
  await sql`DELETE FROM login_attempts WHERE email = ${email}`.execute(db);
}
