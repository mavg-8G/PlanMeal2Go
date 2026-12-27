import { error, fail, redirect } from '@sveltejs/kit';
import { database } from '$lib/server/db';
import { acceptInvitation, readInvitation } from '$lib/server/households';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
  const invitation = await readInvitation(database(), params.token);
  if (!invitation) error(404, 'La invitación venció, se revocó o ya se usó.');
  return { invitation, token: params.token, user: locals.user };
};

export const actions = {
  accept: async ({ locals, params }) => {
    if (!locals.user) redirect(303, `/acceso?invitacion=${encodeURIComponent(params.token)}`);
    const id = await acceptInvitation(database(), params.token, locals.user);
    if (!id) return fail(409, { message: 'La invitación ya no está disponible para esta cuenta.' });
    redirect(303, `/hogares/${id}`);
  }
} satisfies Actions;
