import { readdir, readFile } from 'node:fs/promises';
import { sql } from 'kysely';
import { connectDatabase, databaseOptions } from './database.mjs';

const directory = new URL('../migrations/', import.meta.url);
const identifier = (name) => '[' + name.replaceAll(']', ']]') + ']';
const literal = (value) => "N'" + value.replaceAll("'", "''") + "'";

/** @param {ReturnType<typeof connectDatabase>} db */
export async function migrate(db) {
  await db.transaction().execute(async (transaction) => {
    await sql`
      DECLARE @lock_result int;
      EXEC @lock_result = sys.sp_getapplock @Resource = N'planmeal2go-migrations',
        @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 15000;
      IF @lock_result < 0 THROW 51000, 'No se pudo bloquear el registro de migraciones.', 1;
    `.execute(transaction);
    await sql`
      IF OBJECT_ID(N'dbo.schema_migrations', N'U') IS NULL
        CREATE TABLE dbo.schema_migrations ([name] nvarchar(255) PRIMARY KEY);
    `.execute(transaction);
    const { rows } = await sql`SELECT [name] FROM dbo.schema_migrations`.execute(transaction);
    const applied = new Set(rows.map(({ name }) => name));
    const files = (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort();
    for (const name of files) {
      if (applied.has(name)) continue;
      await sql.raw(await readFile(new URL(name, directory), 'utf8')).execute(transaction);
      await sql`INSERT INTO dbo.schema_migrations ([name]) VALUES (${name})`.execute(transaction);
    }
  });
}

/** @param {ReturnType<typeof databaseOptions>} options */
export async function ensureDatabase(options) {
  const master = connectDatabase({ ...options, database: 'master' });
  try {
    const { rows } = await sql`SELECT DB_ID(${options.database}) AS id`.execute(master);
    if (rows[0].id === null) await sql.raw('CREATE DATABASE ' + identifier(options.database)).execute(master);
  } finally {
    await master.destroy();
  }
}

/** @param {ReturnType<typeof databaseOptions>} app */
async function bootstrap(app) {
  const adminUser = process.env.DB_BOOTSTRAP_USER || 'sa';
  const adminPassword = process.env.DB_BOOTSTRAP_PASSWORD;
  if (!adminPassword) throw new Error('Falta DB_BOOTSTRAP_PASSWORD.');
  if (app.userName.toLowerCase() === adminUser.toLowerCase()) {
    throw new Error('El usuario de la aplicación debe ser distinto del usuario de instalación.');
  }
  const admin = { ...app, userName: adminUser, password: adminPassword };
  await ensureDatabase(admin);
  const login = identifier(app.userName);
  const master = connectDatabase({ ...admin, database: 'master' });
  try {
    if (!(await sql`SELECT SUSER_ID(${app.userName}) AS id`.execute(master)).rows[0].id) {
      await sql.raw(`CREATE LOGIN ${login} WITH PASSWORD = ${literal(app.password)}, CHECK_POLICY = ON`).execute(master);
    }
  } finally {
    await master.destroy();
  }

  const db = connectDatabase(admin);
  try {
    await migrate(db);
    await db.transaction().execute(async (transaction) => {
      const { rows } = await sql`SELECT USER_ID(${app.userName}) AS id`.execute(transaction);
      if (rows[0].id === null) {
        await sql.raw(`CREATE USER ${login} FOR LOGIN ${login} WITH DEFAULT_SCHEMA = dbo`).execute(transaction);
      }
      await sql.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON SCHEMA::dbo TO ${login}`).execute(transaction);
      await sql.raw(`DENY INSERT, UPDATE, DELETE ON dbo.schema_migrations TO ${login}`).execute(transaction);
    });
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
