// Ventana de bienvenida de Sinaloa Pro: sale al arrancar y al crear un proyecto nuevo, y se quita sola a los 7
// segundos o al pulsar la X (también con Escape). Su casilla «Volver a mostrar» decide si vuelve a salir: desmarcada,
// el editor ya no la abre (se recupera desde Ayuda → Ver la bienvenida). La ventana de proyectos no depende de esa
// casilla: sale al abrir la aplicación con bienvenida o sin ella. Con `?bienvenida=no` no se muestra ninguna de las
// dos, que es lo que usan el resto de pruebas para no tapar la interfaz.
import { test, expect, type Page } from '@playwright/test';

const BIENVENIDA = '.welcome-splash';
const MOSTRAR = { name: 'Volver a mostrar' };

async function arrancar(page: Page, sufijo = '') {
  await page.goto(`/${sufijo}`);
  await expect(page.locator('.vegas-toolbar')).toBeVisible({ timeout: 20000 });
}

/**
 * Recarga con un arranque limpio (sin la copia automática del proyecto, que el editor reescribe al cerrar la página)
 * pero conservando la preferencia de la bienvenida, que es lo que se está comprobando.
 */
async function recargarLimpio(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.removeItem('corte15-autosave-v1');
      localStorage.removeItem('corte15-pendiente-v1');
    } catch {
      /* sin almacenamiento no hay copia que quitar */
    }
  });
  await page.reload();
  await expect(page.locator('.vegas-toolbar')).toBeVisible({ timeout: 20000 });
}

test('al abrir el editor sale la bienvenida con el nombre, la licencia y la firma', async ({ page }) => {
  await arrancar(page);
  const bienvenida = page.locator(BIENVENIDA);
  await expect(bienvenida).toBeVisible();
  await expect(bienvenida).toContainText('Sinaloa Pro');
  await expect(bienvenida).toContainText('gratuito');
  await expect(bienvenida).toContainText('código abierto');
  await expect(bienvenida).toContainText('Hecho con cariño de parte de @andresibarrali');
  await expect(bienvenida.getByRole('checkbox', MOSTRAR), 'la casilla «Volver a mostrar» empieza marcada').toBeChecked();
  // Se va sola: no hace falta tocar nada.
  await expect(bienvenida, 'la bienvenida se cierra sola a los 7 segundos').toHaveCount(0, { timeout: 12000 });
});

test('la X de la esquina la cierra al momento', async ({ page }) => {
  await arrancar(page);
  await expect(page.locator(BIENVENIDA)).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar la bienvenida' }).click();
  await expect(page.locator(BIENVENIDA)).toHaveCount(0);
  // Y no vuelve a salir hasta que se cree otro proyecto.
  await page.waitForTimeout(1200);
  await expect(page.locator(BIENVENIDA)).toHaveCount(0);
});

test('Escape también la cierra', async ({ page }) => {
  await arrancar(page);
  await expect(page.locator(BIENVENIDA)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator(BIENVENIDA)).toHaveCount(0);
});

test('crear un proyecto nuevo vuelve a mostrar la bienvenida', async ({ page }) => {
  await arrancar(page);
  await expect(page.locator(BIENVENIDA)).toHaveCount(0, { timeout: 12000 });
  // Tras la bienvenida se abre la ventana de proyectos: se cierra para seguir en el editor.
  await page.getByRole('button', { name: 'Ir al editor' }).click();
  await expect(page.getByTestId('project-hub')).toHaveCount(0);
  await page.getByRole('button', { name: 'Nuevo proyecto', exact: true }).first().click();
  await page.getByRole('button', { name: 'Crear proyecto vacío' }).click();
  await expect(page.locator(BIENVENIDA)).toBeVisible();
  await expect(page.locator('.statusbar [role=status]')).toBeVisible();
});

test('con ?bienvenida=no no aparece ni tapa la interfaz', async ({ page }) => {
  await arrancar(page, '?bienvenida=no');
  await page.waitForTimeout(1200);
  await expect(page.locator(BIENVENIDA)).toHaveCount(0);
  await expect(page.getByTestId('project-hub'), 'el modo de pruebas tampoco abre la ventana de proyectos').toHaveCount(0);
});

test('desmarcar «Volver a mostrar» la desactiva: no sale al arrancar ni al crear un proyecto', async ({ page }) => {
  await arrancar(page);
  const casilla = page.locator(BIENVENIDA).getByRole('checkbox', MOSTRAR);
  await expect(casilla).toBeChecked();
  await casilla.uncheck();
  await expect(page.locator(BIENVENIDA)).toContainText('No volverá a salir');
  await page.getByRole('button', { name: 'Cerrar la bienvenida' }).click();
  await expect(page.locator(BIENVENIDA)).toHaveCount(0);

  // Ya no vuelve a salir al abrir el editor, pero la ventana de proyectos sí sale.
  await recargarLimpio(page);
  await page.waitForTimeout(1200);
  await expect(page.locator(BIENVENIDA)).toHaveCount(0);
  await expect(page.getByTestId('project-hub'), 'la ventana de proyectos sale aunque la bienvenida esté desactivada').toBeVisible();
  await page.getByRole('button', { name: 'Ir al editor' }).click();
  await expect(page.getByTestId('project-hub')).toHaveCount(0);

  // Ni al crear un proyecto nuevo desde el menú.
  await page.getByRole('button', { name: 'Nuevo proyecto', exact: true }).first().click();
  await page.getByRole('button', { name: 'Crear proyecto vacío' }).click();
  await page.waitForTimeout(1200);
  await expect(page.locator(BIENVENIDA)).toHaveCount(0);
});

test('desde Ayuda se vuelve a abrir y a activar la bienvenida', async ({ page }) => {
  await arrancar(page);
  await page.locator(BIENVENIDA).getByRole('checkbox', MOSTRAR).uncheck();
  await page.getByRole('button', { name: 'Cerrar la bienvenida' }).click();
  await recargarLimpio(page);
  await expect(page.locator(BIENVENIDA)).toHaveCount(0);
  await expect(page.getByTestId('project-hub')).toBeVisible();
  await page.getByRole('button', { name: 'Ir al editor' }).click();

  // La bienvenida desactivada sigue a mano en Ayuda, con la casilla desmarcada.
  await page.locator('.menubar').getByRole('button', { name: 'Ayuda' }).click();
  await page.getByRole('menuitem', { name: 'Ver la bienvenida' }).click();
  await expect(page.locator(BIENVENIDA)).toBeVisible();
  const casilla = page.locator(BIENVENIDA).getByRole('checkbox', MOSTRAR);
  await expect(casilla).not.toBeChecked();

  // Al volver a marcarla, sale otra vez al abrir el editor.
  await casilla.check();
  await expect(page.locator(BIENVENIDA)).toContainText('volverá a salir');
  await page.keyboard.press('Escape');
  await expect(page.locator(BIENVENIDA)).toHaveCount(0);
  await recargarLimpio(page);
  await expect(page.locator(BIENVENIDA)).toBeVisible();
});
