import { describe, expect, it } from 'vitest';
import {
  allocateStock, nearTarget, parseQuantity, stockByTarget, stockLosses,
  type Allocation, type Batch, type Preparation
} from '../src/lib/inventory';

const stock: Batch = {
  id: 'pollo', name: 'Pollo', kind: 'cooked', unit: 'porciones', date: '2027-01-04',
  location: 'refrigerador', target: '2027-01-06', balance: 2000
};
const forecast: Preparation = {
  id: 'prep', mealId: 'cooking', mealName: 'Cocinar pollo', name: 'Pollo', status: 'planned',
  date: '2027-01-04', slot: 'lunch', expected: 4000, batchId: null, mode: null
};
const allocation = (mealId: string, date: string, overrides: Partial<Allocation> = {}): Allocation => ({
  id: mealId, mealId, mealName: mealId, date, slot: 'lunch', batchId: stock.id, preparationId: null,
  quantity: 1000, created: new Date('2027-01-01T00:00:00Z'), ...overrides
});

describe('cantidades y fechas de inventario', () => {
  it('representa fracciones crudas sin redondear y exige porciones enteras', () => {
    expect(parseQuantity('0,125')).toBe(125);
    expect(parseQuantity('2.000', true)).toBe(2000);
    expect(parseQuantity('1,5', true)).toBeNull();
    expect(parseQuantity('-1')).toBeNull();
    expect(parseQuantity('1.0001')).toBeNull();
  });

  it('ordena por fecha objetivo y avisa desde tres días antes', () => {
    const later = { ...stock, id: 'later', target: null };
    expect([later, stock].sort(stockByTarget).map(({ id }) => id)).toEqual(['pollo', 'later']);
    expect(nearTarget('2027-01-07', '2027-01-04')).toBe(true);
    expect(nearTarget('2027-01-08', '2027-01-04')).toBe(false);
    expect(nearTarget('2027-01-03', '2027-01-04')).toBe(true);
    expect(nearTarget(null, '2027-01-04')).toBe(false);
  });
});

describe('asignación de porciones', () => {
  it('prioriza la comida más próxima cuando el saldo baja y avisa por fecha objetivo', () => {
    const first = allocation('Martes', '2027-01-05', { quantity: 2000 });
    const second = allocation('Jueves', '2027-01-07');
    const summary = allocateStock([stock], [], [second, first]);
    expect(summary.stock[0]).toMatchObject({ balance: 2000, reserved: 2000, free: 0 });
    expect(summary.reservations).toMatchObject([
      { mealId: 'Martes', filled: 2000, afterTarget: false },
      { mealId: 'Jueves', filled: 0, afterTarget: true }
    ]);
  });

  it('convierte una reserva prevista en real y conserva la diferencia si rinde menos', () => {
    const request = allocation('Miércoles', '2027-01-06', { batchId: null, preparationId: forecast.id, quantity: 2000 });
    expect(allocateStock([], [forecast], [request]).reservations[0]).toMatchObject({ filled: 2000, anticipated: true });
    const actual = { ...stock, balance: 1000 };
    const cooked = { ...forecast, status: 'completed' as const, batchId: actual.id };
    expect(allocateStock([actual], [cooked], [request]).reservations[0]).toMatchObject({ filled: 1000, anticipated: false });
    const moved = { ...request, date: '2027-01-03' };
    expect(allocateStock([actual], [cooked], [moved]).reservations[0]).toMatchObject({ filled: 0, beforePreparation: true });
  });

  it('libera la reserva propia y señala solo los faltantes nuevos al confirmar', () => {
    const own = allocation('Hoy', '2027-01-05');
    const next = allocation('Mañana', '2027-01-06');
    const summary = allocateStock([stock], [], [own, next]);
    expect(stockLosses(summary.reservations, new Map([['pollo', 1000]]), own.mealId)).toEqual([]);
    expect(stockLosses(summary.reservations, new Map([['pollo', 0]]), own.mealId)).toEqual([{ id: next.mealId, name: next.mealName }]);
  });
});
