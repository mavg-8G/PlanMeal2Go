import { fail, redirect } from '@sveltejs/kit';
import { database } from '$lib/server/db';
import { field, requireUser, timezoneValid } from '$lib/server/forms';
import { createHousehold, listHouseholds } from '$lib/server/households';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  const user = requireUser(locals);
  return { user, households: await listHouseholds(database(), user.id) };
};

export const actions = {
  create: async ({ request, locals }) => {
    const user = requireUser(locals);
    const form = await request.formData();
    const name = field(form, 'name').trim();
    const timezone = field(form, 'timezone').trim();
    if (!name || name.length > 80 || !timezoneValid(timezone)) {
      return fail(400, { message: 'Ingresa un nombre y una zona horaria IANA válida, como America/Lima.' });
    }
    const id = await createHousehold(database(), user.id, name, timezone);
    redirect(303, `/hogares/${id}`);
  }
} satisfies Actions;
