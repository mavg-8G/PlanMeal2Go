import { defineEnvVars } from '@sveltejs/kit/env';

const optional = { schema: (value: string | undefined) => value };

export const variables = defineEnvVars({
  ORIGIN: optional,
  BETTER_AUTH_SECRET: optional,
  OWNER_SETUP_KEY: optional,
  DB_HOST: optional,
  DB_PORT: optional,
  DB_NAME: optional,
  DB_USER: optional,
  DB_PASSWORD: optional,
  DB_TLS: optional,
  DB_TLS_CA: optional
});
