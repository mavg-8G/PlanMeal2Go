import { describe, expect, it } from 'vitest';
import { setupKeyMatches, timezoneValid } from '../src/lib/server/forms';
import { normalizeUsername } from '../src/lib/username';

describe('validación de formularios', () => {
  it('normaliza nombres de usuario y rechaza correos, espacios y longitudes inválidas', () => {
    expect(normalizeUsername('  Persona-123.A_B ')).toBe('persona-123.a_b');
    expect(normalizeUsername('persona@example.com')).toBeNull();
    expect(normalizeUsername('nombre usuario')).toBeNull();
    expect(normalizeUsername('ñandú')).toBeNull();
    expect(normalizeUsername('ab')).toBeNull();
    expect(normalizeUsername('a'.repeat(64))).toBe('a'.repeat(64));
    expect(normalizeUsername('a'.repeat(65))).toBeNull();
  });

  it('acepta zonas horarias válidas', () => {
    expect(timezoneValid('America/Lima')).toBe(true);
    expect(timezoneValid('UTC')).toBe(true);
    expect(timezoneValid('America/Inexistente')).toBe(false);
  });

  it('exige una clave de alta configurada y completa', () => {
    const key = 'x'.repeat(32);
    expect(setupKeyMatches(key, key)).toBe(true);
    expect(setupKeyMatches(key, key + ' ')).toBe(false);
    expect(setupKeyMatches('corta', 'corta')).toBe(false);
    expect(setupKeyMatches(undefined, '')).toBe(false);
  });
});
