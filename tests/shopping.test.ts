import { describe, expect, it } from 'vitest';
import { allocatePurchase, groupShoppingNeeds, shoppingKey, type ShoppingNeed } from '../src/lib/shopping';

function need(id: string, extra: Partial<ShoppingNeed> = {}): ShoppingNeed {
  return {
    id, product: 'Lechuga', unit: 'piezas', mealId: null, mealName: null, preparationId: null, preparationName: null,
    date: null, slot: null, quantity: 1000, covered: 0, created: new Date('2027-01-03T00:00:00Z'), ...extra
  };
}

describe('agrupación de la compra', () => {
  it('suma cantidades pendientes por producto y unidad y conserva su origen', () => {
    const groups = groupShoppingNeeds([
      need('meal-1', { mealName: 'Ensalada de lunes' }),
      need('meal-2', { product: ' lechuga ', unit: 'PIEZAS', mealName: 'Ensalada de jueves' }),
      need('kilos', { unit: 'kg' }),
      need('coffee', { product: 'Café' }),
      need('bought', { quantity: 1000, covered: 1000 })
    ]);
    expect(groups).toHaveLength(3);
    expect(groups.find((group) => group.key === shoppingKey('lechuga', 'piezas'))).toMatchObject({
      pending: 2000, needs: [{ id: 'meal-1', mealName: 'Ensalada de lunes' }, { id: 'meal-2', mealName: 'Ensalada de jueves' }]
    });
    expect(groups.find(({ unit }) => unit === 'kg')?.pending).toBe(1000);
  });
});

describe('reparto de una compra', () => {
  const needs = [
    need('later', { date: '2027-01-07', slot: 'breakfast' }),
    need('loose'),
    need('first-lunch', { date: '2027-01-04', slot: 'lunch', quantity: 2000 }),
    need('first-breakfast', { date: '2027-01-04', slot: 'breakfast', quantity: 1500, covered: 1000 })
  ];

  it('cubre los pendientes más próximos antes de los artículos sueltos', () => {
    expect(allocatePurchase(needs, 2000)).toEqual([
      { needId: 'first-breakfast', quantity: 500 }, { needId: 'first-lunch', quantity: 1500 }
    ]);
    expect(allocatePurchase(needs, 9500).map(({ quantity }) => quantity)).toEqual([500, 2000, 1000, 1000]);
  });

  it('respeta el reparto manual y limita cada asignación al saldo vigente', () => {
    expect(allocatePurchase(needs, 2000, [
      { needId: 'later', quantity: 2000 }, { needId: 'removed', quantity: 500 }
    ])).toEqual([{ needId: 'later', quantity: 1000 }]);
    expect(allocatePurchase(needs, 2000, [])).toEqual([]);
  });
});
