// Memoria del audio, de punta a punta: un medio que no está en la línea de tiempo no conserva su PCM; al soltarlo se
// libera la memoria y `ensurePcm` lo vuelve a decodificar desde el archivo original. Se usa el AAC real de 12 minutos.
import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const fixture = path.resolve('tests/fixtures/audio-largo.m4a');

async function abrir(page: Page) {
  await page.goto('/?bienvenida=no');
  await expect(page.locator('.vegas-toolbar')).toBeVisible();
}

test('el audio que la línea de tiempo no usa se suelta y se vuelve a decodificar bajo demanda', async ({ page }) => {
  await abrir(page);
  const base64 = fs.readFileSync(fixture).toString('base64');
  const result = await page.evaluate(async (encoded) => {
    const load = (url: string): Promise<any> => import(/* @vite-ignore */ url);
    const { MediaLibrary } = await load('/lib/editor/media.ts');
    const raw = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
    const file = (name: string) => new File([raw], name, { type: 'audio/mp4' });
    const library = new MediaLibrary();
    const first = await library.import(file('audio-largo.m4a'));
    const afterFirst = library.pcmBytes;
    const second = await library.import(file('copia.m4a'));
    const both = library.pcmBytes;
    // Ninguna está en la línea de tiempo: se pueden soltar las dos.
    library.setUsage([], [first.id, second.id]);
    const freed = library.releaseUnusedPcm();
    const released = {
      bytes: library.pcmBytes,
      firstHasPcm: Boolean(library.items.get(first.id)?.pcm),
      secondHasPcm: Boolean(library.items.get(second.id)?.pcm),
    };
    const restored = await library.ensurePcm(first.id);
    const pcm = library.items.get(first.id)?.pcm;
    const afterRestore = library.pcmBytes;
    const decodedSeconds = pcm ? pcm.channels[0].length / pcm.sampleRate : 0;
    library.dispose();
    return { afterFirst, both, freed, released, restored, afterRestore, channels: pcm?.channels.length ?? 0, decodedSeconds };
  }, base64);
  expect(result.afterFirst).toBeGreaterThan(0);
  expect(result.both).toBe(result.afterFirst * 2);
  expect(result.freed).toBe(result.both);
  expect(result.released).toEqual({ bytes: 0, firstHasPcm: false, secondHasPcm: false });
  expect(result.restored).toBe(true);
  expect(result.afterRestore).toBeGreaterThan(0);
  expect(result.channels).toBeGreaterThan(0);
  expect(result.decodedSeconds).toBeCloseTo(12 * 60, 0);
});

test('un medio que no está en la línea de tiempo se abre sin audio al recargar y se prepara al insertarlo', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('.vegas-toolbar')).toBeVisible();
  await page.locator('input[type=file]').nth(0).setInputFiles([fixture]);
  const medio = page.locator('.media-item').filter({ hasText: 'audio-largo.m4a' });
  await expect(medio).toHaveCount(1, { timeout: 120000 });
  // Al recargar, el proyecto se abre sin decodificar el audio de un medio que no está en la línea de tiempo.
  await page.reload();
  await expect(medio).toHaveCount(1, { timeout: 120000 });
  await medio.dblclick();
  const evento = page.locator('.timeline-event.audio');
  await expect(evento).toHaveCount(1, { timeout: 30000 });
  // La onda pasa a leer las muestras cuando el audio ya está decodificado para la línea de tiempo.
  await expect(evento.locator('[data-waveform-source="pcm"]')).toHaveCount(1, { timeout: 120000 });
  await expect(page.getByText(/sin audio por falta de memoria/)).toHaveCount(0);
});
