import { deleteTestHousehold } from '../database-cleanup';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { sql } from 'kysely';
import { connectDatabase, databaseOptions } from '../../scripts/database.mjs';
import { register } from './accounts';

async function addLunch(page: Page, day: string, name: string, diners: string[]) {
  await page.getByRole('link', { name: `Añadir almuerzo del ${day}` }).click();
  await expect(page.getByLabel('Turno')).toHaveValue('lunch');
  await page.getByLabel('Nombre de la comida').fill(name);
  for (const person of ['Álex', 'Cris']) {
    await page.getByRole('checkbox', { name: person }).setChecked(diners.includes(person));
  }
  await page.getByRole('button', { name: 'Guardar comida' }).click();
}

test('dos cuentas pueden planear comidas y consultar su semana personal', async ({ browser, page }) => {
  test.setTimeout(60_000);
  const suffix = randomUUID();
  const ownerUsername = `planner-${suffix}`;
  const partnerUsername = `diner-${suffix}`;
  const partnerContext = await browser.newContext();
  const db = connectDatabase(databaseOptions(process.env, 'TEST_'));
  let householdId: string | undefined;

  try {
    await page.goto('/acceso');
    await register(page, 'Álex', ownerUsername);
    await page.getByLabel('Nombre del hogar').fill('Nuestra semana');
    await page.getByRole('button', { name: 'Crear hogar' }).click();
    await expect(page.getByRole('heading', { name: 'Nuestra semana' })).toBeVisible();
    householdId = new URL(page.url()).pathname.split('/').at(-1);
    await page.getByLabel('Nombre de usuario de la persona').fill(partnerUsername);
    await page.getByRole('button', { name: 'Generar enlace' }).click();
    const invitation = await page.getByLabel('Enlace para compartir').inputValue();
    const partner = await partnerContext.newPage();
    await partner.goto(invitation);
    await partner.getByRole('link', { name: 'Continuar' }).click();
    await register(partner, 'Cris');
    await partner.getByRole('button', { name: 'Aceptar invitación' }).click();
    await expect(partner.getByRole('heading', { name: 'Nuestra semana' })).toBeVisible();

    await page.getByRole('link', { name: 'Ver calendario' }).click();
    await expect(page).toHaveURL(/\/calendario(?:[?#]|$)/);
    const calendarUrl = new URL(page.url());
    calendarUrl.searchParams.set('semana', '2027-01-04');
    await page.goto(calendarUrl.toString());
    await expect(page.getByRole('heading', { name: 'Desayuno' })).toHaveCount(7);
    await expect(page.getByRole('heading', { name: 'Merienda' })).toHaveCount(7);

    await addLunch(page, 'martes', 'Pollo', []);
    await expect(page.getByRole('alert')).toHaveText('Selecciona al menos un comensal que pertenezca a este hogar.');
    await expect(page.getByLabel('Nombre de la comida')).toHaveValue('Pollo');
    await page.getByRole('checkbox', { name: 'Álex' }).check();
    await page.getByRole('button', { name: 'Guardar comida' }).click();
    await expect(page.getByRole('link', { name: 'Editar Pollo' })).toBeVisible();
    await addLunch(page, 'martes', 'Sopa', ['Cris']);
    await addLunch(page, 'jueves', 'Arroz', ['Álex', 'Cris']);
    const tuesday = page.getByRole('region', { name: 'Almuerzo del martes' });
    await expect(tuesday.getByRole('link', { name: 'Editar Pollo' })).toBeVisible();
    await expect(tuesday.getByRole('link', { name: 'Editar Sopa' })).toBeVisible();

    await page.getByRole('link', { name: 'Mi semana' }).click();
    await expect(page.getByRole('link', { name: 'Editar Sopa' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Editar Pollo' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Editar Arroz' })).toBeVisible();
    await partner.goto(calendarUrl.toString());
    await partner.getByRole('link', { name: 'Mi semana' }).click();
    await expect(partner.getByRole('link', { name: 'Editar Pollo' })).toHaveCount(0);
    await expect(partner.getByRole('link', { name: 'Editar Sopa' })).toBeVisible();
    await expect(partner.getByRole('link', { name: 'Editar Arroz' })).toBeVisible();

    await page.getByRole('link', { name: 'Semana siguiente' }).click();
    await expect(page).toHaveURL(/semana=2027-01-11/);
    await expect(page.getByRole('link', { name: 'Editar Pollo' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Semana anterior' }).click();
    await page.getByRole('link', { name: 'Editar Pollo' }).click();
    await expect(page.getByLabel('Nombre de la comida')).toHaveValue('Pollo');
    await page.getByLabel('Fecha').fill('2027-01-11');
    await page.getByLabel('Turno').selectOption('breakfast');
    await page.getByRole('button', { name: 'Guardar comida' }).click();
    await expect(page).toHaveURL(/semana=2027-01-11/);
    const moved = page.getByRole('region', { name: 'Desayuno del lunes' }).getByRole('link', { name: 'Editar Pollo' });
    await expect(moved).toBeVisible();
    await moved.click();
    await page.getByRole('button', { name: 'Eliminar comida' }).click();
    await expect(moved).toHaveCount(0);
  } finally {
    await partnerContext.close();
    try {
      if (householdId) await deleteTestHousehold(db, householdId);
      await sql`DELETE FROM \`user\` WHERE username IN (${ownerUsername}, ${partnerUsername})`.execute(db);
    } finally {
      await db.destroy();
    }
  }
});
