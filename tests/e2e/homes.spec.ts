import { deleteTestHousehold } from '../database-cleanup';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { sql } from 'kysely';
import { connectDatabase, databaseOptions } from '../../scripts/database.mjs';

import { register, testPassword } from './accounts';

test('abre el último hogar y permite crear y cambiar hogares desde el menú', async ({ page }) => {
  test.setTimeout(60_000);
  const suffix = randomUUID();
  const username = `homes-${suffix}`;
  const db = connectDatabase(databaseOptions(process.env, 'TEST_'));
  const householdIds: string[] = [];

  try {
    await page.goto('/acceso');
    await register(page, 'Alicia', username);
    await expect(page.getByRole('heading', { name: 'Crear hogar', exact: true })).toBeVisible();

    const createHome = async (name: string) => {
      await page.getByLabel('Nombre del hogar').fill(name);
      await page.getByLabel('Zona horaria').fill('UTC');
      await page.getByRole('button', { name: 'Crear hogar', exact: true }).click();
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
      householdIds.push(new URL(page.url()).pathname.split('/').at(-1)!);
      return page.url();
    };

    const firstName = `Primero ${suffix}`;
    const secondName = `Segundo ${suffix}`;
    const firstUrl = await createHome(firstName);
    await page.goto('/');
    await expect(page).toHaveURL(firstUrl);
    await page.getByRole('button', { name: 'Menú', exact: true }).click();
    await page.getByRole('link', { name: 'Crear nuevo hogar', exact: true }).click();

    // A server-side validation error must keep the explicit creation form open.
    await page.getByLabel('Nombre del hogar').fill('Prueba inválida');
    await page.getByLabel('Zona horaria').fill('Invalid/Timezone');
    await page.getByRole('button', { name: 'Crear hogar', exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    const secondUrl = await createHome(secondName);
    await page.goto('/');
    await expect(page).toHaveURL(secondUrl);

    for (const section of ['/calendario?semana=2027-01-04&vista=mi-semana', '/compras?semana=2027-01-04', '/inventario', '']) {
      await page.goto(`${secondUrl}${section}`);
      await page.getByRole('button', { name: `Cambiar de hogar. Actual: ${secondName}`, exact: true }).click();
      const homes = page.getByRole('dialog', { name: 'Hogares', exact: true });
      await expect(homes).toBeVisible();
      await expect(page).toHaveURL(`${secondUrl}${section}`);
      await homes.getByRole('link', { name: firstName, exact: true }).click();
      await expect(page).toHaveURL(`${firstUrl}${section}`);
      await expect(homes).not.toBeVisible();
      await expect(page.getByRole('button', { name: `Cambiar de hogar. Actual: ${firstName}`, exact: true })).toBeVisible();
    }
    await page.goto('/');
    await expect(page).toHaveURL(firstUrl);

    await page.getByRole('button', { name: 'Menú', exact: true }).click();
    await page.getByRole('link', { name: 'Cambiar de hogar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Crear hogar', exact: true })).toHaveCount(0);
    await page.getByRole('link', { name: new RegExp(firstName) }).click();
    await expect(page).toHaveURL(firstUrl);
    await page.reload();
    await page.goto('/');
    await expect(page).toHaveURL(firstUrl);

    await page.getByRole('button', { name: 'Menú', exact: true }).click();
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
    await expect(page).toHaveURL(/\/acceso$/);
    await page.getByLabel('Nombre de usuario').first().fill(username);
    await page.getByLabel('Contraseña').first().fill(testPassword);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page).toHaveURL(firstUrl);
  } finally {
    try {
      for (const id of householdIds) await deleteTestHousehold(db, id);
      await sql`DELETE FROM \`user\` WHERE username = ${username}`.execute(db);
    } finally {
      await db.destroy();
    }
  }
});

test('dos cuentas comparten un hogar y una tercera no tiene acceso', async ({ browser, page }) => {
  const suffix = randomUUID();
  const ownerUsername = `owner-${suffix}`;
  const partnerUsername = `partner-${suffix}`;
  const otherUsername = `other-${suffix}`;
  const home = `Casa ${suffix.slice(0, 8)}`;
  const partnerContext = await browser.newContext();
  const otherContext = await browser.newContext();
  const db = connectDatabase(databaseOptions(process.env, 'TEST_'));
  let householdId: string | undefined;

  try {
    await page.goto('/acceso');
    await expect(page.locator('input[type="email"]')).toHaveCount(0);
    await register(page, 'Álex', ownerUsername);
    await expect(page.getByRole('heading', { name: 'Mis hogares' })).toBeVisible();
    await page.getByLabel('Nombre del hogar').fill(home);
    await page.getByLabel('Zona horaria').fill('America/Lima');
    await page.getByRole('button', { name: 'Crear hogar' }).click();
    await expect(page.getByRole('heading', { name: home })).toBeVisible();
    const householdUrl = page.url();
    householdId = new URL(householdUrl).pathname.split('/').at(-1);
    await page.getByLabel('Nombre de usuario de la persona').fill(partnerUsername);
    await page.getByRole('button', { name: 'Generar enlace' }).click();
    const invitation = await page.getByLabel('Enlace para compartir').inputValue();

    const partner = await partnerContext.newPage();
    await partner.goto(invitation);
    await partner.getByRole('link', { name: 'Continuar' }).click();
    await register(partner, 'Cris');
    await partner.getByRole('button', { name: 'Aceptar invitación' }).click();
    await expect(partner).toHaveURL(householdUrl);
    await expect(partner.getByRole('heading', { name: home })).toBeVisible();
    await expect(partner.getByText('Álex')).toBeVisible();
    await expect(partner.getByRole('heading', { name: 'Invitar a alguien' })).toHaveCount(0);
    await page.reload();
    await expect(page.getByText('Cris', { exact: true })).toBeVisible();
    expect((await partner.goto(invitation))?.status()).toBe(404);

    const other = await otherContext.newPage();
    const origin = new URL(householdUrl).origin;
    await other.goto(`${origin}/acceso`);
    await register(other, '', otherUsername);
    await expect(other.getByRole('heading', { name: 'Mis hogares' })).toBeVisible();
    expect((await other.goto(householdUrl))?.status()).toBe(404);
    const unauthorized = await other.request.post(`${householdUrl}?/invite`, {
      headers: { origin },
      form: { username: 'unexpected-user' },
      maxRedirects: 0
    });
    expect(unauthorized.status()).toBe(404);

    await partner.goto(householdUrl);
    await partner.getByRole('button', { name: 'Menú', exact: true }).click();
    await partner.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(partner.getByRole('heading', { name: 'Acceso' })).toBeVisible();
    const formerEmail = `${partnerUsername}@example.test`;
    await sql`UPDATE \`user\` SET email = ${formerEmail} WHERE username = ${partnerUsername}`.execute(db);
    const emailLogin = await partner.request.post(`${origin}/acceso?/login`, {
      headers: { origin },
      form: { username: formerEmail, password: testPassword },
      maxRedirects: 0
    });
    expect(emailLogin.status()).toBe(400);
    await partner.getByLabel('Nombre de usuario').first().fill(partnerUsername.toUpperCase());
    await partner.getByLabel('Contraseña').first().fill(testPassword);
    await partner.getByRole('button', { name: 'Entrar' }).click();
    await expect(partner).toHaveURL(householdUrl);
    await expect(partner.getByRole('heading', { name: home })).toBeVisible();
    await page.getByRole('button', { name: 'Quitar a Cris' }).click();
    await expect(page.getByText('Cris', { exact: true })).toHaveCount(0);
    expect((await partner.goto(householdUrl))?.status()).toBe(404);
    await partner.goto('/');
    await expect(partner.getByRole('heading', { name: 'Crear hogar', exact: true })).toBeVisible();
  } finally {
    await Promise.all([partnerContext.close(), otherContext.close()]);
    try {
      if (householdId) await deleteTestHousehold(db, householdId);
      await sql`DELETE FROM \`user\` WHERE username IN (${ownerUsername}, ${partnerUsername}, ${otherUsername})`.execute(db);
    } finally {
      await db.destroy();
    }
  }
});
