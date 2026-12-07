// Ventana de proyectos: tras la bienvenida aparece el lanzador con el proyecto abierto, los guardados y los accesos
// para crear uno nuevo o abrir un archivo. Se comprueba también que la biblioteca local guarda y devuelve un proyecto
// con su medio (la imagen de prueba) y que el editor sigue funcionando con ?bienvenida=no.
import { test, expect } from '@playwright/test';
import path from 'node:path';

const cuadro = path.resolve('tests/fixtures/cuadro.png');

test('la bienvenida lleva a la ventana de proyectos y desde ahí se crea uno nuevo', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.welcome-splash')).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar la bienvenida' }).click();
  const hub = page.getByTestId('project-hub');
  await expect(hub).toBeVisible();
  await expect(hub).toContainText('Tus proyectos');
  await expect(hub).toContainText('Nuevo proyecto');
  await expect(hub).toContainText('Abrir proyecto');
  await expect(hub).toContainText('Proyectos guardados');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.resolve('evidencias', 'proyecto-hub.png') });
  await hub.getByRole('button', { name: /Nuevo proyecto/ }).click();
  await expect(hub).toHaveCount(0);
  await expect(page.locator('.titlebar')).toContainText('Proyecto');
  // La ventana también se abre desde Archivo, sin esperar a la bienvenida.
  await page.getByRole('button', { name: 'Archivo', exact: true }).click();
  await page.getByRole('menuitem', { name: /Inicio · proyectos guardados/ }).click();
  await expect(hub).toBeVisible();
  await expect(hub).toContainText('Todavía no hay otros proyectos guardados');
  await page.getByRole('button', { name: 'Cerrar la ventana de proyectos' }).click();
  await expect(hub).toHaveCount(0);
});

test('un proyecto con trabajo se guarda y se vuelve a abrir desde la ventana', async ({ page }) => {
  await page.goto('/?bienvenida=no');
  await expect(page.locator('.vegas-toolbar')).toBeVisible();
  await page.locator('input[type=file]').nth(0).setInputFiles([cuadro]);
  const media = page.locator('.media-item').filter({ hasText: 'cuadro.png' });
  await expect(media).toHaveCount(1);
  await media.dblclick();
  await expect(page.locator('.timeline-event')).toHaveCount(1);
  // La copia para la biblioteca se escribe cuando la edición se detiene.
  await page.waitForTimeout(1800);
  await page.getByRole('button', { name: 'Archivo', exact: true }).click();
  await page.getByRole('menuitem', { name: /Inicio · proyectos guardados/ }).click();
  const hub = page.getByTestId('project-hub');
  await expect(hub).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.resolve('evidencias', 'proyecto-hub-continuar.png') });
  await hub.getByRole('button', { name: /Nuevo proyecto/ }).click();
  await expect(hub).toHaveCount(0);
  await expect(page.locator('.timeline-event')).toHaveCount(0);
  // El proyecto anterior queda en «Proyectos guardados» y se recupera con su medio.
  await page.getByRole('button', { name: 'Archivo', exact: true }).click();
  await page.getByRole('menuitem', { name: /Inicio · proyectos guardados/ }).click();
  await expect(hub).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.resolve('evidencias', 'proyecto-hub-guardados.png') });
  const saved = hub.locator('.hub-card').filter({ hasText: 'Sin título' });
  await expect(saved).toHaveCount(1);
  await saved.locator('.hub-card-open').click();
  await expect(hub).toHaveCount(0);
  await expect(page.locator('.timeline-event')).toHaveCount(1, { timeout: 30000 });
});
