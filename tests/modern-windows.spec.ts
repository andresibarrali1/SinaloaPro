import { test, expect } from '@playwright/test';

test('propiedades y búsqueda de atajos en pantalla de portátil', async ({ page }) => {
  await page.setViewportSize({width: 1366, height: 768});
  await page.goto('/?bienvenida=no');
  await page.getByRole('button', {name: /^Propiedades del proyecto/}).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Guardado y recuperación')).toBeVisible();
  await expect(dialog.getByRole('button', {name: 'Guardar proyecto', exact: true})).toBeInViewport();
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.keyboard.press('Escape');
  await page.locator('button[title="Ayuda"]').first().click();
  const search = dialog.getByRole('searchbox');
  await search.fill('guardar');
  await expect(dialog.getByText('Guardar el proyecto', {exact: true})).toBeVisible();
  await search.fill('nada-coincide');
  await expect(dialog.getByText(/No hay coincidencias/)).toBeVisible();
});

test('cancelar las claves descarta la edición', async ({ page }) => {
  await page.goto('/?bienvenida=no');
  const openKeys = async () => {
    await page.getByRole('button', {name: 'Configuración', exact: true}).click();
    await page.getByRole('menuitem', {name: /Claves de API/}).click();
  };
  await openKeys();
  const field = page.getByLabel('Clave de Groq');
  await field.fill('prueba-de-cancelacion');
  await page.getByRole('dialog').getByText('Cancelar', {exact: true}).click();
  await openKeys();
  await expect(field).not.toHaveValue('prueba-de-cancelacion');
});
