// Memoria del audio: la biblioteca suelta el audio decodificado de los medios que la línea de tiempo no usa y lo vuelve
// a decodificar cuando hace falta. Estas pruebas no decodifican archivos reales: comprueban la contabilidad y la política
// con medios ya montados a mano, que es lo que decide si un proyecto largo cabe o no en el presupuesto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MediaLibrary } from '../lib/editor/media';

const RATE = 48000;
const channel = () => new Float32Array(RATE).fill(.1);
const pcm = () => ({ channels: [channel()], sampleRate: RATE });
const bytes = channel().byteLength;

test('liberar el audio que la línea de tiempo no usa devuelve el espacio y conserva el del medio en uso', () => {
  const library = new MediaLibrary();
  library.replace('usado', { file: {} as File, firstVideo: 0, pcm: pcm() });
  library.replace('suelto', { file: {} as File, firstVideo: 0, pcm: pcm() });
  assert.equal(library.pcmBytes, bytes * 2, 'los dos medios cuentan');

  library.setUsage(['usado'], ['usado', 'suelto']);
  assert.equal(library.releaseUnusedPcm(), bytes, 'solo se suelta el que no tiene eventos');
  assert.equal(library.pcmBytes, bytes);
  assert.equal(library.pcmSizeOf('suelto'), 0);
  assert.equal(library.items.get('suelto')?.pcm, undefined, 'el archivo sigue para poder volver a decodificarlo');
  assert.ok(library.items.get('usado')?.pcm, 'el medio en uso no se toca');
});

test('los medios que ya salieron del proyecto se sueltan antes que los que siguen en la biblioteca', () => {
  const library = new MediaLibrary();
  library.replace('linea', { file: {} as File, firstVideo: 0, pcm: pcm() });
  library.replace('borrado', { file: {} as File, firstVideo: 0, pcm: pcm() });
  // `borrado` ya no está en el proyecto: se conservaba solo para deshacer.
  library.setUsage(['linea'], ['linea']);
  assert.equal(library.releaseUnusedPcm(), bytes);
  assert.ok(library.items.get('linea')?.pcm);
  assert.equal(library.items.get('borrado')?.pcm, undefined);
});

test('soltar dos veces no descuenta dos veces', () => {
  const library = new MediaLibrary();
  library.replace('a', { file: {} as File, firstVideo: 0, pcm: pcm() });
  assert.equal(library.releasePcm('a'), bytes);
  assert.equal(library.releasePcm('a'), 0);
  assert.equal(library.pcmBytes, 0);
  assert.equal(library.releasePcm('no-existe'), 0);
});

test('ensureAudio dice qué medios no puede preparar y no inventa audio', async () => {
  const library = new MediaLibrary();
  library.replace('con-audio', { file: {} as File, firstVideo: 0, pcm: pcm() });
  library.replace('sin-pista', { file: {} as File, firstVideo: 0 });
  assert.deepEqual(await library.ensureAudio(['con-audio']), [], 'ya estaba decodificado');
  assert.deepEqual(await library.ensureAudio(['sin-pista']), ['sin-pista'], 'no hay pista que decodificar');
  assert.deepEqual(await library.ensureAudio(['no-existe']), [], 'un medio ausente lo trata quien revincula');
  assert.equal(library.pcmBytes, bytes);
});

test('dispose devuelve la contabilidad a cero', () => {
  const library = new MediaLibrary();
  library.replace('a', { file: {} as File, firstVideo: 0, pcm: pcm() });
  library.dispose();
  assert.equal(library.pcmBytes, 0);
  assert.equal(library.items.size, 0);
});
