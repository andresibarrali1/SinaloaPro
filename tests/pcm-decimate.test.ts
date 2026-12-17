// Antialias al reducir la frecuencia de un archivo largo: un tono por encima de la mitad de la nueva frecuencia
// no debe volver a aparecer plegado dentro de la banda audible. Es lo que hacía que un archivo de una hora
// sonara metálico ("voz de demonio") en vez de solo apagado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AntiAliasDecimator, DECIMATE_PASSES } from '../lib/editor/pcm-decimate';

const RATE = 48000;
const STEP = 8; // un archivo de una hora, estéreo 48 kHz, se decodifica a 1/8
const OUT_RATE = RATE / STEP;

function tone(hz: number, seconds = 1): Float32Array {
  const data = new Float32Array(RATE * seconds);
  for (let i = 0; i < data.length; i++) data[i] = Math.sin((2 * Math.PI * hz * i) / RATE);
  return data;
}

/** Cómo queda el archivo tal y como lo deja `decodePcmAudio`: filtrar (o no) y promediar cada grupo de `step`. */
function decimate(input: Float32Array, filter: boolean): Float32Array {
  const filtered = new Float32Array(input.length);
  if (filter) {
    const decimator = new AntiAliasDecimator(STEP, 1);
    decimator.processChannel(0, input, filtered, input.length);
  } else filtered.set(input);
  const out = new Float32Array(Math.floor(input.length / STEP));
  for (let k = 0; k < out.length; k++) {
    let sum = 0;
    for (let i = 0; i < STEP; i++) sum += filtered[k * STEP + i];
    out[k] = sum / STEP;
  }
  return out;
}

/** Amplitud de una componente frecuencial en la señal ya diezmada (correlación con seno y coseno). */
function amplitudeAt(samples: Float32Array, hz: number, skip = 200): number {
  return amplitudeIn(samples, hz, skip, samples.length);
}

function amplitudeIn(samples: Float32Array, hz: number, from: number, to: number): number {
  let real = 0, imaginary = 0, count = 0;
  for (let i = from; i < to; i++, count++) {
    const phase = (2 * Math.PI * hz * i) / OUT_RATE;
    real += samples[i] * Math.cos(phase);
    imaginary += samples[i] * Math.sin(phase);
  }
  return (2 * Math.hypot(real, imaginary)) / Math.max(1, count);
}

test('un tono de 4 kHz no vuelve a aparecer como 2 kHz al reducir a 1/8', () => {
  const input = tone(4000);
  // Sin filtro, el tono se pliega entero: 6 kHz − 4 kHz = 2 kHz con casi toda su amplitud.
  const senza = amplitudeAt(decimate(input, false), 2000);
  assert.ok(senza > 0.3, `sin antialias el pliegue tiene que ser evidente (mide ${senza.toFixed(3)})`);
  // Con la cascada de medias móviles queda muy por debajo de la señal: se pierde, no se cuela.
  const con = amplitudeAt(decimate(input, true), 2000);
  assert.ok(con < senza / 10, `el antialias tiene que bajar el pliegue más de 20 dB (${senza.toFixed(3)} → ${con.toFixed(3)})`);
  assert.ok(con < 0.05, `el pliegue tiene que quedar por debajo del 5 % (mide ${con.toFixed(3)})`);
});

test('la banda que sí cabe se conserva (la voz deja de ser un zumbido, no se queda muda)', () => {
  const input = tone(1000);
  const output = decimate(input, true);
  const level = amplitudeAt(output, 1000);
  assert.ok(level > 0.7, `un tono de 1 kHz pasa casi entero (mide ${level.toFixed(3)})`);
  assert.ok(level < 1.01, 'y no se amplifica');
});

test('sin reducción no se toca nada y el filtro es una identidad', () => {
  const input = tone(700, 0.05);
  const output = new Float32Array(input.length);
  const decimator = new AntiAliasDecimator(1, 1);
  decimator.processChannel(0, input, output, input.length);
  assert.deepEqual([...output], [...input]);
  assert.equal(DECIMATE_PASSES, 3);
});

test('el estado se mantiene entre bloques: filtrar en dos trozos da lo mismo que de una vez', () => {
  const input = tone(300, 0.2);
  const whole = new Float32Array(input.length);
  new AntiAliasDecimator(STEP, 1).processChannel(0, input, whole, input.length);
  const pieces = new Float32Array(input.length);
  const decimator = new AntiAliasDecimator(STEP, 1);
  const cut = 4321;
  decimator.processChannel(0, input.subarray(0, cut), pieces.subarray(0, cut), cut);
  decimator.processChannel(0, input.subarray(cut), pieces.subarray(cut), input.length - cut);
  let error = 0;
  for (let i = 0; i < input.length; i++) error = Math.max(error, Math.abs(pieces[i] - whole[i]));
  assert.ok(error < 1e-6, `mismo resultado por bloques (error ${error})`);
});

test('la suma corriente no se desvía en archivos muy largos', () => {
  // 120 s (5,76 millones de muestras): si la suma acumulara error, el nivel del tono cambiaría entre el
  // principio y el final del archivo. Se mide la misma ventana al principio y 100 s después.
  const input = tone(1000, 120);
  const output = new Float32Array(input.length);
  new AntiAliasDecimator(STEP, 1).processChannel(0, input, output, input.length);
  const decimated = decimate(input, true);
  const window = Math.floor(OUT_RATE * 5);
  const first = amplitudeIn(decimated, 1000, 0, window);
  const last = amplitudeIn(decimated, 1000, decimated.length - window, decimated.length);
  assert.ok(Math.abs(last - first) < 0.02, `el nivel se mantiene (${first.toFixed(3)} vs ${last.toFixed(3)})`);
});
