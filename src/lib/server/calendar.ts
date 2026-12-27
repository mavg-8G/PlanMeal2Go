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
        EXISTS (SELECT 1 FROM dbo.meal_participants AS mine
          WHERE mine.household_id = m.household_id AND mine.meal_id = m.id AND mine.user_id = ${userId})
        OR EXISTS (SELECT 1 FROM dbo.meal_record_diners AS mine
          WHERE mine.household_id = m.household_id AND mine.meal_id = m.id AND mine.user_id = ${userId})
      )`
    : sql``;
  const { rows } = await sql<MealRow>`
    SELECT m.id, m.name, CONVERT(char(10), m.meal_date, 23) AS [date], m.slot, m.status, diner.user_id AS userId, diner.name AS userName
    FROM dbo.meals AS m
    JOIN dbo.memberships AS membership ON membership.household_id = m.household_id AND membership.user_id = ${userId}
    OUTER APPLY (
      SELECT r.user_id, r.name FROM dbo.meal_record_diners AS r
      WHERE r.household_id = m.household_id AND r.meal_id = m.id AND m.status = N'completed'
      UNION ALL
      SELECT p.user_id, u.name FROM dbo.meal_participants AS p JOIN dbo.[user] AS u ON u.id = p.user_id
      WHERE p.household_id = m.household_id AND p.meal_id = m.id AND m.status = N'planned'
    ) AS diner
    WHERE m.household_id = ${householdId} AND m.status <> N'cancelled'
      AND m.meal_date BETWEEN CONVERT(date, ${week.start}, 23) AND CONVERT(date, ${week.end}, 23)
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
  await sql`DELETE FROM dbo.meal_participants WHERE household_id = ${householdId} AND meal_id = ${mealId}`.execute(db);
  for (const participant of participants) {
    await sql`
      INSERT INTO dbo.meal_participants (household_id, meal_id, user_id)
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
          UPDATE dbo.meals SET [name] = ${meal.name}, meal_date = CONVERT(date, ${meal.date}, 23), slot = ${meal.slot},
            record_revision = record_revision + 1
          OUTPUT inserted.id WHERE id = ${mealId} AND household_id = ${householdId} AND status = N'planned'
        `
      : sql<{ id: string }>`
          INSERT INTO dbo.meals (household_id, [name], meal_date, slot) OUTPUT inserted.id
          VALUES (${householdId}, ${meal.name}, CONVERT(date, ${meal.date}, 23), ${meal.slot})
        `;
    const { rows: [saved] } = await change.execute(transaction);
    if (!saved) return { code: 'missing' };
    await replaceMealParticipants(transaction, householdId, saved.id, participants);
    return { code: 'saved', id: saved.id };
  });
}

export async function deleteMeal(db: Database, householdId: string, userId: string, mealId: string) {
  if (!isUuid(householdId) || !isUuid(mealId)) return false;
  return db.transaction().execute(async (transaction) => {
    await lockHousehold(transaction, householdId);
    const { rows } = await sql`
      UPDATE dbo.meals SET status = N'cancelled' OUTPUT inserted.id
      WHERE id = ${mealId} AND household_id = ${householdId} AND status = N'planned'
        AND EXISTS (SELECT 1 FROM dbo.memberships WHERE household_id = ${householdId} AND user_id = ${userId})
    `.execute(transaction);
    return rows.length === 1;
  });
}
