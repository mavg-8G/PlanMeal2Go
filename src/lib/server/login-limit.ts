import { sql } from 'kysely';
import type { Database } from './db';

export async function allowLogin(db: Database, username: string) {
  return db.transaction().execute(async (transaction) => {
    await sql`
      INSERT INTO login_attempts (username, attempts, window_end)
      VALUES (${username}, 0, UTC_TIMESTAMP(3) + INTERVAL 15 MINUTE)
      ON DUPLICATE KEY UPDATE username = VALUES(username)
    `.execute(transaction);

    const { numAffectedRows } = await sql`
      UPDATE login_attempts
      SET attempts = CASE WHEN window_end > UTC_TIMESTAMP(3) THEN attempts + 1 ELSE 1 END,
          window_end = CASE WHEN window_end > UTC_TIMESTAMP(3) THEN window_end
                            ELSE UTC_TIMESTAMP(3) + INTERVAL 15 MINUTE END
      WHERE username = ${username} AND (window_end <= UTC_TIMESTAMP(3) OR attempts < 10)
    `.execute(transaction);
    return numAffectedRows === 1n;
  });
}

export async function clearLoginAttempts(db: Database, username: string) {
  await sql`DELETE FROM login_attempts WHERE username = ${username}`.execute(db);
}
