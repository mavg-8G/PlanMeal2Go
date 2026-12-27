import { mealSlots, type MealSlot } from './calendar';

export const stockLocations = ['refrigerador', 'congelador', 'despensa', 'otra'] as const;
export type StockLocation = typeof stockLocations[number];
export type StockKind = 'raw' | 'cooked';
export type MealStatus = 'planned' | 'completed' | 'cancelled';
export type OutputMode = 'yield' | 'leftovers';
export type RecordDraft = {
  revision: number;
  participants: string[];
  usage: { batchId: string; quantity: string }[];
  outputs: { preparationId: string; name: string; mode: string; total: string; served: string; location: string; target: string }[];
};
export const portions = 'porciones';
export const maxQuantity = 2_147_483_647;

export type Batch = {
  id: string; kind: StockKind; name: string; unit: string; date: string;
  location: StockLocation; target: string | null; balance: number;
};
export type Preparation = {
  id: string; mealId: string; mealName: string; status: MealStatus; date: string; slot: MealSlot;
  name: string; expected: number | null; batchId: string | null; mode: OutputMode | null;
};
export type Allocation = {
  id: string; mealId: string; mealName: string; date: string; slot: MealSlot;
  batchId: string | null; preparationId: string | null; quantity: number; created: Date;
};
export type Reservation = Allocation & {
  name: string; unit: string; source: string; actualBatchId: string | null;
  filled: number; anticipated: boolean; beforePreparation: boolean; afterTarget: boolean;
};

export function parseQuantity(text: string, whole = false) {
  const cleaned = text.trim();
  if (!/^\d+(?:[.,]\d{1,3})?$/.test(cleaned)) return null;
  const [integer, fraction = ''] = cleaned.split(/[.,]/);
  const value = Number(integer) * 1000 + Number(fraction.padEnd(3, '0'));
  return value <= maxQuantity && (!whole || value % 1000 === 0) ? value : null;
}

export function quantityText(quantity: number) {
  return String(quantity / 1000);
}

const numberFormat = new Intl.NumberFormat('es', { maximumFractionDigits: 3 });
export function describeQuantity(quantity: number, unit: string) {
  const singular = unit === 'porciones' ? 'porción' : unit === 'piezas' ? 'pieza' : unit;
  return `${numberFormat.format(quantity / 1000)} ${quantity === 1000 ? singular : unit}`;
}

export function describeFree(quantity: number, unit: string) {
  return `${describeQuantity(quantity, unit)} ${quantity === 1000 ? 'libre' : 'libres'}`;
}

export function stockLocation(value: string): value is StockLocation {
  return stockLocations.some((location) => location === value);
}

export function compareSchedule(a: { date: string; slot: MealSlot }, b: { date: string; slot: MealSlot }) {
  return a.date.localeCompare(b.date) ||
    mealSlots.findIndex(({ value }) => value === a.slot) - mealSlots.findIndex(({ value }) => value === b.slot);
}

export function allocateStock(batches: Batch[], preparations: Preparation[], allocations: Allocation[]) {
  const batchById = new Map(batches.map((batch) => [batch.id, batch]));
  const prepById = new Map(preparations.map((prep) => [prep.id, prep]));
  const remaining = new Map<string, number>();
  const reservations: Reservation[] = [];
  const sorted = [...allocations].sort((a, b) => compareSchedule(a, b) ||
    a.created.getTime() - b.created.getTime() || a.id.localeCompare(b.id));
  for (const allocation of sorted) {
    const prep = allocation.preparationId ? prepById.get(allocation.preparationId) : undefined;
    const batchId = allocation.batchId ?? prep?.batchId ?? null;
    const batch = batchId ? batchById.get(batchId) : undefined;
    const source = batch ? `batch:${batch.id}` : `prep:${allocation.preparationId}`;
    const balance = batch?.balance ?? (prep?.status === 'planned' ? prep.expected ?? 0 : 0);
    const beforePreparation = !!prep && compareSchedule(allocation, prep) < 0;
    const remainingQuantity = remaining.get(source) ?? balance;
    const filled = beforePreparation ? 0 : Math.min(allocation.quantity, remainingQuantity);
    remaining.set(source, remainingQuantity - filled);
    reservations.push({
      ...allocation, name: batch?.name ?? prep?.name ?? '', unit: batch?.unit ?? portions,
      source, actualBatchId: batchId, filled, anticipated: !batch,
      beforePreparation, afterTarget: !!batch?.target && allocation.date > batch.target
    });
  }
  const stock = batches.map((batch) => {
    const free = remaining.get(`batch:${batch.id}`) ?? batch.balance;
    return { ...batch, free, reserved: batch.balance - free };
  });
  const forecasts = preparations.filter((prep) => prep.status === 'planned' && prep.expected).map((prep) => ({
    ...prep, free: remaining.get(`prep:${prep.id}`) ?? prep.expected ?? 0
  }));
  return { stock, forecasts, reservations };
}

export function stockLosses(reservations: Reservation[], nextBalances: Map<string, number>, recordingMealId: string) {
  const remaining = new Map(nextBalances);
  const affected = new Map<string, string>();
  for (const reservation of reservations) {
    if (!reservation.actualBatchId || reservation.mealId === recordingMealId || reservation.beforePreparation) continue;
    const budget = remaining.get(reservation.actualBatchId);
    if (budget === undefined) continue;
    const nextFill = Math.min(budget, reservation.quantity);
    remaining.set(reservation.actualBatchId, budget - nextFill);
    if (nextFill < reservation.filled) affected.set(reservation.mealId, reservation.mealName);
  }
  return [...affected].map(([id, name]) => ({ id, name }));
}

export function stockByTarget<T extends { target: string | null; date: string; name: string }>(a: T, b: T) {
  return (a.target ?? '9999-12-31').localeCompare(b.target ?? '9999-12-31') ||
    a.date.localeCompare(b.date) || a.name.localeCompare(b.name);
}

export function nearTarget(target: string | null, today: string) {
  if (!target) return false;
  return Date.parse(target) - Date.parse(today) <= 3 * 86_400_000;
}
