import { Kysely, MssqlDialect } from 'kysely';
import * as Tarn from 'tarn';
import * as Tedious from 'tedious';

/** @param {Record<string, string | undefined>} env */
export function databaseOptions(env, prefix = '') {
  const server = env[prefix + 'DB_HOST'];
  const userName = env[prefix + 'DB_USER'];
  const password = env[prefix + 'DB_PASSWORD'];
  const port = Number(env[prefix + 'DB_PORT'] || 1433);
  if (!server || !userName || !password) {
    throw new Error(`Configura ${prefix}DB_HOST, ${prefix}DB_USER y ${prefix}DB_PASSWORD.`);
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Puerto de SQL Server inválido.');
  return {
    server, userName, password, port,
    database: env[prefix + 'DB_NAME'] || (prefix === 'TEST_' ? 'planmeal_test' : 'planmeal'),
    trustServerCertificate: env[prefix + 'DB_TRUST_SERVER_CERTIFICATE'] === 'true'
  };
}

/** @param {ReturnType<typeof databaseOptions>} options */
export function connectDatabase(options) {
  return new Kysely({
    dialect: new MssqlDialect({
      tarn: { ...Tarn, options: { min: 0, max: 10, acquireTimeoutMillis: 10000 } },
      tedious: {
        ...Tedious,
        TYPES: { ...Tedious.TYPES, DateTime: Tedious.TYPES.DateTime2 },
        connectionFactory: () => new Tedious.Connection({
          server: options.server,
          authentication: { type: 'default', options: { userName: options.userName, password: options.password } },
          options: {
            database: options.database,
            port: options.port,
            encrypt: true,
            trustServerCertificate: options.trustServerCertificate,
            useUTC: true,
            connectTimeout: 5000,
            requestTimeout: 30000
          }
        })
      }
    })
  });
}
