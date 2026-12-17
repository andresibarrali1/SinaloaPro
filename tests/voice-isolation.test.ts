import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isolateVoice} from '../lib/editor/voice-isolation';

const rms = (data: Float32Array, from: number, to: number) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += data[i] * data[i];
  return Math.sqrt(sum / Math.max(1, to - from));
};
const db = (ratio: number) => 20 * Math.log10(Math.max(1e-12, ratio));

/** Voz sintética: armónicos con vibrato y sílabas, sobre un fondo de ruido estacionario. */
function scene(rate = 48000, seconds = 4) {
  let seed = 7;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 2 ** 32) * 2 - 1;
  };
  const speaking = (t: number) => (t > 1 && t < 1.85) || (t > 2.55 && t < 3.45);
  const input = Float32Array.from({length: rate * seconds}, (_, i) => {
    const t = i / rate;
    const background = random() * 0.02;
    if (!speaking(t)) return background;
    const f0 = 185 + 9 * Math.sin(2 * Math.PI * 2.7 * t);
    const syllable = 0.55 + 0.45 * Math.abs(Math.sin(2 * Math.PI * 3.4 * t));
    return (
      background +
      0.2 * syllable * (Math.sin(2 * Math.PI * f0 * t) + 0.5 * Math.sin(4 * Math.PI * f0 * t) + 0.22 * Math.sin(6 * Math.PI * f0 * t))
    );
  });
  return {input, speaking};
}

test('el aislador hunde el ruido de fondo y conserva la voz', () => {
  const {input} = scene();
  const rate = 48000;
  const original = input.slice();
  let last = 0;
  const output = isolateVoice([input], rate, -48, p => {
    assert.ok(p >= last, 'el progreso nunca retrocede');
    last = p;
  }).channels[0];
  assert.equal(output.length, input.length);
  assert.deepEqual(input, original, 'no modifica la entrada');

  const backgroundIn = rms(input, rate * 0.2, rate * 0.9);
  const backgroundOut = rms(output, rate * 0.2, rate * 0.9);
  assert.ok(db(backgroundOut / backgroundIn) < -20, `el fondo baja al menos 20 dB (${db(backgroundOut / backgroundIn).toFixed(1)} dB)`);
  // Las pausas quedan prácticamente en silencio, no solo atenuadas.
  assert.ok(rms(output, rate * 2.15, rate * 2.45) < 0.001, 'la pausa entre frases queda en silencio');

  const voiceIn = rms(input, rate * 1.05, rate * 1.8);
  const voiceOut = rms(output, rate * 1.05, rate * 1.8);
  assert.ok(voiceOut > voiceIn * 0.6, `la voz se conserva (${db(voiceOut / voiceIn).toFixed(1)} dB)`);
  assert.ok(Number.isFinite(voiceOut));
  let peak = 0;
  for (const value of output) {
    assert.ok(Number.isFinite(value));
    peak = Math.max(peak, Math.abs(value));
  }
  assert.ok(peak <= 1, 'nunca satura');
});

test('estéreo, silencio y tomas diminutas siguen siendo válidos', () => {
  const {input} = scene(44100, 2);
  const left = input.slice();
  const right = Float32Array.from(input, value => value * 0.6);
  const output = isolateVoice([left, right], 44100, -40).channels;
  assert.equal(output[0].length, left.length);
  for (let i = 0; i < left.length; i += 257) assert.ok(Math.abs(output[1][i] - 0.6 * output[0][i]) < 1e-5, 'mantiene la imagen estéreo');

  for (const rate of [8000, 22050, 48000]) {
    for (const length of [1, 127, 1024, 4097]) {
      const result = isolateVoice([new Float32Array(length)], rate).channels[0];
      assert.equal(result.length, length);
      assert.ok(result.every(value => value === 0), 'el silencio digital sigue siendo silencio');
    }
  }
});

test('menos sensibilidad deja pasar más fondo; más sensibilidad lo elimina antes', () => {
  const {input} = scene();
  const rate = 48000;
  const soft = isolateVoice([input.slice()], rate, -60).channels[0];
  const strong = isolateVoice([input.slice()], rate, -30).channels[0];
  const background = (data: Float32Array) => rms(data, rate * 0.2, rate * 0.9);
  assert.ok(background(strong) <= background(soft) * 1.05, 'subir el umbral no deja pasar más ruido');
});

test('un silencio digital largo no diluye el perfil de ruido', () => {
  const rate = 48000;
  let seed = 11;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 2 ** 32) * 2 - 1;
  };
  // 1,2 s de silencio digital y después ruido con dos frases. El perfil debe salir del ruido, no del silencio.
  const input = Float32Array.from({length: rate * 3.6}, (_, i) => {
    const t = i / rate;
    if (t < 1.2) return 0;
    const background = random() * 0.02;
    const speaking = (t > 1.5 && t < 2.2) || (t > 2.5 && t < 3.2);
    if (!speaking) return background;
    const f0 = 190;
    return background + 0.18 * (Math.sin(2 * Math.PI * f0 * t) + 0.5 * Math.sin(4 * Math.PI * f0 * t) + 0.25 * Math.sin(6 * Math.PI * f0 * t));
  });
  const output = isolateVoice([input], rate, -48).channels[0];
  // Por encima de 4 kHz la voz sintética no tiene armónicos: solo queda ruido. Si el perfil se hubiera diluido con
  // el silencio, ese ruido seguiría casi intacto durante la frase.
  const high = (data: Float32Array, from: number, to: number) => {
    let sum = 0;
    for (let i = from + 1; i < to; i++) {
      const difference = data[i] - data[i - 1];
      sum += difference * difference;
    }
    return Math.sqrt(sum / (to - from));
  };
  const from = Math.floor(1.8 * rate), to = Math.floor(2.1 * rate);
  assert.ok(high(output, from, to) < high(input, from, to) * 0.5, 'el ruido de la frase baja aunque haya silencio antes');
  assert.ok(rms(output, Math.floor(1.85 * rate), Math.floor(2.1 * rate)) > rms(input, Math.floor(1.85 * rate), Math.floor(2.1 * rate)) * 0.6, 'la voz se conserva');
});
