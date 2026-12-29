import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('#lib/server/db', () => ({ database: vi.fn() }));
vi.mock('#lib/server/households', () => ({ listHouseholds: vi.fn(), createHousehold: vi.fn() }));

import { createHousehold, listHouseholds } from '../src/lib/server/households';
import { load as loadLayout } from '../src/routes/+layout.server';
import { actions, load as loadHouseholds } from '../src/routes/hogares/+page.server';

const user = { id: 'alice', name: 'Alicia', username: 'alice' };
const first = { id: 'first', name: 'Casa A', timezone: 'UTC', role: 'owner' as const };
const second = { ...first, id: 'second', name: 'Casa B' };

async function layout(saved?: string, id?: string, authenticated = true, origin = 'https://example.test') {
  const cookies = { get: vi.fn(() => saved), set: vi.fn() };
  const result = await loadLayout({ locals: { user: authenticated ? user : null }, cookies, params: { id }, url: new URL(origin) } as never);
  return { ...result, cookies };
}

async function homes(query = '', households = [first, second]) {
  return loadHouseholds({
    locals: { user }, url: new URL(`https://example.test/hogares${query}`),
    parent: async () => ({ households, activeHousehold: households[0] ?? null })
  } as never);
}

describe('entrada y selección de hogares', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listHouseholds).mockResolvedValue([first, second]);
  });

  it('abre el hogar guardado y recuerda los cambios solo para hogares accesibles', async () => {
    expect((await layout('alice:second')).activeHousehold).toEqual(second);
    const changed = await layout('alice:second', 'first');
    expect(changed.activeHousehold).toEqual(first);
    expect(changed.cookies.set).toHaveBeenCalledWith('planmeal-household', 'alice:first', expect.objectContaining({ httpOnly: true, path: '/' }));
    const inaccessible = await layout('alice:second', 'foreign');
    expect(inaccessible.activeHousehold).toEqual(second);
    expect(inaccessible.cookies.set).not.toHaveBeenCalled();
  });

  it('descarta hogares de otra cuenta y hogares a los que ya no se pertenece', async () => {
    expect((await layout('bob:second')).activeHousehold).toEqual(first);
    expect((await layout('alice:removed')).activeHousehold).toEqual(first);
  });

  it.each([
    ['http://127.0.0.1:4173', false],
    ['https://example.test', true]
  ])('guarda la preferencia del hogar con el protocolo correcto en %s', async (origin, secure) => {
    const result = await layout(undefined, 'second', true, origin);
    expect(result.cookies.set).toHaveBeenCalledWith('planmeal-household', 'alice:second', expect.objectContaining({ secure, httpOnly: true }));
  });

  it('no consulta hogares para una visita sin sesión', async () => {
    const result = await layout('alice:second', undefined, false);
    expect(result.user).toBeNull();
    expect(result.households).toEqual([]);
    expect(result.activeHousehold).toBeNull();
    expect(listHouseholds).not.toHaveBeenCalled();
  });

  it('omite la selección al entrar con un hogar existente', async () => {
    await expect(homes()).rejects.toMatchObject({ status: 303, location: '/hogares/first' });
  });

  it('permite cambiar de hogar sin mostrar el formulario de creación', async () => {
    expect(await homes('?seleccionar')).toMatchObject({ showCreate: false, households: [first, second] });
  });

  it('muestra la creación si no hay hogares o si se solicita desde el menú', async () => {
    expect(await homes('', [])).toMatchObject({ showCreate: true, households: [] });
    expect(await homes('?crear')).toMatchObject({ showCreate: true });
    expect(await homes('?/create&crear')).toMatchObject({ showCreate: true });
  });

  it('no mantiene un hogar activo cuando desaparece la última membresía', async () => {
    vi.mocked(listHouseholds).mockResolvedValue([]);
    const result = await layout('alice:second');
    expect(result.households).toEqual([]);
    expect(result.activeHousehold).toBeNull();
    expect(result.cookies.set).not.toHaveBeenCalled();
  });

  it('envía al acceso antes de consultar hogares si la sesión ha terminado', async () => {
    const parent = vi.fn();
    await expect(loadHouseholds({ locals: { user: null }, parent } as never))
      .rejects.toMatchObject({ status: 303, location: '/acceso' });
    expect(parent).not.toHaveBeenCalled();
  });

  it('abre el hogar actual aunque no sea el primero de la lista', async () => {
    await expect(loadHouseholds({
      locals: { user }, url: new URL('https://example.test/hogares'),
      parent: async () => ({ households: [first, second], activeHousehold: second })
    } as never)).rejects.toMatchObject({ status: 303, location: '/hogares/second' });
  });
});

describe('creación de hogares', () => {
  beforeEach(() => vi.clearAllMocks());

  function create(name: string, timezone: string, authenticated = true) {
    return actions.create({
      locals: { user: authenticated ? user : null },
      request: new Request('https://example.test/hogares?/create&crear', {
        method: 'POST', body: new URLSearchParams({ name, timezone })
      })
    } as never);
  }

  it.each([
    ['   ', 'UTC'], ['x'.repeat(81), 'UTC'], ['Casa', 'Invalid/Timezone'], ['Casa', '']
  ])('rechaza nombre o zona horaria inválidos (%s, %s)', async (name, timezone) => {
    expect(await create(name, timezone)).toMatchObject({ status: 400, data: { message: expect.any(String) } });
    expect(createHousehold).not.toHaveBeenCalled();
  });

  it('normaliza el formulario y abre el hogar creado', async () => {
    vi.mocked(createHousehold).mockResolvedValue('new-home');
    await expect(create('  Mi casa  ', ' America/Lima '))
      .rejects.toMatchObject({ status: 303, location: '/hogares/new-home' });
    expect(createHousehold).toHaveBeenCalledWith(undefined, 'alice', 'Mi casa', 'America/Lima');
  });

  it('exige una sesión para crear un hogar', async () => {
    await expect(create('Casa', 'UTC', false)).rejects.toMatchObject({ status: 303, location: '/acceso' });
    expect(createHousehold).not.toHaveBeenCalled();
  });
});
