import { compareSchedule } from './inventory';
import type { MealSlot } from './calendar';

export type ShoppingNeed = {
  id: string;
  product: string;
  unit: string;
  quantity: number;
  covered: number;
  mealId: string | null;
  mealName: string | null;
  preparationId: string | null;
  preparationName: string | null;
  date: string | null;
  slot: MealSlot | null;
  created: Date;
};

export type ShoppingGroup = {
  key: string;
  product: string;
  unit: string;
  pending: number;
  needs: ShoppingNeed[];
};

export type Coverage = { needId: string; quantity: number };

export function cleanShoppingLabel(text: string) {
  return text.normalize('NFC').trim().replace(/\s+/gu, ' ');
}

export function shoppingKey(product: string, unit: string) {
  return JSON.stringify([product, unit].map((value) => cleanShoppingLabel(value).toLocaleLowerCase('es')));
}

export function remainingNeed(need: { quantity: number; covered: number }) {
  return Math.max(0, need.quantity - need.covered);
}

function needPriority(a: ShoppingNeed, b: ShoppingNeed) {
  const dateOrder = (a.date ?? '9999-12-31').localeCompare(b.date ?? '9999-12-31');
  const schedule = a.date && a.slot && b.date && b.slot
    ? compareSchedule({ date: a.date, slot: a.slot }, { date: b.date, slot: b.slot })
    : dateOrder || Number(!a.date) - Number(!b.date);
  return schedule || a.created.getTime() - b.created.getTime() || a.id.localeCompare(b.id);
}

export function groupShoppingNeeds(needs: ShoppingNeed[]) {
  const groups = new Map<string, ShoppingGroup>();
  for (const need of [...needs].sort(needPriority)) {
    const pending = remainingNeed(need);
    if (!pending) continue;
    const key = shoppingKey(need.product, need.unit);
    const group = groups.get(key) ?? { key, product: need.product, unit: need.unit, pending: 0, needs: [] };
    group.pending += pending;
    group.needs.push(need);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.product.localeCompare(b.product, 'es') || a.unit.localeCompare(b.unit, 'es'));
}

export function allocatePurchase(needs: ShoppingNeed[], quantity: number, requested?: Coverage[]) {
  const manual = requested && new Map(requested.map(({ needId, quantity }) => [needId, quantity]));
  const result: Coverage[] = [];
  let available = quantity;
  for (const need of [...needs].sort(needPriority)) {
    const pending = remainingNeed(need);
    const assigned = Math.min(available, pending, manual ? manual.get(need.id) ?? 0 : pending);
    if (assigned > 0) result.push({ needId: need.id, quantity: assigned });
    available -= assigned;
    if (!available) break;
  }
  return result;
}

export function shoppingOrigin(need: Pick<ShoppingNeed, 'mealName' | 'preparationName'>) {
  return need.preparationName ? `${need.mealName} · ${need.preparationName}` : need.mealName;
}
