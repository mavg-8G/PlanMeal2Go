import { describe, expect, it } from 'vitest';
import { emailAddress, setupKeyMatches, timezoneValid } from '../src/lib/server/forms';

describe('validación de formularios', () => {
  it('normaliza correos y rechaza direcciones incompletas', () => {
    expect(emailAddress('  Persona@Example.COM ')).toBe('persona@example.com');
    expect(emailAddress('persona@example')).toBeNull();
    expect(emailAddress('a b@example.com')).toBeNull();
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
