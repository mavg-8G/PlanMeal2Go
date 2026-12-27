import { error, fail, redirect } from '@sveltejs/kit';
import { calendarWeek, isCalendarDate } from '$lib/calendar';
import { nearTarget, parseQuantity, quantityText, stockLocation, type RecordDraft } from '$lib/inventory';
import { database } from '$lib/server/db';
import { field, isUuid, requireUser } from '$lib/server/forms';
import { listHouseholdMembers } from '$lib/server/households';
import {
  inventoryMeal, inventorySnapshot, lockedInventory, planPreparation, releaseStock, removePreparation, reserveStock, supplyOptions
} from '$lib/server/inventory';
import { mealRecord, registerMeal, type RecordInput } from '$lib/server/meal-record';
import type { Actions, PageServerLoad } from './$types';

const mealPath = (household: string, meal: string) => `/hogares/${household}/comidas/${meal}`;

export const load: PageServerLoad = async ({ locals, params, url }) => {
  const user = requireUser(locals);
  const result = await lockedInventory(database(), params.id, user.id, async (db, household) => {
    const meal = await inventoryMeal(db, household.id, params.mealId);
    if (!meal) return null;
    const inventory = await inventorySnapshot(db, household.id);
    const members = await listHouseholdMembers(db, household.id);
    const record = await mealRecord(db, household.id, meal.id);
    return { household, meal, inventory, members, record };
  });
  if (!result) error(404, 'Hogar o comida no encontrados');
  const { household, meal, inventory, members, record } = result;
  const diners = new Map([...record.diners, ...members].map(({ id, name }) => [id, { id, name }]));
  const preparations = inventory.preparations.filter((prep) => prep.mealId === meal.id);
  const options = supplyOptions(inventory, meal);
  const ownBatches = new Set(preparations.map(({ batchId }) => batchId));
  const usage = new Map<string, number>();
  if (meal.status === 'completed') {
    for (const total of record.totals) {
      if (total.kind === 'consume' && total.delta < 0 && !ownBatches.has(total.batchId)) usage.set(total.batchId, -total.delta);
    }
  } else {
    for (const reservation of options.reservations) {
      const id = reservation.actualBatchId;
      if (id && reservation.filled > 0) usage.set(id, (usage.get(id) ?? 0) + reservation.filled);
    }
  }
  const draft: RecordDraft = {
    revision: meal.revision, participants: record.participants,
    usage: [...usage].map(([batchId, quantity]) => ({ batchId, quantity: quantityText(quantity) })),
    outputs: preparations.map((prep) => {
      const batch = inventory.stock.find(({ id }) => id === prep.batchId);
      const total = record.totals.find((item) => item.batchId === prep.batchId && item.kind === 'yield')?.delta ?? 0;
      const served = -(record.totals.find((item) => item.batchId === prep.batchId && item.kind === 'consume')?.delta ?? 0);
      return {
        preparationId: prep.id, name: prep.name, mode: prep.mode ?? 'yield',
        total: batch ? quantityText(total) : '', served: quantityText(served),
        location: batch?.location ?? 'refrigerador', target: batch?.target ?? ''
      };
    })
  };
  return {
    household, meal, members: [...diners.values()], preparations, draft,
    batches: options.batches.map((lot) => ({ ...lot, urgent: nearTarget(lot.target, meal.date) })),
    forecasts: options.forecasts, reservations: options.reservations,
    calendar: `/hogares/${household.id}/calendario?semana=${calendarWeek(meal.date).start}`,
    showRecord: url.searchParams.get('registrar') === '1'
  };
};

function fields(form: FormData, key: string) {
  return form.getAll(key).map((value) => typeof value === 'string' ? value : '');
}

function recordDraft(form: FormData): RecordDraft {
  const batchIds = fields(form, 'useBatch');
  const quantities = fields(form, 'useQuantity');
  const names = fields(form, 'outputName');
  const ids = fields(form, 'preparationId');
  const modes = fields(form, 'outputMode');
  const totals = fields(form, 'outputTotal');
  const portionsServed = fields(form, 'outputServed');
  const locations = fields(form, 'outputLocation');
  const targets = fields(form, 'outputTarget');
  return {
    revision: Number(field(form, 'revision')), participants: fields(form, 'participants'),
    usage: batchIds.map((batchId, index) => ({ batchId, quantity: quantities[index] ?? '' }))
      .filter(({ batchId, quantity }) => !!batchId || !!quantity.trim()),
    outputs: names.map((name, index) => ({
      name: name.trim(), preparationId: ids[index] ?? '', mode: modes[index] ?? '', total: totals[index] ?? '',
      served: portionsServed[index] ?? '', location: locations[index] ?? '', target: targets[index] ?? ''
    }))
  };
}

function validatedRecord(draft: RecordDraft, confirmLosses: string[]): RecordInput | null {
  if (!Number.isSafeInteger(draft.revision) || draft.revision < 0) return null;
  const usage = [];
  for (const row of draft.usage) {
    const quantity = parseQuantity(row.quantity);
    if (!isUuid(row.batchId) || !quantity) return null;
    usage.push({ batchId: row.batchId, quantity });
  }
  const outputs: RecordInput['outputs'] = [];
  for (const row of draft.outputs) {
    const total = parseQuantity(row.total, true);
    const served = row.mode === 'leftovers' ? 0 : parseQuantity(row.served || '0', true);
    if (!row.name || row.name.length > 120 || (row.preparationId && !isUuid(row.preparationId)) ||
      (row.mode !== 'yield' && row.mode !== 'leftovers') || total === null || served === null || served > total ||
      !stockLocation(row.location) || (row.target && !isCalendarDate(row.target))) return null;
    outputs.push({
      preparationId: row.preparationId || null, name: row.name, mode: row.mode,
      total, served, location: row.location, target: row.target || null
    });
  }
  return { ...draft, usage, outputs, confirmLosses };
}

function recordFailure(status: number, message: string, draft?: RecordDraft, affected?: { id: string; name: string }[]) {
  return fail(status, { section: 'record' as const, message, draft, affected });
}

export const actions = {
  reserve: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const form = await request.formData();
    const [kind, id] = field(form, 'source').split(':');
    const quantity = parseQuantity(field(form, 'quantity'));
    if ((kind !== 'batch' && kind !== 'prep') || !id || !quantity) {
      return fail(400, { section: 'plan' as const, message: 'Selecciona una tanda o preparación e indica la cantidad.' });
    }
    const result = await reserveStock(database(), params.id, user.id, params.mealId, { kind, id }, quantity);
    if (!result) error(404, 'Comida o tanda no encontrada');
    const messages = {
      quantity: 'Las porciones cocinadas deben ser enteras.',
      schedule: 'Programa el consumo después de la preparación que lo abastece.',
      unavailable: 'No hay suficiente cantidad libre para esta reserva.'
    };
    if (result !== 'saved') return fail(400, { section: 'plan' as const, message: messages[result] });
    redirect(303, mealPath(params.id, params.mealId));
  },
  release: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const id = field(await request.formData(), 'allocationId');
    if (!await releaseStock(database(), params.id, user.id, params.mealId, id)) error(404, 'Reserva no encontrada');
    redirect(303, mealPath(params.id, params.mealId));
  },
  prepare: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const form = await request.formData();
    const name = field(form, 'name').trim();
    const quantity = field(form, 'expected').trim();
    const expected = quantity ? parseQuantity(quantity, true) : null;
    if (!name || name.length > 120 || (quantity && !expected)) {
      return fail(400, { section: 'plan' as const, message: 'Indica el nombre y, si conoces el rendimiento, un número entero de porciones.' });
    }
    if (!await planPreparation(database(), params.id, user.id, params.mealId, name, expected, field(form, 'preparationId') || undefined)) {
      error(404, 'Comida o preparación no encontrada');
    }
    redirect(303, mealPath(params.id, params.mealId));
  },
  removePreparation: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const id = field(await request.formData(), 'preparationId');
    const result = await removePreparation(database(), params.id, user.id, params.mealId, id);
    if (result === null) error(404, 'Comida o preparación no encontrada');
    if (!result) return fail(409, { section: 'plan' as const, message: 'Esta preparación está vinculada a otra comida. Puedes ajustar su rendimiento previsto.' });
    redirect(303, mealPath(params.id, params.mealId));
  },
  record: async ({ request, locals, params }) => {
    const user = requireUser(locals);
    const form = await request.formData();
    const draft = recordDraft(form);
    const input = validatedRecord(draft, field(form, 'reassign') === 'yes' ? fields(form, 'affectedMeal') : []);
    if (!input) return recordFailure(400, 'Revisa las cantidades, las fechas y los nombres. Las porciones deben ser enteras.', draft);
    const result = await registerMeal(database(), params.id, user.id, params.mealId, input);
    if (!result || result.code === 'missing') error(404, 'Comida no encontrada');
    if (result.code === 'saved') redirect(303, mealPath(params.id, params.mealId));
    if (result.code === 'stale') return recordFailure(409, 'El registro ya cambió. Revisa los datos actuales antes de guardarlo.');
    if (result.code === 'reserved') {
      return recordFailure(409, 'Este registro toma cantidades reservadas para otras comidas.', draft, result.affected);
    }
    if (result.code === 'balance') {
      return recordFailure(400, `El ajuste en «${result.name}» supera el saldo. Revisa el consumo o las porciones ya usadas.`, draft);
    }
    const messages = {
      participants: 'Selecciona al menos un comensal del hogar.',
      usage: 'Revisa las tandas usadas. Cada tanda se puede agregar una vez y las porciones deben ser enteras.',
      output: 'Confirma el rendimiento de cada preparación, aunque haya rendido cero.'
    };
    return recordFailure(400, messages[result.code], draft);
  }
} satisfies Actions;
