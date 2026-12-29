import { deleteTestHousehold } from '../database-cleanup';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { sql } from 'kysely';
import { connectDatabase, databaseOptions } from '../../scripts/database.mjs';
import { register } from './accounts';

test('registra cuatro pechugas, cocina la mitad y reserva lo que sobró', async ({ page }) => {
  test.setTimeout(60_000);
  const username = `kitchen-${randomUUID()}`;
  const db = connectDatabase(databaseOptions(process.env, 'TEST_'));
  let householdId: string | undefined;

  try {
    await page.goto('/acceso');
    await register(page, 'Álex', username);
    await page.getByLabel('Nombre del hogar').fill('Nuestra cocina');
    await page.getByRole('button', { name: 'Crear hogar' }).click();
    await expect(page.getByRole('heading', { name: 'Nuestra cocina' })).toBeVisible();
    householdId = new URL(page.url()).pathname.split('/').at(-1);
    await page.getByRole('link', { name: 'Ver calendario' }).click();
    await expect(page).toHaveURL(/\/calendario(?:[?#]|$)/);
    await page.getByRole('link', { name: 'Inventario', exact: true }).click();
    const entry = page.locator('#alta');
    await entry.getByLabel('Alimento').fill('Pechuga');
    await entry.getByLabel('Cantidad').fill('4');
    await entry.getByLabel('Fecha de entrada').fill('2027-01-05');
    await entry.getByRole('button', { name: 'Guardar tanda' }).click();
    await expect(page.getByText('4 piezas libres')).toBeVisible();

    await page.getByRole('link', { name: 'Calendario', exact: true }).click();
    await expect(page).toHaveURL(/\/calendario(?:[?#]|$)/);
    const calendar = new URL(page.url());
    calendar.searchParams.set('semana', '2027-01-04');
    await page.goto(calendar.toString());
    await page.getByRole('link', { name: 'Añadir almuerzo del martes' }).click();
    await page.getByLabel('Nombre de la comida').fill('Pollo de hoy');
    await page.getByRole('button', { name: 'Guardar y registrar' }).click();
    await page.getByRole('button', { name: 'Añadir tanda usada' }).click();
    await page.getByLabel('Tanda usada').selectOption({ label: 'Pechuga · 2027-01-05 · refrigerador · 4 piezas libres' });
    await page.getByLabel('Cantidad usada').fill('2');
    await page.getByRole('button', { name: 'Añadir preparación' }).click();
    await page.locator('#registro').getByLabel('Nombre de la preparación').fill('Pollo cocinado');
    await page.getByLabel('Porciones que rindió').fill('4');
    await page.getByLabel('Porciones servidas').fill('2');
    await page.getByLabel('Fecha objetivo').fill('2027-01-06');
    await page.getByRole('button', { name: 'Guardar registro' }).click();
    await expect(page.getByText('4 porciones obtenidas y 2 servidas')).toBeVisible();
    await page.getByRole('link', { name: 'Inventario', exact: true }).click();
    await expect(page.getByText('2 piezas libres')).toBeVisible();
    await expect(page.getByText('2 porciones libres')).toBeVisible();

    await page.goto(calendar.toString());
    await page.getByRole('link', { name: 'Añadir almuerzo del jueves' }).click();
    await page.getByLabel('Nombre de la comida').fill('Pollo del jueves');
    await page.getByRole('button', { name: 'Guardar comida', exact: true }).click();
    await page.getByRole('link', { name: 'Preparar o registrar Pollo del jueves' }).click();
    await page.getByLabel('Qué reservar').selectOption({
      label: 'Pollo cocinado · 2027-01-05 · refrigerador · 2 porciones libres · objetivo 2027-01-06'
    });
    await page.getByLabel('Cantidad a reservar').fill('2');
    await page.getByRole('button', { name: 'Reservar', exact: true }).click();
    await expect(page.getByText('El uso previsto queda después de la fecha objetivo.')).toBeVisible();
    await page.getByRole('link', { name: 'Registrar comida' }).click();
    await expect(page.getByLabel('Cantidad usada')).toHaveValue('2');
    await page.getByLabel('Cantidad usada').fill('1');
    await page.getByRole('button', { name: 'Guardar registro' }).click();
    await page.getByRole('link', { name: 'Inventario', exact: true }).click();
    await expect(page.getByText('1 porción libre')).toBeVisible();
  } finally {
    try {
      if (householdId) await deleteTestHousehold(db, householdId);
      await sql`DELETE FROM \`user\` WHERE username = ${username}`.execute(db);
    } finally { await db.destroy(); }
  }
});
