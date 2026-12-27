import { redirect } from '@sveltejs/kit';
import { authentication } from '$lib/server/auth';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
  await authentication().api.signOut({ headers: request.headers });
  redirect(303, '/acceso');
};
