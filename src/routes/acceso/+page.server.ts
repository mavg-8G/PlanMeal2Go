import { env } from '$env/dynamic/private';
import { fail, redirect } from '@sveltejs/kit';
import { isAPIError } from 'better-auth/api';
import { authentication } from '$lib/server/auth';
import { database } from '$lib/server/db';
import { emailAddress, field, setupKeyMatches } from '$lib/server/forms';
import { readInvitation } from '$lib/server/households';
import { allowLogin, clearLoginAttempts } from '$lib/server/login-limit';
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
    const email = emailAddress(field(form, 'email'));
    const password = field(form, 'password');
    const token = field(form, 'token');
    if (!email || !password || password.length > 128) {
      return fail(400, { loginError: 'Ingresa un correo y una contraseña válidos.' });
    }
    if (!await allowLogin(database(), email)) {
      return fail(429, { loginError: 'Se alcanzó el límite de intentos. Prueba en 15 minutos.' });
    }
    try {
      await authentication().api.signInEmail({ body: { email, password }, headers: request.headers });
    } catch (error) {
      if (!isAPIError(error) || error.statusCode >= 500) throw error;
      return fail(400, { loginError: 'El correo o la contraseña son incorrectos.' });
    }
    await clearLoginAttempts(database(), email);
    const invitation = token ? await readInvitation(database(), token) : null;
    redirect(303, invitation ? `/invitaciones/${token}` : '/hogares');
  },
  register: async ({ request, locals }) => {
    if (locals.user) redirect(303, '/hogares');
    const form = await request.formData();
    const email = emailAddress(field(form, 'email'));
    const name = field(form, 'name').trim();
    const password = field(form, 'password');
    const token = field(form, 'token');
    if (!email || !name || name.length > 80 || password.length < 12 || password.length > 128) {
      return fail(400, { registerError: 'Ingresa un nombre, un correo válido y una contraseña de 12 a 128 caracteres.' });
    }
    const invitation = token ? await readInvitation(database(), token) : null;
    if (token ? invitation?.email !== email : !setupKeyMatches(env.OWNER_SETUP_KEY, field(form, 'setupKey'))) {
      return fail(403, { registerError: 'Para crear la cuenta necesitas una invitación vigente para tu correo o una clave de alta válida.' });
    }
    try {
      await authentication().api.signUpEmail({ body: { name, email, password }, headers: request.headers });
    } catch (error) {
      if (!isAPIError(error) || error.statusCode >= 500) throw error;
      return fail(400, { registerError: 'No se pudo crear la cuenta. Si ya tienes una, inicia sesión.' });
    }
    redirect(303, invitation ? `/invitaciones/${token}` : '/hogares');
  }
} satisfies Actions;
