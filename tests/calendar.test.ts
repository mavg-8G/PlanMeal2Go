import { describe, expect, it } from 'vitest';
import { calendarView, calendarWeek, dateInTimezone, isCalendarDate, isMealSlot } from '../src/lib/calendar';

describe('semanas del calendario', () => {
  it('agrupa domingo y lunes en semanas distintas y aplica la zona del hogar', () => {
    const instant = new Date('2027-01-04T01:00:00Z');
    const lima = dateInTimezone('America/Lima', instant);
    const madrid = dateInTimezone('Europe/Madrid', instant);
    expect(lima).toBe('2027-01-03');
    expect(madrid).toBe('2027-01-04');
    expect(calendarWeek(lima).start).toBe('2026-12-28');
    expect(calendarWeek(madrid).start).toBe('2027-01-04');
  });

  it('avanza de lunes a domingo al cruzar el año', () => {
    expect(calendarWeek('2027-01-01')).toEqual({
      start: '2026-12-28', end: '2027-01-03', previous: '2026-12-21', next: '2027-01-04',
      days: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']
    });
  });

  it('rechaza fechas inexistentes y respeta los límites de fecha del calendario', () => {
    expect(isCalendarDate('2028-02-29')).toBe(true);
    expect(isCalendarDate('2027-02-29')).toBe(false);
    expect(isCalendarDate('2027-01-3')).toBe(false);
    expect(isCalendarDate('0000-01-01')).toBe(false);
    expect(calendarWeek('0001-01-01').previous).toBeNull();
    expect(calendarWeek('9999-12-31')).toMatchObject({ end: '9999-12-31', next: null });
  });

  it('reconoce los tres turnos y usa Hogar como vista inicial', () => {
    expect(['breakfast', 'lunch', 'snack'].every(isMealSlot)).toBe(true);
    expect(isMealSlot('dinner')).toBe(false);
    expect(calendarView(null)).toBe('hogar');
    expect(calendarView('mi-semana')).toBe('mi-semana');
  });
});
