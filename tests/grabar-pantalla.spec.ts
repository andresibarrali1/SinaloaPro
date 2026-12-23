// Grabadora de pantalla: botón junto a «Grabar voz», elección de micrófono, volumen y silencio del micrófono y del
// escritorio, y la toma que se puede guardar o llevar a la línea de tiempo. La captura del navegador se sustituye por
// un lienzo animado con audio, así la prueba recorre el flujo real (MediaRecorder, mezcla, importación) sin depender
// del selector del sistema.
import { test, expect, type Page } from '@playwright/test';

/** Instala una captura falsa de pantalla (vídeo de un lienzo) y un micrófono (oscilador). */
async function capturaFalsa(page: Page, options?: { cancelar?: boolean }) {
  await page.addInitScript((cancelar) => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const draw = canvas.getContext('2d')!;
    let hue = 0;
    const paint = () => {
      hue = (hue + 7) % 360;
      draw.fillStyle = `hsl(${hue} 65% 42%)`;
      draw.fillRect(0, 0, canvas.width, canvas.height);
      draw.fillStyle = '#fff';
      draw.font = 'bold 36px sans-serif';
      draw.fillText('Sinaloa Pro', 32, 90);
    };
    paint();
    setInterval(paint, 80);
    const video = canvas.captureStream(12);
    const audio = new AudioContext();
    const destination = audio.createMediaStreamDestination();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    gain.gain.value = 0.02;
    oscillator.connect(gain);
    gain.connect(destination);
    oscillator.start();
    const microphone = (() => {
      const context = new AudioContext();
      document.addEventListener('click', () => void context.resume(), { once: true });
      const out = context.createMediaStreamDestination();
      const source = context.createOscillator();
      const level = context.createGain();
      level.gain.value = 0.02;
      source.connect(level);
      level.connect(out);
      source.start();
      return out.stream;
    })();
    const media = navigator.mediaDevices;
    media.getDisplayMedia = async () => {
      if (cancelar) throw new DOMException('cancelado', 'AbortError');
      return new MediaStream([...video.getVideoTracks(), ...destination.stream.getAudioTracks()]);
    };
    media.getUserMedia = async () => microphone.clone();
    media.enumerateDevices = async () => [
      { kind: 'audioinput', deviceId: 'mic-prueba', label: 'Micrófono de prueba', groupId: 'g1' } as MediaDeviceInfo,
    ];
  }, !!options?.cancelar);
}

async function arrancar(page: Page) {
  await page.goto('/?bienvenida=no');
  await expect(page.locator('.vegas-toolbar')).toBeVisible({ timeout: 30000 });
}

test('prueba de micrófono compara la misma toma y conserva la entrada de pantalla', async ({ page }) => {
  await capturaFalsa(page);
  await arrancar(page);
  await page.evaluate(() => {
    const media = navigator.mediaDevices;
    const mic = media.getUserMedia.bind(media);
    const display = media.getDisplayMedia.bind(media);
    const state = (window as any).__micTest = {
      screens: 0, tracks: [] as MediaStreamTrack[], params: [] as AudioWorkletNodeOptions['parameterData'][],
    };
    media.getUserMedia = async options => {
      const stream = await mic(options);
      state.tracks.push(...stream.getAudioTracks());
      return stream;
    };
    media.getDisplayMedia = async options => { state.screens++; return display(options); };
    window.AudioWorkletNode = class extends AudioWorkletNode {
      constructor(ctx: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) {
        super(ctx, name, options);
        if (name === 'mic-denoise') state.params.push(options?.parameterData);
      }
    };
  });
  await page.getByRole('button', { name: 'Grabar pantalla', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const panel = dialog.getByRole('group', { name: 'Prueba de micrófono' });
  const start = panel.getByText('Probar micrófono');
  const off = panel.getByText('Sin «Solo mi voz»');
  const on = panel.getByText('Con «Solo mi voz»');
  await start.click();
  await panel.getByText('Detener prueba').waitFor();
  const meter = panel.getByRole('meter', { name: 'Nivel de entrada del micrófono' });
  await expect(meter).toHaveAttribute('aria-valuenow', '-34');
  await page.waitForTimeout(1500);
  await panel.getByText('Detener prueba').click();
  await expect(meter).toHaveCount(0);
  await off.click();
  const params = () => page.evaluate(() => (window as any).__micTest.params);
  await expect.poll(params).toEqual([expect.objectContaining({ noise: 0, breaths: 1 })]);
  await on.click();
  await expect(off).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(params).toHaveLength(2);
  const [a, b] = await params();
  expect(b).toEqual({ ...a, noise: 1 });
  await expect(on).toHaveAttribute('aria-pressed', 'false');
  await expect(panel.getByRole('alert')).toHaveCount(0);
  const tracks = () => page.evaluate(() => (window as any).__micTest.tracks.map((t: MediaStreamTrack) => t.readyState));
  expect(await tracks()).toEqual(['ended']);
  expect(await page.evaluate(() => (window as any).__micTest.screens)).toBe(0);
  await panel.getByLabel('Descartar prueba').click();
  await dialog.getByRole('button', { name: 'Elegir pantalla o ventana' }).click();
  await expect(dialog.locator('.screen-audio-row button').first()).toBeEnabled();
  await start.click();
  await expect(meter).toHaveAttribute('aria-valuenow', '-34');
  await expect(on).toBeVisible({ timeout: 10000 });
  await expect(meter).toHaveCount(0);
  expect(await tracks()).toEqual(['ended', 'live']);
  await on.click();
  await dialog.getByRole('button', { name: 'Grabar', exact: true }).click();
  await expect(panel).toHaveCount(0);
});

test('prueba de micrófono informa si falta permiso y se oculta sin entrada', async ({ page }) => {
  await capturaFalsa(page);
  await arrancar(page);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('denegado', 'NotAllowedError'); };
  });
  await page.getByRole('button', { name: 'Grabar pantalla', exact: true }).click();
  const panel = page.getByRole('group', { name: 'Prueba de micrófono' });
  await panel.getByText('Probar micrófono').click();
  await expect(panel.getByRole('alert')).toContainText('No hay permiso');
  await page.locator('.screen-audio select').selectOption('none');
  await expect(panel).toHaveCount(0);
});

test('grabar pantalla mezcla micrófono y escritorio y la toma entra en la línea de tiempo', async ({ page }) => {
  await capturaFalsa(page);
  await arrancar(page);
  const boton = page.getByRole('button', { name: 'Grabar pantalla', exact: true });
  await expect(boton).toHaveText(/Grabar pantalla/);
  await boton.click();

  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByRole('heading', { name: 'Grabar pantalla' })).toBeVisible();
  const nombre = dialogo.getByLabel('Nombre de la grabación');
  await expect(nombre).toHaveValue('Grabación de pantalla');
  await expect(dialogo.getByLabel('Qué compartir')).toBeVisible();
  // Sin fuente todavía no hay nada que regular.
  const microSilencio = dialogo.locator('.screen-audio-row button').nth(0);
  const escritorioSilencio = dialogo.locator('.screen-audio-row button').nth(1);
  await expect(microSilencio).toBeDisabled();
  await expect(escritorioSilencio).toBeDisabled();

  await nombre.fill('Demo de pantalla');
  await expect(dialogo.getByLabel('Fotogramas por segundo')).toHaveValue('60');
  await dialogo.getByRole('button', { name: 'Elegir pantalla o ventana' }).click();
  const selectorMicro = dialogo.locator('.screen-audio select');
  await expect(selectorMicro).toHaveValue('');
  await expect(selectorMicro).toContainText('Micrófono de prueba');
  await expect(microSilencio).toBeEnabled({ timeout: 20000 });
  await expect(escritorioSilencio).toBeEnabled({ timeout: 20000 });
  // La calidad real de la captura se anuncia junto al contador.
  await expect(dialogo.locator('.screen-quality')).toContainText('640×360');
  await expect(dialogo.locator('.screen-quality')).toContainText('60 fps');

  // Filtros del micrófono: el aislador de voz está activo y los filtros de apoyo se pueden quitar y volver a poner.
  const filtros = dialogo.locator('.screen-filters-toggle');
  await filtros.click();
  const respiraciones = dialogo.getByRole('checkbox', { name: 'Quitar respiraciones' });
  await expect(dialogo.getByRole('checkbox', { name: /Solo mi voz/ })).toBeChecked();
  await expect(respiraciones).toBeChecked();
  await expect(dialogo.locator('.screen-filter-count')).toHaveText('4');
  await respiraciones.uncheck();
  await expect(dialogo.locator('.screen-filter-count')).toHaveText('3');
  await expect(dialogo.locator('.screen-mic-note')).toHaveCount(0);
  await respiraciones.check();
  await expect(dialogo.locator('.screen-filter-count')).toHaveText('4');
  // El aislador es un check independiente: al quitarlo desaparece su umbral y la cadena en vivo se rearma.
  const aislador = dialogo.getByRole('checkbox', { name: /Solo mi voz/ });
  await aislador.uncheck();
  await expect(dialogo.locator('.screen-threshold')).toHaveCount(0);
  await expect(dialogo.locator('.screen-filter-count')).toHaveText('3');
  await aislador.check();
  await expect(dialogo.locator('.screen-threshold')).toHaveCount(1);
  await expect(dialogo.locator('.screen-filter-count')).toHaveText('4');

  // Volumen al 50 % del micrófono con el deslizador.
  const volumenMicro = dialogo.getByRole('slider', { name: 'Volumen del micrófono', exact: true });
  const volumenEscritorio = dialogo.getByRole('slider', { name: 'Volumen del escritorio', exact: true });
  await volumenMicro.evaluate(input => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '0.5');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(dialogo.locator('.screen-audio-row output').nth(0)).toHaveText('50 %');

  // Silenciar el micrófono lo deja a cero y bloquea su volumen; el escritorio tiene su propio silencio.
  await microSilencio.click();
  await expect(microSilencio).toHaveAttribute('aria-pressed', 'true');
  await expect(volumenMicro).toBeDisabled();
  await microSilencio.click();
  await expect(microSilencio).toHaveAttribute('aria-pressed', 'false');
  await escritorioSilencio.click();
  await expect(escritorioSilencio).toHaveAttribute('aria-pressed', 'true');
  await expect(volumenEscritorio).toBeDisabled();
  await escritorioSilencio.click();
  await expect(escritorioSilencio).toHaveAttribute('aria-pressed', 'false');
  await expect(volumenEscritorio).toBeEnabled();

  await dialogo.getByRole('button', { name: 'Grabar', exact: true }).click();
  await expect(dialogo.getByText('Grabando', { exact: true })).toBeVisible();
  await expect(dialogo.getByRole('checkbox', { name: /Solo mi voz/ })).toBeDisabled();
  await page.waitForTimeout(1600);
  await dialogo.getByRole('button', { name: 'Detener grabación' }).click();

  const vista = dialogo.locator('video[aria-label="Vista previa de la grabación"]');
  await expect(vista).toBeVisible({ timeout: 15000 });
  await expect(dialogo.getByRole('button', { name: 'Guardar vídeo…' })).toBeEnabled();
  await dialogo.getByRole('button', { name: 'Añadir a la línea del tiempo' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 60000 });
  await expect(page.locator('.timeline-event')).toHaveCount(2, { timeout: 60000 });
  await expect(page.locator('.timeline-event').filter({ hasText: 'Demo de pantalla' }), 'el vídeo y su audio agrupado').toHaveCount(2);
  await expect(page.locator('.media-item').filter({ hasText: 'Demo de pantalla' })).toHaveCount(1);
  await expect(page.locator('.statusbar [role=status]')).toContainText('Grabación de pantalla añadida');
});

test('lo grabado sigue disponible después de recargar y se reproduce', async ({ page }) => {
  await capturaFalsa(page);
  await arrancar(page);
  await page.getByRole('button', { name: 'Grabar pantalla', exact: true }).click();
  const dialogo = page.getByRole('dialog');
  await dialogo.getByRole('button', { name: 'Elegir pantalla o ventana' }).click();
  await expect(dialogo.locator('.screen-audio-row button').nth(0)).toBeEnabled({ timeout: 20000 });
  await dialogo.getByRole('button', { name: 'Grabar', exact: true }).click();
  await page.waitForTimeout(1400);
  await dialogo.getByRole('button', { name: 'Detener grabación' }).click();
  await expect(dialogo.locator('video[aria-label="Vista previa de la grabación"]')).toBeVisible({ timeout: 15000 });
  await dialogo.getByRole('button', { name: 'Añadir a la línea del tiempo' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 60000 });
  await expect(page.locator('.timeline-event')).toHaveCount(2, { timeout: 60000 });
  await page.waitForTimeout(1200);
  // Al recargar, la copia guardada del MP4 se reimporta sola: no debe quedar como medio faltante.
  await page.reload();
  await expect(page.locator('.vegas-toolbar')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('.timeline-event')).toHaveCount(2, { timeout: 60000 });
  await expect(page.locator('.media-item').filter({ hasText: 'Grabación de pantalla' })).toHaveCount(1, { timeout: 60000 });
  await expect(page.locator('.media-item.missing')).toHaveCount(0);
  await expect(page.locator('.statusbar [role=status]')).toContainText('Proyecto restaurado', { timeout: 60000 });
  await page.getByRole('button', { name: 'Reproducir / detener (Espacio)' }).click();
  await page.waitForTimeout(700);
  await expect(page.locator('.statusbar [role=status]')).not.toContainText('Revincula');
});

test('pausar la grabación de pantalla no cuenta el tiempo en pausa', async ({ page }) => {
  await capturaFalsa(page);
  await arrancar(page);
  await page.getByRole('button', { name: 'Grabar pantalla', exact: true }).click();
  const dialogo = page.getByRole('dialog');
  await dialogo.getByRole('button', { name: 'Elegir pantalla o ventana' }).click();
  await expect(dialogo.locator('.screen-audio-row button').nth(0)).toBeEnabled({ timeout: 20000 });
  await dialogo.getByRole('button', { name: 'Grabar', exact: true }).click();
  await expect(dialogo.locator('.screen-rec')).toHaveText('Grabando');
  await page.waitForTimeout(1100);
  await dialogo.getByRole('button', { name: 'Pausar' }).click();
  await expect(dialogo.locator('.screen-rec')).toHaveText('Pausado');
  const reloj = dialogo.getByLabel('Duración de la grabación');
  const congelado = await reloj.innerText();
  await page.waitForTimeout(1300);
  await expect(reloj, 'el reloj no avanza en pausa').toHaveText(congelado);
  await dialogo.getByRole('button', { name: 'Reanudar' }).click();
  await expect(dialogo.locator('.screen-rec')).toHaveText('Grabando');
  await page.waitForTimeout(1100);
  await dialogo.getByRole('button', { name: 'Detener grabación' }).click();
  await expect(dialogo.locator('video[aria-label="Vista previa de la grabación"]')).toBeVisible({ timeout: 15000 });
  await dialogo.getByRole('button', { name: 'Añadir a la línea del tiempo' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 60000 });
  await expect(page.locator('.timeline-event')).toHaveCount(2, { timeout: 60000 });
  await page.waitForTimeout(1200);
  const segundos = await page.evaluate(() => {
    const project = JSON.parse(localStorage.getItem('corte15-autosave-v1') || '{}');
    const media = project.media?.at(-1);
    return media ? media.duration / 705600000 : null;
  });
  expect(segundos).not.toBeNull();
  expect(segundos!, 'la toma dura lo grabado, no la pausa').toBeLessThan(2.9);
  expect(segundos!, 'y no se queda corta').toBeGreaterThan(1.3);
});

test('si se cancela el selector de pantalla se avisa y se puede reintentar', async ({ page }) => {
  await capturaFalsa(page, { cancelar: true });
  await arrancar(page);
  await page.getByRole('button', { name: 'Grabar pantalla', exact: true }).click();
  const dialogo = page.getByRole('dialog');
  await dialogo.getByRole('button', { name: 'Elegir pantalla o ventana' }).click();
  await expect(dialogo.getByRole('alert')).toContainText('Se canceló la selección de pantalla');
  await expect(dialogo.getByRole('button', { name: 'Elegir pantalla o ventana' })).toBeEnabled();
  await expect(dialogo.locator('.screen-audio-row button').nth(0)).toBeDisabled();
  await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('recuerda calidad, micrófono, volúmenes, silencios y filtros para la próxima vez', async ({ page }) => {
  await capturaFalsa(page);
  await arrancar(page);
  await page.getByRole('button', { name: 'Grabar pantalla', exact: true }).click();
  let dialogo = page.getByRole('dialog');
  // Calidad antes de elegir la fuente (después queda bloqueada, como la propia captura).
  await dialogo.getByLabel('Fotogramas por segundo').selectOption('30');
  await dialogo.locator('.screen-fields.quality select').nth(1).selectOption('1080p');
  await dialogo.getByRole('button', { name: 'Elegir pantalla o ventana' }).click();
  await expect(dialogo.locator('.screen-audio-row button').nth(0)).toBeEnabled();
  await dialogo.locator('.screen-audio select').selectOption('mic-prueba');
  await dialogo.getByRole('slider', { name: 'Volumen del micrófono', exact: true }).evaluate(input => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '0.35');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await dialogo.getByRole('button', { name: 'Silenciar el escritorio' }).click();
  await dialogo.locator('.screen-filters-toggle').click();
  await dialogo.getByRole('checkbox', { name: 'Quitar respiraciones' }).uncheck();
  await expect(dialogo.locator('.screen-filter-count')).toHaveText('3');
  // Cerrar en «lista para grabar» pide confirmación porque hay una fuente preparada.
  await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await dialogo.getByRole('button', { name: 'Descartar grabación' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Al recargar y abrir otra vez, todo sigue como se dejó.
  await page.reload();
  await expect(page.locator('.vegas-toolbar')).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: 'Grabar pantalla', exact: true }).click();
  dialogo = page.getByRole('dialog');
  await expect(dialogo.getByLabel('Fotogramas por segundo')).toHaveValue('30');
  await expect(dialogo.locator('.screen-fields.quality select').nth(1)).toHaveValue('1080p');
  await expect(dialogo.locator('.screen-audio select')).toHaveValue('mic-prueba');
  await expect(dialogo.getByRole('slider', { name: 'Volumen del micrófono', exact: true })).toHaveValue('0.35');
  await expect(dialogo.getByRole('button', { name: 'Activar el escritorio' })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialogo.locator('.screen-filter-count')).toHaveText('3');
  await dialogo.locator('.screen-filters-toggle').click();
  await expect(dialogo.getByRole('checkbox', { name: 'Quitar respiraciones' })).not.toBeChecked();
  // Y «Restablecer ajustes» vuelve a los valores de fábrica (y los guarda).
  await dialogo.getByRole('button', { name: 'Restablecer ajustes' }).click();
  await expect(dialogo.getByLabel('Fotogramas por segundo')).toHaveValue('60');
  await expect(dialogo.locator('.screen-audio select')).toHaveValue('');
  await expect(dialogo.locator('.screen-filter-count')).toHaveText('4');
});
