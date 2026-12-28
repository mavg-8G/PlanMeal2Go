import { describe, expect, it } from 'vitest';
import { connectDatabase, databaseOptions } from '../scripts/database.mjs';

describe('configuración de MariaDB', () => {
  it('configura la base de la aplicación con los valores predeterminados', async () => {
    const options = databaseOptions({ DB_HOST: 'db', DB_USER: 'planmeal_app', DB_PASSWORD: 'example-password' });
    expect(options).toMatchObject({ host: 'db', user: 'planmeal_app', port: 3306, database: 'planmeal', ssl: undefined });
    const db = connectDatabase(options);
    await db.destroy();
  });

  it('usa la configuración independiente de la instancia de prueba', () => {
    const options = databaseOptions({
      DB_HOST: 'db', TEST_DB_HOST: '127.0.0.1', TEST_DB_PORT: '13306', TEST_DB_USER: 'root',
      TEST_DB_PASSWORD: 'example-password', TEST_DB_TLS: 'true'
    }, 'TEST_');
    expect(options).toMatchObject({ host: '127.0.0.1', port: 13306, database: 'planmeal_test', ssl: { rejectUnauthorized: true } });
  });

  it('rechaza credenciales ausentes y puertos inválidos', () => {
    expect(() => databaseOptions({ DB_HOST: 'db' })).toThrow('DB_PASSWORD');
    expect(() => databaseOptions({ DB_HOST: 'db', DB_USER: 'planmeal_app', DB_PASSWORD: 'example-password', DB_PORT: '0' }))
      .toThrow('Puerto de MariaDB inválido.');
  });
});
