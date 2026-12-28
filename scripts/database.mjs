import { Kysely, MysqlDialect, CompiledQuery } from 'kysely';
import { createPool } from 'mysql2';

/** @param {Record<string, string | undefined>} env */
export function databaseOptions(env, prefix = '') {
  const host = env[prefix + 'DB_HOST'];
  const user = env[prefix + 'DB_USER'];
  const password = env[prefix + 'DB_PASSWORD'];
  const port = Number(env[prefix + 'DB_PORT'] || 3306);
  if (!host || !user || !password) {
    throw new Error(`Configura ${prefix}DB_HOST, ${prefix}DB_USER y ${prefix}DB_PASSWORD.`);
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Puerto de MariaDB inválido.');
  const tls = env[prefix + 'DB_TLS'] === 'true';
  const ca = env[prefix + 'DB_TLS_CA'];
  return {
    host, user, password, port,
    database: env[prefix + 'DB_NAME'] || (prefix === 'TEST_' ? 'planmeal_test' : 'planmeal'),
    ssl: tls ? { rejectUnauthorized: true, ...(ca ? { ca } : {}) } : undefined
  };
}

/** @param {ReturnType<typeof databaseOptions>} options */
export function connectDatabase(options) {
  return new Kysely({
    dialect: new MysqlDialect({
      pool: createPool({ ...options, timezone: 'Z', connectionLimit: 10, connectTimeout: 5000,
        flags: ['FOUND_ROWS'], charset: 'utf8mb4' }),
      onCreateConnection: async (connection) => {
        await connection.executeQuery(CompiledQuery.raw("SET SESSION time_zone = '+00:00'"));
        // Household writes already lock the household row. Avoid locking gaps between unrelated households.
        await connection.executeQuery(CompiledQuery.raw('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED'));
      }
    })
  });
}
