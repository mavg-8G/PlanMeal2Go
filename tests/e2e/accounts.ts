import type { Page } from '@playwright/test';

export const testPassword = 'test-password-for-planmeal';
const setupKey = 'development-only-owner-secret-e2e-example';

export async function register(page: Page, name: string, username?: string) {
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Crear cuenta' }) });
  await form.getByLabel('Nombre visible (opcional)').fill(name);
  if (username) {
    await form.getByLabel('Nombre de usuario').fill(username);
    await form.getByLabel('Clave de alta').fill(setupKey);
  }
  await form.getByLabel('Contraseña').fill(testPassword);
  await form.getByRole('button', { name: 'Crear cuenta' }).click();
}
