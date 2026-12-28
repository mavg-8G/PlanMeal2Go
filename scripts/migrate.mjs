import { readdir, readFile } from 'node:fs/promises';
import { sql } from 'kysely';
import { escape, escapeId } from 'mysql2';
import { connectDatabase, databaseOptions } from './database.mjs';

const directory = new URL('../migrations-mariadb/', import.meta.url);

/** @param {ReturnType<typeof connectDatabase>} db */
export async function migrate(db) {
  await db.connection().execute(async (connection) => {
    const { rows: [lock] } = await sql`SELECT GET_LOCK(CONCAT('planmeal2go:', DATABASE()), 15) AS acquired`.execute(connection);
    if (lock.acquired !== 1) throw new Error('No se pudo bloquear el registro de migraciones.');
    try {
      await sql`CREATE TABLE IF NOT EXISTS schema_migrations (name varchar(255) PRIMARY KEY) ENGINE=InnoDB`.execute(connection);
      const { rows } = await sql`SELECT name FROM schema_migrations`.execute(connection);
      const applied = new Set(rows.map(({ name }) => name));
      const files = (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort();
      for (const name of files) {
        if (applied.has(name)) continue;
        const source = await readFile(new URL(name, directory), 'utf8');
        // Migration files contain plain DDL, with no semicolons inside statements.
        for (const statement of source.split(';').map((part) => part.trim()).filter(Boolean)) {
          await sql.raw(statement).execute(connection);
        }
        await sql`INSERT INTO schema_migrations (name) VALUES (${name})`.execute(connection);
      }
    } finally {
      await sql`SELECT RELEASE_LOCK(CONCAT('planmeal2go:', DATABASE()))`.execute(connection);
    }
  });
}

/** @param {ReturnType<typeof databaseOptions>} options */
export async function ensureDatabase(options) {
  const db = connectDatabase({ ...options, database: 'information_schema' });
  try {
    await sql.raw(`CREATE DATABASE IF NOT EXISTS ${escapeId(options.database, true)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`).execute(db);
  } finally {
    await db.destroy();
  }
}

/** @param {ReturnType<typeof databaseOptions>} app */
async function bootstrap(app) {
  const user = process.env.DB_BOOTSTRAP_USER || 'root';
  const password = process.env.DB_BOOTSTRAP_PASSWORD;
  if (!password) throw new Error('Falta DB_BOOTSTRAP_PASSWORD.');
  if (app.user.toLowerCase() === user.toLowerCase()) {
    throw new Error('El usuario de la aplicación debe ser distinto del usuario de instalación.');
  }
  const admin = { ...app, user, password };
  await ensureDatabase(admin);
  const db = connectDatabase(admin);
  try {
    await migrate(db);
    const account = `${escape(app.user)}@'%'`;
    await sql.raw(`CREATE USER IF NOT EXISTS ${account} IDENTIFIED BY ${escape(app.password)}`).execute(db);
    await sql.raw(`ALTER USER ${account} IDENTIFIED BY ${escape(app.password)}`).execute(db);
    const { rows } = await sql`
      SELECT TABLE_NAME AS name FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
    `.execute(db);
    for (const { name } of rows) {
      const privileges = name === 'schema_migrations' ? 'SELECT' : 'SELECT, INSERT, UPDATE, DELETE';
      const table = `${escapeId(app.database, true)}.${escapeId(name, true)}`;
      await sql.raw(`GRANT ${privileges} ON ${table} TO ${account}`).execute(db);
    }
  } finally {
    await db.destroy();
  }
}

if (import.meta.main) {
  const test = process.argv.includes('--test');
  const options = databaseOptions(process.env, test ? 'TEST_' : '');
  if (process.argv.includes('--bootstrap')) {
    await bootstrap(options);
  } else {
    if (test) await ensureDatabase(options);
    const db = connectDatabase(options);
    try {
      await migrate(db);
    } finally {
      await db.destroy();
    }
  }
  if (process.argv.includes('--serve')) await import('../build/index.js');
}
