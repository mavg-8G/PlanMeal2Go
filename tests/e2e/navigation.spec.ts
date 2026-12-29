import { randomUUID } from 'node:crypto';
import { expect, test as base } from '@playwright/test';
import { sql } from 'kysely';
import { connectDatabase, databaseOptions } from '../../scripts/database.mjs';
import { deleteTestHousehold } from '../database-cleanup';
import { register } from './accounts';

const test = base.extend<{ home: { id: string; url: string; name: string } }>({
  home: async ({ page }, use) => {
    const username = `navigation-${randomUUID()}`;
    const name = 'La casa de los planes compartidos y las comidas de cada día';
    const db = connectDatabase(databaseOptions(process.env, 'TEST_'));
    let id: string | undefined;
    try {
      await page.goto('/acceso');
      await register(page, 'Alicia', username);
      await page.getByLabel('Nombre del hogar').fill(name);
      await page.getByLabel('Zona horaria').fill('America/Lima');
      await page.getByRole('button', { name: 'Crear hogar', exact: true }).click();
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
      const url = page.url();
      id = new URL(url).pathname.split('/').at(-1)!;
      await use({ id, url, name });
    } finally {
      try {
        if (id) await deleteTestHousehold(db, id);
        await sql`DELETE FROM \`user\` WHERE username = ${username}`.execute(db);
      } finally {
        await db.destroy();
      }
    }
  }
});

test('los accesos rápidos abren las secciones y conservan la semana al navegar', async ({ page, home }) => {
  const nav = page.getByRole('navigation', { name: 'Secciones del hogar' });
  for (const [shortcut, section, path] of [
    ['Planificar comidas', 'Calendario', '/calendario'],
    ['Organizar compras', 'Compras', '/compras'],
    ['Revisar inventario', 'Inventario', '/inventario']
  ]) {
    await page.goto(home.url);
    await page.getByRole('navigation', { name: 'Accesos rápidos' }).getByRole('link', { name: new RegExp(shortcut) }).click();
    await expect(page).toHaveURL((url) => url.pathname === `/hogares/${home.id}${path}`);
    await expect(nav.getByRole('link', { name: section, exact: true })).toHaveAttribute('aria-current', 'page');
  }
  await page.goto(`${home.url}/calendario?semana=2027-01-04`);
  await nav.getByRole('link', { name: 'Compras', exact: true }).click();
  await expect(page).toHaveURL(`${home.url}/compras?semana=2027-01-04`);
  await nav.getByRole('link', { name: 'Calendario', exact: true }).click();
  await expect(page).toHaveURL(`${home.url}/calendario?semana=2027-01-04`);
});

test('el menú y el cambio de hogar están disponibles desde todas las secciones', async ({ page, home }) => {
  for (const path of ['', '/calendario', '/compras', '/inventario']) {
    await page.goto(`${home.url}${path}`);
    await expect(page.getByRole('button', { name: `Cambiar de hogar. Actual: ${home.name}`, exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Menú', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Menú', exact: true })).toBeVisible();
    await expect(page).toHaveURL(`${home.url}${path}`);
    await expect(page.getByRole('button', { name: 'Cerrar sesión', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Crear nuevo hogar', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar menú', exact: true }).click();
    await expect(page).toHaveURL(`${home.url}${path}`);
  }
});

test('el tema se conserva al navegar y cerrar sesión impide reabrir el hogar', async ({ page, home }) => {
  await page.getByRole('button', { name: 'Menú', exact: true }).click();
  await page.getByRole('radio', { name: 'Oscuro', exact: true }).check();
  await page.getByRole('button', { name: 'Cerrar menú', exact: true }).click();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await page.getByRole('navigation', { name: 'Secciones del hogar' }).getByRole('link', { name: 'Inventario', exact: true }).click();
  await page.getByRole('button', { name: 'Menú', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Oscuro', exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await expect(page).toHaveURL(/\/acceso$/);
  await page.goto(home.url);
  await expect(page).toHaveURL(/\/acceso$/);
  await page.getByRole('button', { name: 'Menú', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Crear nuevo hogar', exact: true })).toHaveCount(0);
  await expect(page.getByText(home.name, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Iniciar sesión', exact: true })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Oscuro', exact: true })).toBeChecked();
});

test('un hogar guardado que ya no existe no bloquea la entrada', async ({ page, home }) => {
  const saved = (await page.context().cookies()).find(({ name }) => name === 'planmeal-household')!;
  await page.context().addCookies([{ ...saved, value: saved.value.replace(home.id, randomUUID()) }]);
  await page.goto('/');
  await expect(page).toHaveURL(home.url);
  await expect(page.getByRole('heading', { name: home.name, exact: true })).toBeVisible();
});

test('el calendario sigue activo al abrir el detalle de una comida', async ({ page, home }) => {
  await page.goto(`${home.url}/calendario?semana=2027-01-04`);
  await page.getByRole('link', { name: 'Nueva comida', exact: true }).click();
  await page.getByLabel('Nombre de la comida').fill('Almuerzo para compartir');
  await page.getByRole('button', { name: 'Guardar comida', exact: true }).click();
  await page.getByRole('link', { name: 'Preparar o registrar Almuerzo para compartir', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Secciones del hogar' }).getByRole('link', { name: 'Calendario', exact: true })).toHaveAttribute('aria-current', 'page');
});

test('los nombres largos y los ajustes caben en móvil, tableta y escritorio', async ({ page, home }) => {
  test.setTimeout(90_000);
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(home.url);
    const household = await page.getByRole('button', { name: `Cambiar de hogar. Actual: ${home.name}`, exact: true }).boundingBox();
    const menu = await page.getByRole('button', { name: 'Menú', exact: true }).boundingBox();
    expect(household!.height).toBe(menu!.height);
    await page.getByRole('button', { name: `Cambiar de hogar. Actual: ${home.name}`, exact: true }).click();
    const homes = page.getByRole('dialog', { name: 'Hogares', exact: true });
    await expect(homes).toBeVisible();
    const homesBounds = await homes.boundingBox();
    expect(homesBounds!.x).toBeGreaterThanOrEqual(0);
    expect(homesBounds!.x + homesBounds!.width).toBeLessThanOrEqual(width);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Menú', exact: true }).click();
    const dropdown = await page.getByRole('dialog', { name: 'Menú', exact: true }).boundingBox();
    expect(dropdown!.x).toBeGreaterThanOrEqual(0);
    expect(dropdown!.x + dropdown!.width).toBeLessThanOrEqual(width);
    await page.keyboard.press('Escape');
    for (const path of ['', '/calendario', '/compras', '/inventario', '/hogares?seleccionar', '/hogares?crear']) {
      await page.goto(path.startsWith('/hogares?') ? path : `${home.url}${path}`);
      await expect(page.getByRole('button', { name: 'Menú', exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${path} a ${width}px`).toBe(true);
    }
  }
});

test('el selector de hogar se cierra sin navegar y permite elegir el hogar actual', async ({ page, home }) => {
  const url = `${home.url}/calendario?semana=2027-01-04&vista=mi-semana`;
  await page.goto(url);
  const trigger = page.getByRole('button', { name: `Cambiar de hogar. Actual: ${home.name}`, exact: true });
  const dialog = page.getByRole('dialog', { name: 'Hogares', exact: true });
  await trigger.click();
  await expect(page).toHaveURL(url);
  await expect(dialog.getByRole('link', { name: home.name, exact: true })).toHaveAttribute('aria-current', 'true');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.mouse.click(1, 200);
  await expect(dialog).not.toBeVisible();
  await expect(page).toHaveURL(url);
  await trigger.click();
  await dialog.getByRole('link', { name: home.name, exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page).toHaveURL(url);
});

test('el calendario aprovecha el ancho de la pantalla y mantiene la semana a la vista', async ({ page, home }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${home.url}/calendario?semana=2027-01-04`);
  await expect(page.locator('.week-grid')).toBeVisible();
  const week = await page.locator('.week-grid').boundingBox();
  expect(week!.width).toBeGreaterThan(1375);
  expect(week!.y).toBeLessThan(350);
});
