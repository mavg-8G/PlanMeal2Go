import { sql } from 'kysely';
import { calendarWeek, isCalendarDate } from '../calendar';
import { maxQuantity, type StockLocation } from '../inventory';
import {
  allocatePurchase, cleanShoppingLabel, shoppingKey, shoppingOrigin, type Coverage, type ShoppingNeed
} from '../shopping';
import type { Database } from './db';
import { isUuid } from './forms';
import { insertBatch, inventoryMeal, lockedInventory, stockMovement } from './inventory';
import { reducePurchaseReservations } from './shopping-reservations';

type NeedInput = { product: string; unit: string; quantity: number };
type NeedSource = { week: string } | { mealId: string; preparationId?: string };
type PurchaseInput = NeedInput & {
  id: string;
  week: string;
  date: string;
  coverage?: Coverage[];
  stock?: { location: StockLocation; target: string | null };
};
type Purchase = {
  id: string; product: string; unit: string; quantity: number; date: string; batchId: string | null;
};

function normalizedItem(input: NeedInput) {
  const product = cleanShoppingLabel(input.product);
  const unit = cleanShoppingLabel(input.unit);
  if (!product || product.length > 120 || !unit || unit.length > 30 ||
      !Number.isInteger(input.quantity) || input.quantity <= 0 || input.quantity > maxQuantity) return null;
  return { product, unit, quantity: input.quantity };
}

function isWeekStart(value: string) {
  return isCalendarDate(value) && calendarWeek(value).start === value;
}

export async function listShoppingNeeds(db: Database, householdId: string, week: { start: string; end: string }) {
  const { rows } = await sql<ShoppingNeed>`
    SELECT n.id, n.product, n.unit, n.quantity_milli AS quantity, n.created_at AS created,
      n.meal_id AS mealId, m.name AS mealName, n.preparation_id AS preparationId, p.name AS preparationName,
      CONVERT(char(10), m.meal_date, 23) AS [date], m.slot,
      CONVERT(int, COALESCE(c.covered, 0)) AS covered
    FROM dbo.shopping_needs AS n
    LEFT JOIN dbo.meals AS m ON m.household_id = n.household_id AND m.id = n.meal_id
    LEFT JOIN dbo.meal_preparations AS p ON p.household_id = n.household_id AND p.id = n.preparation_id
    OUTER APPLY (
      SELECT SUM(CONVERT(bigint, quantity_milli)) AS covered
      FROM dbo.shopping_coverage WHERE household_id = n.household_id AND need_id = n.id
    ) AS c
    WHERE n.household_id = ${householdId} AND n.archived_at IS NULL
      AND ((n.meal_id IS NULL AND n.week_start = CONVERT(date, ${week.start}, 23))
        OR (m.status = N'planned' AND p.archived_at IS NULL
          AND m.meal_date BETWEEN CONVERT(date, ${week.start}, 23) AND CONVERT(date, ${week.end}, 23)))
    ORDER BY n.created_at, n.id
  `.execute(db);
  return rows;
}

export async function listShoppingPurchases(db: Database, householdId: string, weekStart: string) {
  type Row = Purchase & { covered: number | null; source: string | null };
  const { rows } = await sql<Row>`
    SELECT p.id, p.product, p.unit, p.quantity_milli AS quantity, CONVERT(char(10), p.purchased_on, 23) AS [date],
      p.batch_id AS batchId, c.quantity_milli AS covered, c.source_name AS source
    FROM dbo.shopping_purchases AS p
    LEFT JOIN dbo.shopping_coverage AS c ON c.household_id = p.household_id AND c.purchase_id = p.id
    WHERE p.household_id = ${householdId} AND p.week_start = CONVERT(date, ${weekStart}, 23)
    ORDER BY p.purchased_on DESC, p.created_at DESC, p.id, c.need_id
  `.execute(db);
  const purchases = new Map<string, Purchase & { coverage: { quantity: number; source: string | null }[] }>();
  for (const { covered, source, ...row } of rows) {
    const purchase = purchases.get(row.id) ?? { ...row, coverage: [] };
    if (covered) purchase.coverage.push({ quantity: covered, source });
    purchases.set(row.id, purchase);
  }
  return [...purchases.values()];
}

export function addShoppingNeed(db: Database, householdId: string, userId: string, source: NeedSource, input: NeedInput) {
  const item = normalizedItem(input);
  if (!item || ('week' in source && !isWeekStart(source.week))) return null;
  return lockedInventory(db, householdId, userId, async (transaction) => {
    let mealId: string | null = null;
    let preparationId: string | null = null;
    if ('mealId' in source) {
      const meal = await inventoryMeal(transaction, householdId, source.mealId);
      if (meal?.status !== 'planned') return null;
      mealId = meal.id;
      if (source.preparationId) {
        if (!isUuid(source.preparationId)) return null;
        const { rows: [prep] } = await sql<{ id: string }>`
          SELECT id FROM dbo.meal_preparations
          WHERE household_id = ${householdId} AND meal_id = ${mealId} AND id = ${source.preparationId} AND archived_at IS NULL
        `.execute(transaction);
        if (!prep) return null;
        preparationId = prep.id;
      }
    }

    const { rows: [need] } = await sql<{ id: string }>`
      INSERT INTO dbo.shopping_needs (household_id, meal_id, preparation_id, week_start, product, unit, quantity_milli)
      OUTPUT inserted.id VALUES (${householdId}, ${mealId}, ${preparationId},
        CONVERT(date, ${'week' in source ? source.week : null}, 23), ${item.product}, ${item.unit}, ${item.quantity})
    `.execute(transaction);
    return need.id;
  });
}

async function activeNeed(db: Database, householdId: string, id: string) {
  const { rows } = await sql<Pick<ShoppingNeed, 'id' | 'mealId' | 'product' | 'unit' | 'quantity' | 'covered'>>`
    SELECT n.id, n.meal_id AS mealId, n.product, n.unit, n.quantity_milli AS quantity,
      CONVERT(int, COALESCE(c.covered, 0)) AS covered
    FROM dbo.shopping_needs AS n
    LEFT JOIN dbo.meals AS m ON m.household_id = n.household_id AND m.id = n.meal_id
    OUTER APPLY (
      SELECT SUM(CONVERT(bigint, quantity_milli)) AS covered
      FROM dbo.shopping_coverage WHERE household_id = n.household_id AND need_id = n.id
    ) AS c
    WHERE n.household_id = ${householdId} AND n.id = ${id} AND n.archived_at IS NULL
      AND (n.meal_id IS NULL OR m.status = N'planned')
  `.execute(db);
  return rows[0] ?? null;
}

export function updateShoppingNeed(db: Database, householdId: string, userId: string, id: string, input: NeedInput) {
  const item = normalizedItem(input);
  if (!item || !isUuid(id)) return null;
  return lockedInventory(db, householdId, userId, async (transaction) => {
    const need = await activeNeed(transaction, householdId, id);
    if (!need) return null;
    if (need.covered && shoppingKey(need.product, need.unit) !== shoppingKey(item.product, item.unit)) return 'purchased';
    await reducePurchaseReservations(transaction, householdId, need, item.quantity);
    await sql`
      UPDATE dbo.shopping_needs SET product = ${item.product}, unit = ${item.unit}, quantity_milli = ${item.quantity}
      WHERE household_id = ${householdId} AND id = ${need.id}
    `.execute(transaction);
    return 'saved';
  });
}

export function removeShoppingNeed(db: Database, householdId: string, userId: string, id: string) {
  if (!isUuid(id)) return null;
  return lockedInventory(db, householdId, userId, async (transaction) => {
    const need = await activeNeed(transaction, householdId, id);
    if (!need) return null;
    await reducePurchaseReservations(transaction, householdId, need, 0);
    await sql`UPDATE dbo.shopping_needs SET archived_at = SYSUTCDATETIME() WHERE household_id = ${householdId} AND id = ${need.id}`.execute(transaction);
    return true;
  });
}

export function registerPurchase(db: Database, householdId: string, userId: string, purchase: PurchaseInput) {
  const item = normalizedItem(purchase);
  if (!item || !isUuid(purchase.id) || !isWeekStart(purchase.week) || !isCalendarDate(purchase.date)) return null;
  const requested = purchase.coverage;
  if (requested && (new Set(requested.map(({ needId }) => needId)).size !== requested.length ||
    requested.some(({ needId, quantity }) => !isUuid(needId) || !Number.isInteger(quantity) || quantity <= 0) ||
    requested.reduce((total, entry) => total + entry.quantity, 0) > item.quantity)) return null;

  return lockedInventory(db, householdId, userId, async (transaction) => {
    const existing = await sql<{ id: string }>`
      SELECT id FROM dbo.shopping_purchases WHERE household_id = ${householdId} AND id = ${purchase.id}
    `.execute(transaction);
    if (existing.rows.length) return existing.rows[0].id;

    const key = shoppingKey(item.product, item.unit);
    const needs = (await listShoppingNeeds(transaction, householdId, calendarWeek(purchase.week)))
      .filter((need) => shoppingKey(need.product, need.unit) === key);
    const coverage = allocatePurchase(needs, item.quantity, requested);
    const byId = new Map(needs.map((need) => [need.id, need]));
    let batchId: string | null = null;
    if (purchase.stock) {
      batchId = await insertBatch(transaction, householdId, {
        kind: 'raw', name: item.product, unit: item.unit, date: purchase.date,
        location: purchase.stock.location, target: purchase.stock.target
      });
      await stockMovement(transaction, householdId, batchId, 'entry', item.quantity);
    }

    const { rows: [saved] } = await sql<{ id: string }>`
      INSERT INTO dbo.shopping_purchases (id, household_id, week_start, purchased_on, product, unit, quantity_milli, batch_id)
      OUTPUT inserted.id VALUES (${purchase.id}, ${householdId}, CONVERT(date, ${purchase.week}, 23),
        CONVERT(date, ${purchase.date}, 23), ${item.product}, ${item.unit}, ${item.quantity}, ${batchId})
    `.execute(transaction);
    const reserved = new Map<string, number>();
    for (const entry of coverage) {
      const need = byId.get(entry.needId)!;
      await sql`
        INSERT INTO dbo.shopping_coverage (household_id, purchase_id, need_id, quantity_milli, source_name)
        VALUES (${householdId}, ${saved.id}, ${entry.needId}, ${entry.quantity}, ${shoppingOrigin(need)})
      `.execute(transaction);
      if (batchId && need.mealId) reserved.set(need.mealId, (reserved.get(need.mealId) ?? 0) + entry.quantity);
    }
    for (const [mealId, quantity] of reserved) {
      await sql`
        INSERT INTO dbo.meal_allocations (household_id, meal_id, batch_id, quantity_milli)
        VALUES (${householdId}, ${mealId}, ${batchId}, ${quantity})
      `.execute(transaction);
    }
    return saved.id;
  });
}
