import { getRequestEvent } from '$app/server';
import * as env from '$app/env/private';
import { betterAuth } from 'better-auth';
import { username } from 'better-auth/plugins/username';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { database } from './db';
import { normalizeUsername, usernameMaxLength, usernameMinLength } from '../username';

function createAuth() {
  if (!env.ORIGIN || !env.BETTER_AUTH_SECRET) {
    throw new Error('Faltan ORIGIN o BETTER_AUTH_SECRET');
  }

  return betterAuth({
    database: { db: database(), type: 'mysql', transaction: true },
    baseURL: env.ORIGIN,
    secret: env.BETTER_AUTH_SECRET,
    telemetry: { enabled: false },
    emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128 },
    disabledPaths: ['/sign-in/email', '/sign-up/email'],
    plugins: [
      username({
        displayUsername: false,
        minUsernameLength: usernameMinLength,
        maxUsernameLength: usernameMaxLength,
        usernameValidator: (value) => normalizeUsername(value) !== null,
        immutableUsername: true
      }),
      sveltekitCookies(getRequestEvent)
    ]
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function authentication() {
  return auth ??= createAuth();
}
