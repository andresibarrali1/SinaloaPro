import {test, expect, type Page} from '@playwright/test';

// Mover el encuadre desde la vista previa con varios elementos seleccionados aplica la misma diferencia a todos.
test('mover desde la vista previa aplica la posición a toda la selección', async ({page}) => {
  const guardado = (target: Page) => target.evaluate((): {id: string; x: number; y: number}[] => {
    const project = JSON.parse(localStorage.getItem('corte15-autosave-v1') || '{}');
    return (project.events || []).map((event: {id: string; transform: {x: number; y: number}}) => ({id: event.id, x: event.transform.x, y: event.transform.y}));
  });
  await page.goto('/?bienvenida=no', {waitUntil: 'domcontentloaded'});
  await page.evaluate(() => localStorage.clear());
  await page.reload({waitUntil: 'domcontentloaded'});
  await expect(page.locator('.vegas-toolbar')).toBeVisible({timeout: 60000});
  await page.locator('input[type=file]').nth(0).setInputFiles(['tests/fixtures/cuadro.png', 'tests/fixtures/bandas-laterales.png']);
  await expect(page.locator('.media-item')).toHaveCount(2, {timeout: 30000});
  await page.locator('.media-item').nth(0).dblclick();
  await expect(page.locator('.timeline-event')).toHaveCount(1, {timeout: 20000});
  // Una pista de vídeo más: así los dos elementos se ven y se pueden seleccionar a la vez.
  await page.locator('.track-lane.video').nth(0).click({button: 'right', position: {x: 500, y: 10}});
  await page.getByRole('menuitem', {name: 'Crear nueva pista de vídeo'}).click();
  await page.waitForTimeout(400);
  await page.locator('.media-item').nth(1).dragTo(page.locator('.track-lane.video').last(), {targetPosition: {x: 60, y: 10}});
  await expect(page.locator('.timeline-event')).toHaveCount(2, {timeout: 20000});
  await expect.poll(async () => (await guardado(page)).length, {message: 'los dos eventos quedan guardados', timeout: 10000}).toBe(2);
  const events = page.locator('.timeline-event');
  await events.nth(0).click({position: {x: 8, y: 8}});
  await events.nth(1).click({position: {x: 8, y: 8}, modifiers: ['Control']});
  await expect(page.locator('.timeline-event.selected')).toHaveCount(2);
  const before = await guardado(page);
  const box = await page.locator('.preview-box').boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2 + 80, box!.y + box!.height / 2 + 40, {steps: 8});
  await page.mouse.up();
  await page.waitForTimeout(1000);
  const after = await guardado(page);
  const deltas = before.map(item => {
    const now = after.find(event => event.id === item.id)!;
    return {dx: now.x - item.x, dy: now.y - item.y};
  });
  expect(deltas).toHaveLength(2);
  expect(deltas[0].dx, 'el encuadre se movió').toBeGreaterThan(0.01);
  expect(Math.abs(deltas[1].dx - deltas[0].dx), 'los dos se movieron lo mismo en horizontal').toBeLessThan(1e-6);
  expect(Math.abs(deltas[1].dy - deltas[0].dy), 'y lo mismo en vertical').toBeLessThan(1e-6);
});

test('con Mayús el arrastre de la vista previa va en línea recta', async ({page}) => {
  const leer = () => page.evaluate(() => {
    const project = JSON.parse(localStorage.getItem('corte15-autosave-v1') || '{}');
    const first = project.events[0];
    return {x: first.transform.x as number, y: first.transform.y as number};
  });
  await page.goto('/?bienvenida=no', {waitUntil: 'domcontentloaded'});
  await page.evaluate(() => localStorage.clear());
  await page.reload({waitUntil: 'domcontentloaded'});
  await expect(page.locator('.vegas-toolbar')).toBeVisible({timeout: 60000});
  await page.locator('input[type=file]').nth(0).setInputFiles(['tests/fixtures/cuadro.png']);
  await expect(page.locator('.media-item')).toHaveCount(1, {timeout: 30000});
  await page.locator('.media-item').nth(0).dblclick();
  await expect(page.locator('.timeline-event')).toHaveCount(1, {timeout: 20000});
  await page.locator('.timeline-event').click();
  await expect.poll(async () => await page.evaluate(() => JSON.parse(localStorage.getItem('corte15-autosave-v1') || '{}').events?.length ?? 0), {timeout: 10000}).toBe(1);
  const drag = async (dx: number, dy: number) => {
    const box = await page.locator('.preview-box').boundingBox();
    await page.keyboard.down('Shift');
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width / 2 + dx, box!.y + box!.height / 2 + dy, {steps: 6});
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await page.waitForTimeout(900);
  };
  const before = await leer();
  await drag(90, 35);
  await expect(page.locator('.statusbar [role=status]')).toContainText('recto (Mayús)');
  const horizontal = await leer();
  expect(horizontal.x - before.x, 'se mueve en horizontal').toBeGreaterThan(0.01);
  expect(Math.abs(horizontal.y - before.y), 'sin desviarse en vertical').toBeLessThan(1e-9);
  await drag(15, 70);
  const vertical = await leer();
  expect(vertical.y - horizontal.y, 'se mueve en vertical').toBeGreaterThan(0.01);
  expect(Math.abs(vertical.x - horizontal.x), 'sin desviarse en horizontal').toBeLessThan(1e-9);
});
