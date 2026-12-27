import { describe, expect, it } from 'vitest';
import { connectDatabase, databaseOptions } from '../scripts/database.mjs';

describe('configuración de SQL Server', () => {
  it('configura la base de la aplicación con validación de certificados', async () => {
    const options = databaseOptions({ DB_HOST: 'db', DB_USER: 'planmeal_app', DB_PASSWORD: 'example-password' });
    expect(options).toMatchObject({ server: 'db', userName: 'planmeal_app', port: 1433, database: 'planmeal', trustServerCertificate: false });
    const db = connectDatabase(options);
    await db.destroy();
  });

  it('usa la configuración independiente de la instancia de prueba', () => {
    const options = databaseOptions({
      DB_HOST: 'db', TEST_DB_HOST: '127.0.0.1', TEST_DB_PORT: '11433', TEST_DB_USER: 'sa',
      TEST_DB_PASSWORD: 'example-password', TEST_DB_TRUST_SERVER_CERTIFICATE: 'true'
    }, 'TEST_');
    expect(options).toMatchObject({ server: '127.0.0.1', port: 11433, database: 'planmeal_test', trustServerCertificate: true });
  });

  it('rechaza credenciales ausentes y puertos inválidos', () => {
    expect(() => databaseOptions({ DB_HOST: 'db' })).toThrow('DB_PASSWORD');
    expect(() => databaseOptions({ DB_HOST: 'db', DB_USER: 'planmeal_app', DB_PASSWORD: 'example-password', DB_PORT: '0' }))
      .toThrow('Puerto de SQL Server inválido.');
  });
});
