export const mealSlots = [
  { value: 'breakfast', label: 'Desayuno' },
  { value: 'lunch', label: 'Almuerzo' },
  { value: 'snack', label: 'Merienda' }
] as const;

export type MealSlot = typeof mealSlots[number]['value'];
export type CalendarView = 'hogar' | 'mi-semana';
export type MealInput = { name: string; date: string; slot: MealSlot; participants: string[] };

function dateKey(value: Date) {
  const year = value.getUTCFullYear();
  return year >= 1 && year <= 9999 ? value.toISOString().slice(0, 10) : null;
}

function dateValue(key: string) {
  return new Date(`${key}T00:00:00Z`);
}

export function isCalendarDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && dateKey(dateValue(value)) === value;
}

export function dateInTimezone(timezone: string, instant = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(instant);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year.padStart(4, '0')}-${values.month}-${values.day}`;
}

export function calendarWeek(date: string) {
  const monday = dateValue(date);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const offset = (days: number) => {
    const shifted = new Date(monday);
    shifted.setUTCDate(shifted.getUTCDate() + days);
    return dateKey(shifted);
  };
  const days = Array.from({ length: 7 }, (_, index) => offset(index)).filter((day) => day !== null);
  return {
    days, start: days[0], end: days[days.length - 1],
    previous: offset(-7), next: offset(7)
  };
}

export function calendarView(raw: string | null): CalendarView {
  return raw === 'mi-semana' ? 'mi-semana' : 'hogar';
}

export function isMealSlot(value: string): value is MealSlot {
  return mealSlots.some(({ value: slot }) => slot === value);
}
