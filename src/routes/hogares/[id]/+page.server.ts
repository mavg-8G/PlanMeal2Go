import * as env from '$app/env/private';
import { error, fail, redirect } from '@sveltejs/kit';
import { database } from '#lib/server/db';
import { field, requireUser } from '#lib/server/forms';
import { normalizeUsername, usernameHelp } from '#lib/username';
import { createInvitation, readHousehold, removeMember, revokeInvitation } from '#lib/server/households';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
  const user = requireUser(locals);
  const household = await readHousehold(database(), params.id, user.id);
  if (!household) error(404, 'Hogar no encontrado');
  return { user, household };
};

export const actions = {
  invite: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const username = normalizeUsername(field(await request.formData(), 'username'));
    if (!username) return fail(400, { message: `Ingresa un nombre de usuario válido. ${usernameHelp}` });
    const token = await createInvitation(database(), params.id, user.id, username);
    if (!token) error(404, 'Hogar no encontrado o permiso insuficiente');
    return { invitationUrl: new URL(`/invitaciones/${token}`, env.ORIGIN).href };
  },
  revoke: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const invitationId = field(await request.formData(), 'invitationId');
    if (!await revokeInvitation(database(), params.id, user.id, invitationId)) {
      return fail(404, { message: 'La invitación ya no está disponible.' });
    }
    redirect(303, `/hogares/${params.id}`);
  },
  remove: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const memberId = field(await request.formData(), 'memberId');
    if (!await removeMember(database(), params.id, user.id, memberId)) {
      return fail(404, { message: 'No se encontró el miembro o no tienes permiso para quitarlo.' });
    }
    redirect(303, `/hogares/${params.id}`);
  }
} satisfies Actions;
