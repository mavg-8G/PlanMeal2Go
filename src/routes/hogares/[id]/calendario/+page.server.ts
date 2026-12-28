import { error, fail, redirect } from '@sveltejs/kit';
import { calendarView, calendarWeek, dateInTimezone, isCalendarDate, isMealSlot } from '#lib/calendar';
import { deleteMeal, listWeekMeals, saveMeal } from '#lib/server/calendar';
import { database } from '#lib/server/db';
import { field, requireUser } from '#lib/server/forms';
import { listHouseholdMembers } from '#lib/server/households';
import { inventorySnapshot, lockedInventory } from '#lib/server/inventory';
import { nearTarget, stockByTarget } from '#lib/inventory';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
  const user = requireUser(locals);
  const view = calendarView(url.searchParams.get('vista'));
  const result = await lockedInventory(database(), params.id, user.id, async (db, household) => {
    const today = dateInTimezone(household.timezone);
    const selected = url.searchParams.get('semana') ?? today;
    const week = calendarWeek(isCalendarDate(selected) ? selected : today);
    const members = await listHouseholdMembers(db, household.id);
    const meals = await listWeekMeals(db, household.id, user.id, week, view);
    const inventory = await inventorySnapshot(db, household.id);
    return { household, today, week, members, meals, inventory };
  });
  if (!result) error(404, 'Hogar no encontrado');
  const { household, today, week, members, meals, inventory } = result;
  const editId = url.searchParams.get('editar');
  const edit = editId ? meals.find(({ id, status }) => id === editId && status === 'planned') : null;
  if (editId && !edit) error(404, 'Comida no encontrada en esta vista');

  const addDate = url.searchParams.get('fecha') ?? '';
  const addSlot = url.searchParams.get('turno') ?? '';
  return {
    household, userId: user.id, members, meals, week, today, view, edit,
    expiring: inventory.stock.filter((lot) => lot.balance > 0 && nearTarget(lot.target, today)).sort(stockByTarget),
    reservationAlerts: inventory.reservations.filter((entry) => entry.filled < entry.quantity || entry.afterTarget),
    showForm: Boolean(edit || url.searchParams.has('nueva')),
    addDate: week.days.includes(addDate) ? addDate : week.days.includes(today) ? today : week.start,
    addSlot: isMealSlot(addSlot) ? addSlot : 'lunch'
  };
};

function calendarPath(householdId: string, date: string, url: URL) {
  const params = new URLSearchParams({ semana: calendarWeek(date).start, vista: calendarView(url.searchParams.get('vista')) });
  return `/hogares/${householdId}/calendario?${params}`;
}

export const actions = {
  save: async ({ request, locals, params, url }) => {
    const user = requireUser(locals);
    const form = await request.formData();
    const mealId = field(form, 'mealId') || undefined;
    const name = field(form, 'name').trim();
    const date = field(form, 'date');
    const slot = field(form, 'slot');
    const participants = form.getAll('participants').filter((id) => typeof id === 'string');
    const values = { name, date, slot, participants };
    if (!name || name.length > 120 || !isCalendarDate(date) || !isMealSlot(slot)) {
      return fail(400, { message: 'Ingresa un nombre de hasta 120 caracteres, una fecha válida y un turno.', values });
    }

    const result = await saveMeal(database(), params.id, user.id, { name, date, slot, participants }, mealId);
    if (result.code === 'missing') error(404, 'Hogar o comida no encontrados');
    if (result.code === 'participants') {
      return fail(400, { message: 'Selecciona al menos un comensal que pertenezca a este hogar.', values });
    }
    if (result.code === 'saved' && field(form, 'intent') === 'record') {
      redirect(303, `/hogares/${params.id}/comidas/${result.id}?registrar=1#registro`);
    }
    redirect(303, calendarPath(params.id, date, url));
  },
  remove: async ({ request, locals, params, url }) => {
    const user = requireUser(locals);
    const mealId = field(await request.formData(), 'mealId');
    if (!await deleteMeal(database(), params.id, user.id, mealId)) error(404, 'Comida no encontrada');
    const selected = url.searchParams.get('semana') ?? '';
    redirect(303, isCalendarDate(selected) ? calendarPath(params.id, selected, url) : `/hogares/${params.id}/calendario`);
  }
} satisfies Actions;
