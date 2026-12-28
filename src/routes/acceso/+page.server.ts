import { randomUUID } from 'node:crypto';
import * as env from '$app/env/private';
import { fail, redirect } from '@sveltejs/kit';
import { isAPIError } from 'better-auth/api';
import { authentication } from '#lib/server/auth';
import { database } from '#lib/server/db';
import { field, setupKeyMatches } from '#lib/server/forms';
import { readInvitation } from '#lib/server/households';
import { allowLogin, clearLoginAttempts } from '#lib/server/login-limit';
import { normalizeUsername, usernameHelp } from '#lib/username';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
  const token = url.searchParams.get('invitacion') ?? '';
  const invitation = token ? await readInvitation(database(), token) : null;
  if (locals.user) redirect(303, invitation ? `/invitaciones/${token}` : '/hogares');
  return {
    invitation: invitation ? { ...invitation, token } : null,
    setupEnabled: (env.OWNER_SETUP_KEY?.length ?? 0) >= 32
  };
};

export const actions = {
  login: async ({ request }) => {
    const form = await request.formData();
    const username = normalizeUsername(field(form, 'username'));
    const password = field(form, 'password');
    const token = field(form, 'token');
    if (!username || !password || password.length > 128) {
      return fail(400, { loginError: 'Ingresa un nombre de usuario y una contraseña válidos.' });
    }
    if (!await allowLogin(database(), username)) {
      return fail(429, { loginError: 'Se alcanzó el límite de intentos. Prueba en 15 minutos.' });
    }
    try {
      await authentication().api.signInUsername({ body: { username, password }, headers: request.headers });
    } catch (error) {
      if (!isAPIError(error) || error.statusCode >= 500) throw error;
      return fail(400, { loginError: 'El nombre de usuario o la contraseña son incorrectos.' });
    }
    await clearLoginAttempts(database(), username);
    const invitation = token ? await readInvitation(database(), token) : null;
    redirect(303, invitation ? `/invitaciones/${token}` : '/hogares');
  },
  register: async ({ request, locals }) => {
    if (locals.user) redirect(303, '/hogares');
    const form = await request.formData();
    const username = normalizeUsername(field(form, 'username'));
    if (!username) return fail(400, { registerError: `Elige un nombre de usuario válido. ${usernameHelp}` });
    const name = field(form, 'name').trim() || username;
    const password = field(form, 'password');
    const token = field(form, 'token');
    if (name.length > 80 || password.length < 12 || password.length > 128) {
      return fail(400, { registerError: 'Usa una contraseña de 12 a 128 caracteres y un nombre visible de hasta 80 caracteres.' });
    }
    const invitation = token ? await readInvitation(database(), token) : null;
    if (token ? invitation?.username !== username : !setupKeyMatches(env.OWNER_SETUP_KEY, field(form, 'setupKey'))) {
      return fail(403, { registerError: 'Para crear la cuenta necesitas una invitación vigente para tu usuario o una clave de alta válida.' });
    }
    try {
      // Better Auth requires an internal email field for password registration.
      const email = `${randomUUID()}@accounts.invalid`;
      await authentication().api.signUpEmail({ body: { name, username, email, password }, headers: request.headers });
    } catch (error) {
      if (!isAPIError(error) || error.statusCode >= 500) throw error;
      return fail(400, { registerError: 'No se pudo crear la cuenta. Si ya tienes una, inicia sesión.' });
    }
    redirect(303, invitation ? `/invitaciones/${token}` : '/hogares');
  }
} satisfies Actions;
