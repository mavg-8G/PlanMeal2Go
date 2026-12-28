import { randomUUID } from 'node:crypto';
import { error, fail, redirect } from '@sveltejs/kit';
import { calendarWeek, dateInTimezone, isCalendarDate } from '#lib/calendar';
import { parseQuantity, stockLocation } from '#lib/inventory';
import { cleanShoppingLabel, groupShoppingNeeds, shoppingKey, type Coverage } from '#lib/shopping';
import { listWeekMeals } from '#lib/server/calendar';
import { database } from '#lib/server/db';
import { field, isUuid, requireUser } from '#lib/server/forms';
import { inventorySnapshot, lockedInventory } from '#lib/server/inventory';
import {
  addShoppingNeed, listShoppingNeeds, listShoppingPurchases, registerPurchase, removeShoppingNeed, updateShoppingNeed
} from '#lib/server/shopping';
import type { Actions, PageServerLoad } from './$types';

const weekPath = (id: string, week: string) => `/hogares/${id}/compras?semana=${week}`;
const validWeek = (date: string) => isCalendarDate(date) && calendarWeek(date).start === date;

export const load: PageServerLoad = async ({ locals, params, url }) => {
  const user = requireUser(locals);
  const result = await lockedInventory(database(), params.id, user.id, async (db, household) => {
    const today = dateInTimezone(household.timezone);
    const selected = url.searchParams.get('semana') ?? today;
    const week = calendarWeek(isCalendarDate(selected) ? selected : today);
    const needs = await listShoppingNeeds(db, household.id, week);
    const purchases = await listShoppingPurchases(db, household.id, week.start);
    const meals = (await listWeekMeals(db, household.id, user.id, week, 'hogar')).filter((meal) => meal.status === 'planned');
    const { reservations, preparations } = await inventorySnapshot(db, household.id);
    return {
      household, today, week, needs, purchases, meals, preparations,
      fromInventory: reservations.filter((entry) => entry.actualBatchId && entry.filled > 0 &&
        entry.date >= week.start && entry.date <= week.end)
    };
  });
  if (!result) error(404, 'Hogar no encontrado');

  const groups = groupShoppingNeeds(result.needs);
  const edit = result.needs.find((need) => need.id === url.searchParams.get('editar')) ?? null;
  const product = cleanShoppingLabel(url.searchParams.get('producto') ?? '');
  const unit = cleanShoppingLabel(url.searchParams.get('unidad') ?? '');
  const key = shoppingKey(product, unit);
  const selectedPurchase = groups.find((group) => group.key === key) ??
    (product && product.length <= 120 && unit && unit.length <= 30 ? { key, product, unit, pending: 0, needs: [] } : null);
  const sourceMeal = result.meals.find((meal) => meal.id === url.searchParams.get('comida')) ?? null;
  const sourcePreparation = result.preparations.find((prep) => prep.mealId === sourceMeal?.id && prep.id === url.searchParams.get('preparacion')) ?? null;
  return {
    ...result, groups, edit, selectedPurchase, sourceMeal, sourcePreparation, receipt: randomUUID()
  };
};

function itemDraft(form: FormData) {
  return {
    product: cleanShoppingLabel(field(form, 'product')),
    unit: cleanShoppingLabel(field(form, 'unit')),
    quantity: field(form, 'quantity')
  };
}

function purchaseCoverage(form: FormData, total: number) {
  if (field(form, 'distribution') !== 'manual') return undefined;
  const ids = form.getAll('needId');
  const quantities = form.getAll('coverage');
  if (ids.length !== quantities.length) return null;
  const result: Coverage[] = [];
  for (const [index, id] of ids.entries()) {
    const amount = quantities[index];
    if (typeof id !== 'string' || !isUuid(id) || typeof amount !== 'string') return null;
    const quantity = amount.trim() ? parseQuantity(amount) : 0;
    if (quantity === null) return null;
    if (quantity) result.push({ needId: id, quantity });
  }
  if (new Set(result.map(({ needId }) => needId)).size !== result.length ||
    result.reduce((sum, entry) => sum + entry.quantity, 0) > total) return null;
  return result;
}

export const actions = {
  add: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const form = await request.formData();
    const week = field(form, 'week');
    const mealId = field(form, 'mealId');
    const preparationId = field(form, 'preparationId');
    const draft = { ...itemDraft(form), mealId };
    const quantity = parseQuantity(draft.quantity);
    if (!validWeek(week) || !draft.product || draft.product.length > 120 || !draft.unit || draft.unit.length > 30 || !quantity) {
      return fail(400, { section: 'add' as const, message: 'Indica un producto, una unidad y una cantidad válida mayor que cero.', draft });
    }
    const source = mealId ? { mealId, preparationId } : { week };
    if (!await addShoppingNeed(database(), params.id, user.id, source, { ...draft, quantity })) {
      error(404, 'Hogar, comida o preparación no encontrados');
    }
    redirect(303, weekPath(params.id, week));
  },
  edit: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const form = await request.formData();
    const week = field(form, 'week');
    const draft = itemDraft(form);
    const quantity = parseQuantity(draft.quantity);
    if (!validWeek(week) || !draft.product || draft.product.length > 120 || !draft.unit || draft.unit.length > 30 || !quantity) {
      return fail(400, { section: 'edit' as const, message: 'Indica un producto, una unidad y una cantidad válida mayor que cero.', draft });
    }
    const result = await updateShoppingNeed(database(), params.id, user.id, field(form, 'needId'), { ...draft, quantity });
    if (!result) error(404, 'Pendiente no encontrado');
    if (result === 'purchased') {
      return fail(400, { section: 'edit' as const, message: 'Ya hay una compra para este producto. Puedes ajustar su cantidad o quitar el pendiente y añadir otro.', draft });
    }
    redirect(303, weekPath(params.id, week));
  },
  remove: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const form = await request.formData();
    const week = field(form, 'week');
    if (!validWeek(week) || !await removeShoppingNeed(database(), params.id, user.id, field(form, 'needId'))) {
      error(404, 'Pendiente no encontrado');
    }
    redirect(303, weekPath(params.id, week));
  },
  purchase: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const form = await request.formData();
    const week = field(form, 'week');
    const date = field(form, 'date');
    const receipt = field(form, 'receipt');
    const addToInventory = field(form, 'addToInventory') === 'yes';
    const location = field(form, 'location');
    const target = field(form, 'target') || null;
    const manual = field(form, 'distribution') === 'manual';
    const amounts = form.getAll('coverage');
    const distribution = form.getAll('needId').flatMap((id, index) => {
      const amount = amounts[index];
      return typeof id === 'string' && isUuid(id) && typeof amount === 'string' ? [{ id, amount }] : [];
    });
    const draft = { ...itemDraft(form), date, receipt, addToInventory, location, target, manual, distribution };
    const quantity = parseQuantity(draft.quantity);
    const invalid = (message: string) => fail(400, { section: 'purchase' as const, message, draft });
    if (!validWeek(week) || !isUuid(receipt) || !isCalendarDate(date) || !draft.product || draft.product.length > 120 ||
      !draft.unit || draft.unit.length > 30 || !quantity) {
      return invalid('Revisa el producto, la unidad, la fecha y la cantidad comprada.');
    }
    const coverage = purchaseCoverage(form, quantity);
    if (coverage === null) return invalid('El reparto debe usar cantidades válidas y sumar como máximo lo comprado.');
    const stock = addToInventory && stockLocation(location) ? { location, target } : undefined;
    if (addToInventory && (!stock || (target && !isCalendarDate(target)))) return invalid('Revisa la ubicación y la fecha objetivo.');
    if (!await registerPurchase(database(), params.id, user.id, { ...draft, id: receipt, week, quantity, coverage, stock })) {
      error(404, 'No se encontró el hogar o la compra no es válida');
    }
    redirect(303, weekPath(params.id, week));
  }
} satisfies Actions;
