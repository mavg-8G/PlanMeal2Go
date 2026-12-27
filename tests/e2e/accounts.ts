import type { Page } from '@playwright/test';

export const testPassword = 'test-password-for-planmeal';
const setupKey = 'development-only-owner-secret-e2e-example';

export async function register(page: Page, name: string, email?: string) {
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Crear cuenta' }) });
  await form.getByLabel('Nombre').fill(name);
  if (email) {
    await form.getByLabel('Correo').fill(email);
    await form.getByLabel('Clave de alta').fill(setupKey);
  }
  await form.getByLabel('Contraseña').fill(testPassword);
  await form.getByRole('button', { name: 'Crear cuenta' }).click();
}
