import type { Handle } from '@sveltejs/kit/hooks';
import { authentication } from '#lib/server/auth';
import { closeDatabase } from '#lib/server/db';

export function init() {
  process.once('sveltekit:shutdown', () => {
    void closeDatabase().catch((error) => console.error('Error al cerrar la conexión con MariaDB:', error));
  });
}

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.user = null;
  if (event.url.pathname !== '/health') {
    const session = await authentication().api.getSession({ headers: event.request.headers });
    if (session?.user.username) {
      const { id, name, username } = session.user;
      event.locals.user = { id, name, username };
    }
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
