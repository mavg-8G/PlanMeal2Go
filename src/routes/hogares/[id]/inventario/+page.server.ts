import { randomUUID } from 'node:crypto';
import { error, fail, redirect } from '@sveltejs/kit';
import { dateInTimezone, isCalendarDate } from '#lib/calendar';
import { nearTarget, parseQuantity, portions, stockByTarget, stockLocation } from '#lib/inventory';
import { database } from '#lib/server/db';
import { field, isUuid, requireUser } from '#lib/server/forms';
import { addStock, discardStock, inventorySnapshot, lockedInventory, updateStock } from '#lib/server/inventory';
import type { Actions, PageServerLoad } from './$types';

const inventoryPath = (id: string) => `/hogares/${id}/inventario`;

export const load: PageServerLoad = async ({ locals, params, url }) => {
  const user = requireUser(locals);
  const result = await lockedInventory(database(), params.id, user.id, async (transaction, household) => ({
    household, ...(await inventorySnapshot(transaction, household.id))
  }));
  if (!result) error(404, 'Hogar no encontrado');
  const { household, stock } = result;
  const today = dateInTimezone(household.timezone);
  const edit = stock.find(({ id }) => id === url.searchParams.get('lote')) ?? null;
  return {
    household, today, edit, receipt: randomUUID(), stock: stock.filter(({ balance }) => balance > 0).sort(stockByTarget)
      .map((batch) => ({ ...batch, urgent: nearTarget(batch.target, today) }))
  };
};

export const actions = {
  add: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const form = await request.formData();
    const kind = field(form, 'kind');
    const name = field(form, 'name').trim();
    const date = field(form, 'date');
    const target = field(form, 'target') || null;
    const location = field(form, 'location');
    const unit = kind === 'cooked' ? portions : field(form, 'unit').trim();
    const quantity = parseQuantity(field(form, 'quantity'), kind === 'cooked');
    const receipt = field(form, 'receipt');
    const draft = { kind, name, date, location, unit, target, quantity: field(form, 'quantity'), receipt };
    if ((kind !== 'raw' && kind !== 'cooked') || !name || name.length > 120 || !unit || unit.length > 30 ||
      !isCalendarDate(date) || (target && !isCalendarDate(target)) || !stockLocation(location) || !quantity || !isUuid(receipt)) {
      return fail(400, { section: 'add', message: 'Revisa el nombre, las fechas, la unidad y la cantidad. Las porciones deben ser enteras.', draft });
    }
    if (!await addStock(database(), params.id, user.id, { kind, name, date, target, location, unit }, quantity, receipt)) {
      error(404, 'Hogar no encontrado');
    }
    redirect(303, inventoryPath(params.id));
  },
  update: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const form = await request.formData();
    const id = field(form, 'batchId');
    const target = field(form, 'target') || null;
    const location = field(form, 'location');
    if ((target && !isCalendarDate(target)) || !stockLocation(location)) {
      return fail(400, { section: 'edit', message: 'Revisa la ubicación y la fecha objetivo.' });
    }
    if (!await updateStock(database(), params.id, user.id, id, location, target)) error(404, 'Tanda no encontrada');
    redirect(303, inventoryPath(params.id));
  },
  discard: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const form = await request.formData();
    const quantity = parseQuantity(field(form, 'quantity'));
    if (!quantity) return fail(400, { section: 'edit', message: 'Indica una cantidad mayor que cero.' });
    const result = await discardStock(database(), params.id, user.id, field(form, 'batchId'), quantity);
    if (result === null) error(404, 'Tanda no encontrada');
    if (!result) return fail(400, { section: 'edit', message: 'La cantidad supera el saldo físico o contiene una fracción de porción.' });
    redirect(303, inventoryPath(params.id));
  }
} satisfies Actions;
