import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import type { FullConfig } from '@playwright/test';
import { databaseOptions } from '../../scripts/database.mjs';

export default async function startServer(config: FullConfig) {
  const origin = new URL(config.projects[0].use.baseURL!);
  const db = databaseOptions(process.env, 'TEST_');
  const child = spawn(process.execPath, ['scripts/migrate.mjs', '--serve'], {
    env: {
      ...process.env,
      DB_HOST: db.server,
      DB_PORT: String(db.port),
      DB_USER: db.userName,
      DB_PASSWORD: db.password,
      DB_NAME: db.database,
      DB_TRUST_SERVER_CERTIFICATE: String(db.trustServerCertificate),
      HOST: origin.hostname,
      PORT: origin.port,
      ORIGIN: origin.origin,
      SHUTDOWN_TIMEOUT: '2',
      BETTER_AUTH_SECRET: 'development-only-auth-secret-e2e-example',
      OWNER_SETUP_KEY: 'development-only-owner-secret-e2e-example'
    },
    stdio: 'inherit',
    windowsHide: true
  });
  let closed = false;
  const finished = new Promise<void>((resolve) => {
    child.once('close', () => { closed = true; resolve(); });
    child.once('error', () => { closed = true; resolve(); });
  });
  const stop = async () => {
    if (!closed) child.kill();
    await finished;
  };

  try {
    const deadline = Date.now() + 20_000;
    while (!closed && Date.now() < deadline) {
      const response = await fetch(new URL('/health', origin), {
        signal: AbortSignal.timeout(1000)
      }).catch(() => null);
      if (response?.ok && !closed) {
        await response.body?.cancel();
        return stop;
      }
      await delay(150);
    }
    throw new Error('El servidor de pruebas no respondió en /health.');
  } catch (error) {
    await stop();
    throw error;
  }
}
