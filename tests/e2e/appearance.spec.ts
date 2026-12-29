import { expect, test } from '@playwright/test';

test('el menú sin sesión muestra preferencias y acceso sin opciones de otros hogares', async ({ page }) => {
  await page.goto('/menu');
  await expect(page.getByRole('heading', { name: 'Menú', exact: true })).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(3);
  await expect(page.getByRole('link', { name: 'Iniciar sesión', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Crear nuevo hogar', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cerrar sesión', exact: true })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Secciones del hogar' })).toHaveCount(0);
});

test('permite saltar al contenido y elegir el tema con el teclado', async ({ page }) => {
  await page.goto('/menu');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Saltar al contenido', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  const light = page.getByRole('radio', { name: 'Claro', exact: true });
  await light.focus();
  await page.keyboard.press('Space');
  await expect(light).toBeChecked();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Oscuro', exact: true })).toBeChecked();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
});

test('cambia de tema aunque el navegador bloquee el almacenamiento local', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Storage blocked', 'SecurityError'); } });
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/menu');
  await page.getByRole('radio', { name: 'Oscuro', exact: true }).check();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await page.getByRole('radio', { name: 'Claro', exact: true }).check();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  expect(errors).toEqual([]);
});

test('permite abrir y cerrar las instrucciones para instalar la aplicación', async ({ page }) => {
  await page.goto('/menu');
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  const install = page.getByRole('button', { name: 'Instalar aplicación', exact: true });
  await install.click();
  await expect(install).toHaveAttribute('aria-expanded', 'true');
  const help = page.getByRole('complementary', { name: 'Instalar aplicación', exact: true });
  await expect(help).toBeVisible();
  await help.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expect(help).toHaveCount(0);
  await expect(install).toHaveAttribute('aria-expanded', 'false');
});

test('el tema sigue al dispositivo y recuerda la elección al recargar', async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: 'dark', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const page = await context.newPage();
    await page.goto('/acceso');
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
    await page.getByRole('link', { name: 'Menú', exact: true }).click();
    await page.getByRole('radio', { name: 'Claro', exact: true }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
    await page.reload();
    await expect(page.getByRole('radio', { name: 'Claro', exact: true })).toBeChecked();
    await page.getByRole('radio', { name: 'Oscuro', exact: true }).check();
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
    await page.getByRole('radio', { name: 'Automático', exact: true }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'auto');
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  } finally {
    await context.close();
  }
});

test('publica el manifiesto y los iconos para instalar la aplicación', async ({ page, request }) => {
  await page.goto('/acceso');
  const manifestUrl = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestUrl).toBeTruthy();
  const response = await request.get(manifestUrl!);
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: 'PlanMeal2Go', display: 'standalone', start_url: '/' });
  for (const size of ['192x192', '512x512']) {
    const icon = manifest.icons.find((entry: { sizes: string }) => entry.sizes === size);
    expect(icon).toBeTruthy();
    expect((await request.get(icon.src)).ok()).toBe(true);
  }
  const favicon = await page.locator('link[rel="icon"]').getAttribute('href');
  expect(favicon).toBeTruthy();
  expect((await request.get(favicon!)).ok()).toBe(true);
  expect(await page.locator('link[rel="apple-touch-icon"]').count()).toBe(1);
});
