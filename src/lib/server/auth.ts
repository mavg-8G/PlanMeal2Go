import { getRequestEvent } from '$app/server';
import { env } from '$env/dynamic/private';
import { betterAuth } from 'better-auth';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { database } from './db';

function createAuth() {
  if (!env.ORIGIN || !env.BETTER_AUTH_SECRET) {
    throw new Error('Faltan ORIGIN o BETTER_AUTH_SECRET');
  }

  return betterAuth({
    database: { db: database(), type: 'mssql', transaction: true },
    baseURL: env.ORIGIN,
    secret: env.BETTER_AUTH_SECRET,
    telemetry: { enabled: false },
    emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128 },
    plugins: [sveltekitCookies(getRequestEvent)]
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function authentication() {
  return auth ??= createAuth();
}
