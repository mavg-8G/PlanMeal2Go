import { sql } from 'kysely';
import type { CalendarView, MealInput, MealSlot } from '../calendar';
import type { MealStatus } from '../inventory';
import type { Database } from './db';
import { isUuid } from './forms';
import { householdForMember, listHouseholdMembers, lockHousehold } from './households';

type Meal = {
  id: string;
  name: string;
  date: string;
  slot: MealSlot;
  status: MealStatus;
  participants: { id: string; name: string }[];
};

type MealRow = Omit<Meal, 'participants'> & { userId: string | null; userName: string | null };

export async function listWeekMeals(
  db: Database,
  householdId: string,
  userId: string,
  week: { start: string; end: string },
  view: CalendarView
) {
  const personal = view === 'mi-semana'
    ? sql`AND (
        EXISTS (SELECT 1 FROM meal_participants AS mine
          WHERE mine.household_id = m.household_id AND mine.meal_id = m.id AND mine.user_id = ${userId})
        OR EXISTS (SELECT 1 FROM meal_record_diners AS mine
          WHERE mine.household_id = m.household_id AND mine.meal_id = m.id AND mine.user_id = ${userId})
      )`
    : sql``;
  const { rows } = await sql<MealRow>`
    SELECT m.id, m.name, CAST(m.meal_date AS CHAR) AS date, m.slot, m.status, diner.user_id AS userId, diner.name AS userName
    FROM meals AS m
    JOIN memberships AS membership ON membership.household_id = m.household_id AND membership.user_id = ${userId}
    LEFT JOIN (
      SELECT household_id, meal_id, user_id, name, 'completed' AS meal_status FROM meal_record_diners
      UNION ALL
      SELECT p.household_id, p.meal_id, p.user_id, u.name, 'planned' FROM meal_participants AS p JOIN \`user\` AS u ON u.id = p.user_id
    ) AS diner ON diner.household_id = m.household_id AND diner.meal_id = m.id AND diner.meal_status = m.status
    WHERE m.household_id = ${householdId} AND m.status <> 'cancelled'
      AND m.meal_date BETWEEN CAST(${week.start} AS DATE) AND CAST(${week.end} AS DATE)
      ${personal}
    ORDER BY m.meal_date, m.created_at, m.id, diner.name, diner.user_id
  `.execute(db);

  const meals = new Map<string, Meal>();
  for (const { id, name, date, slot, status, userId, userName } of rows) {
    let meal = meals.get(id);
    if (!meal) {
      meal = { id, name, date, slot, status, participants: [] };
      meals.set(id, meal);
    }
    if (userId && userName !== null) meal.participants.push({ id: userId, name: userName });
  }
  return [...meals.values()];
}

export async function replaceMealParticipants(db: Database, householdId: string, mealId: string, participants: string[]) {
  await sql`DELETE FROM meal_participants WHERE household_id = ${householdId} AND meal_id = ${mealId}`.execute(db);
  for (const participant of participants) {
    await sql`
      INSERT INTO meal_participants (household_id, meal_id, user_id)
      VALUES (${householdId}, ${mealId}, ${participant})
    `.execute(db);
  }
}

export async function saveMeal(
  db: Database, householdId: string, userId: string, meal: MealInput, mealId?: string
): Promise<{ code: 'saved'; id: string } | { code: 'missing' | 'participants' }> {
  if (!isUuid(householdId) || (mealId && !isUuid(mealId))) return { code: 'missing' };
  return db.transaction().execute(async (transaction) => {
    await lockHousehold(transaction, householdId);
    if (!await householdForMember(transaction, householdId, userId)) return { code: 'missing' };
    const members = new Set((await listHouseholdMembers(transaction, householdId)).map(({ id }) => id));
    const participants = [...new Set(meal.participants)];
    if (!participants.length || participants.some((id) => !members.has(id))) return { code: 'participants' };

    const change = mealId
      ? sql<{ id: string }>`
          UPDATE meals SET name = ${meal.name}, meal_date = CAST(${meal.date} AS DATE), slot = ${meal.slot},
            record_revision = record_revision + 1
          WHERE id = ${mealId} AND household_id = ${householdId} AND status = 'planned'
        `
      : sql<{ id: string }>`
          INSERT INTO meals (household_id, name, meal_date, slot)
          VALUES (${householdId}, ${meal.name}, CAST(${meal.date} AS DATE), ${meal.slot}) RETURNING id
        `;
    const result = await change.execute(transaction);
    const saved = mealId ? (result.numAffectedRows === 1n ? { id: mealId } : null) : result.rows[0];
    if (!saved) return { code: 'missing' };
    await replaceMealParticipants(transaction, householdId, saved.id, participants);
    return { code: 'saved', id: saved.id };
  });
}

export async function deleteMeal(db: Database, householdId: string, userId: string, mealId: string) {
  if (!isUuid(householdId) || !isUuid(mealId)) return false;
  return db.transaction().execute(async (transaction) => {
    await lockHousehold(transaction, householdId);
    const { numAffectedRows } = await sql`
      UPDATE meals SET status = 'cancelled'
      WHERE id = ${mealId} AND household_id = ${householdId} AND status = 'planned'
        AND EXISTS (SELECT 1 FROM memberships WHERE household_id = ${householdId} AND user_id = ${userId})
    `.execute(transaction);
    return numAffectedRows === 1n;
  });
}
