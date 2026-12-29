import { describe, expect, it } from 'vitest';
import { householdDestination } from '../src/lib/household-navigation';

describe('cambio de hogar desde la pantalla actual', () => {
  it.each([
    ['/hogares/first', '/hogares/second'],
    ['/hogares/first/calendario?semana=2027-01-04&vista=mi-semana', '/hogares/second/calendario?semana=2027-01-04&vista=mi-semana'],
    ['/hogares/first/compras?semana=2027-01-04', '/hogares/second/compras?semana=2027-01-04'],
    ['/hogares/first/inventario', '/hogares/second/inventario'],
    ['/hogares/first/comidas/meal?registrar=1', '/hogares/second/calendario'],
    ['/hogares/first/calendario?semana=2027-01-04&editar=meal&nueva=1&fecha=2027-01-05', '/hogares/second/calendario?semana=2027-01-04'],
    ['/hogares/first/compras?semana=2027-01-04&editar=need&comida=meal', '/hogares/second/compras?semana=2027-01-04'],
    ['/hogares/first/inventario?lote=batch#tanda', '/hogares/second/inventario'],
    ['/hogares?seleccionar', '/hogares/second'],
    ['/hogares?crear', '/hogares/second']
  ])('mantiene la sección y descarta referencias del otro hogar: %s', (path, expected) => {
    expect(householdDestination('second', new URL(path, 'https://example.test'))).toBe(expected);
  });
});
