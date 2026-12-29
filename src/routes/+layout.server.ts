import { database } from '#lib/server/db';
import { listHouseholds } from '#lib/server/households';
import type { LayoutServerLoad } from './$types';

export const load = (async ({ locals, cookies, params, url }) => {
  const user = locals.user;
  const households = user ? await listHouseholds(database(), user.id) : [];
  const saved = cookies.get('planmeal-household');
  const activeHousehold = households.find((household) => household.id === params.id)
    ?? households.find((household) => saved === `${user?.id}:${household.id}`)
    ?? households[0] ?? null;

  if (user && activeHousehold && params.id === activeHousehold.id) {
    cookies.set('planmeal-household', `${user.id}:${activeHousehold.id}`, {
      path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 60 * 60 * 24 * 365
    });
  }
  return { user, households, activeHousehold };
}) satisfies LayoutServerLoad;
