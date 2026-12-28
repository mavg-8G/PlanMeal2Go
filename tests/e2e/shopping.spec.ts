import { deleteTestHousehold } from '../database-cleanup';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { sql } from 'kysely';
import { connectDatabase, databaseOptions } from '../../scripts/database.mjs';
import { register } from './accounts';

async function addLettuceForMeal(page: Page, calendar: string, weekday: string, mealName: string) {
  await page.goto(calendar);
  await page.getByRole('link', { name: `Añadir almuerzo del ${weekday}` }).click();
  await page.getByLabel('Nombre de la comida').fill(mealName);
  await page.getByRole('button', { name: 'Guardar comida', exact: true }).click();
  await page.getByRole('link', { name: `Preparar o registrar ${mealName}` }).click();
  await page.getByRole('link', { name: 'Añadir a compras', exact: true }).click();
  await page.getByLabel('Producto').fill('Lechuga');
  await page.getByRole('button', { name: 'Guardar pendiente' }).click();
  await expect(page.getByRole('article', { name: 'Lechuga · piezas' }).getByRole('link', { name: mealName, exact: true })).toBeVisible();
}

test('dos cuentas comparten los pendientes y registran una compra parcial y otra con alta de inventario', async ({ browser, page }) => {
  test.setTimeout(60_000);
  const suffix = randomUUID();
  const ownerUsername = `shopper-${suffix}`;
  const partnerUsername = `buyer-${suffix}`;
  const partnerContext = await browser.newContext();
  const db = connectDatabase(databaseOptions(process.env, 'TEST_'));
  let householdId: string | undefined;

  try {
    await page.goto('/acceso');
    await register(page, 'Álex', ownerUsername);
    await page.getByLabel('Nombre del hogar').fill('Compras de casa');
    await page.getByRole('button', { name: 'Crear hogar' }).click();
    await expect(page.getByRole('heading', { name: 'Compras de casa' })).toBeVisible();
    const household = page.url();
    householdId = new URL(household).pathname.split('/').at(-1);
    await page.getByLabel('Nombre de usuario de la persona').fill(partnerUsername);
    await page.getByRole('button', { name: 'Generar enlace' }).click();
    const invitation = await page.getByLabel('Enlace para compartir').inputValue();
    const partner = await partnerContext.newPage();
    await partner.goto(invitation);
    await partner.getByRole('link', { name: 'Continuar' }).click();
    await register(partner, 'Cris');
    await partner.getByRole('button', { name: 'Aceptar invitación' }).click();
    await expect(partner).toHaveURL(household);

    const calendar = household + '/calendario?semana=2027-01-04';
    const list = household + '/compras?semana=2027-01-04';
    await addLettuceForMeal(page, calendar, 'martes', 'Ensalada de martes');
    await addLettuceForMeal(page, calendar, 'jueves', 'Ensalada de jueves');
    await page.getByLabel('Producto').fill('Café');
    await page.getByLabel('Unidad').fill('paquetes');
    await page.getByRole('button', { name: 'Guardar pendiente' }).click();
    await expect(page.getByRole('article', { name: 'Café · paquetes' })).toBeVisible();
    const group = partner.getByRole('article', { name: 'Lechuga · piezas' });
    await partner.goto(list);
    await expect(group.getByText('Lechuga · 2 piezas', { exact: true })).toBeVisible();
    await group.getByRole('link', { name: 'Comprar Lechuga en piezas' }).click();
    await partner.getByLabel('Cantidad comprada (piezas)').fill('1');
    await partner.getByLabel('Fecha de compra').fill('2027-01-04');
    await partner.getByRole('button', { name: 'Guardar compra' }).click();

    await page.reload();
    const remaining = page.getByRole('article', { name: 'Lechuga · piezas' });
    await expect(remaining.getByText('Lechuga · 1 pieza', { exact: true })).toBeVisible();
    await expect(remaining.getByRole('link', { name: 'Ensalada de martes', exact: true })).toHaveCount(0);
    await expect(remaining.getByRole('link', { name: 'Ensalada de jueves', exact: true })).toBeVisible();
    await remaining.getByRole('link', { name: 'Comprar Lechuga en piezas' }).click();
    await page.getByLabel('Cantidad comprada (piezas)').fill('2');
    await page.getByLabel('Fecha de compra').fill('2027-01-04');
    await page.getByRole('checkbox', { name: 'Añadir al inventario' }).check();
    await page.getByRole('button', { name: 'Guardar compra' }).click();
    await expect(remaining).toHaveCount(0);
    await page.getByRole('link', { name: 'Ver tanda en inventario' }).click();
    await expect(page.getByText('2 piezas en total · En reserva 1 pieza')).toBeVisible();
    await expect(page.getByText('1 pieza libre')).toBeVisible();
  } finally {
    try {
      await partnerContext.close();
      if (householdId) await deleteTestHousehold(db, householdId);
      await sql`DELETE FROM \`user\` WHERE username IN (${ownerUsername}, ${partnerUsername})`.execute(db);
    } finally { await db.destroy(); }
  }
});
