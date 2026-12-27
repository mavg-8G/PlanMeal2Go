import type { Handle } from '@sveltejs/kit';
import { authentication } from '$lib/server/auth';

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.user = null;
  if (event.url.pathname !== '/health') {
    const session = await authentication().api.getSession({ headers: event.request.headers });
    event.locals.user = session?.user ?? null;
  }

  const resolved = await resolve(event);
  if (event.url.pathname.startsWith('/invitaciones/') || event.url.pathname === '/acceso' || event.locals.user) {
    const response = new Response(resolved.body, resolved);
    response.headers.set('cache-control', 'private, no-store');
    response.headers.set('referrer-policy', 'same-origin');
    return response;
  }
  return resolved;
};
