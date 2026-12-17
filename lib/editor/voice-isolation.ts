import {fft} from './voice-preset';

// Aislador de voz: deja la voz y silencia el fondo. No es un separador de fuentes: separa lo que se mueve como voz
// (energía por encima del ruido, con estructura espectral) de lo que es estacionario (ventilador, aire, motores,
// teclado, murmullo). Tres pasadas: la primera mide energía y planitud por trama, la segunda aprende el espectro medio
// del ruido y la tercera resta ese ruido, protege las frases y cierra una compuerta profunda en las pausas.
/** 1024 muestras por trama y 256 de salto: 46,9 Hz por bin a 48 kHz y 5,3 ms por trama. */
export const ISOLATION_FRAME = 1024;
export const ISOLATION_HOP = 256;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Ventana de Hann periódica, la misma en análisis y síntesis. */
function hann(size: number): Float64Array {
  const window = new Float64Array(size);
  for (let i = 0; i < size; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
  return window;
}

export type IsolationResult = { channels: Float32Array[]; gain: number; noiseRms: number };

/**
 * Aísla la voz y deja las pausas en silencio real. `thresholdDb` (entre −60 y −25) ajusta la sensibilidad de la
 * compuerta: más alto, deja pasar solo lo que suena claramente por encima del fondo.
 */
export function isolateVoice(
  input: Float32Array[],
  rate: number,
  thresholdDb = -48,
  progress: (p: number) => void = () => {},
): IsolationResult {
  if (!input.length || input.length > 2 || !input[0].length || !Number.isFinite(rate) || rate < 8000) {
    throw new Error('El aislador de voz requiere audio mono o estéreo válido.');
  }
  const channels = input.length;
  const length = input[0].length;
  if (input.some(channel => channel.length !== length || channel.some(value => !Number.isFinite(value)))) {
    throw new Error('El audio tiene muestras no válidas y no se puede aislar.');
  }
  const frame = ISOLATION_FRAME, hop = ISOLATION_HOP, bins = frame / 2 + 1;
  const frames = Math.ceil((length + frame / 2) / hop);
  const window = hann(frame);
  const re = input.map(() => new Float64Array(frame));
  const im = input.map(() => new Float64Array(frame));
  const power = new Float64Array(bins);
  const rms = new Float64Array(frames);
  const flatness = new Float64Array(frames);
  const topHz = Math.min(8000, rate * 0.45);

  /** Analiza una trama centrada en `index · hop`; deja la potencia media en `power` y devuelve su RMS temporal. */
  function analyse(index: number): number {
    const start = index * hop - frame / 2;
    power.fill(0);
    let energy = 0;
    for (let channel = 0; channel < channels; channel++) {
      const real = re[channel], imaginary = im[channel];
      imaginary.fill(0);
      for (let i = 0; i < frame; i++) {
        const sample = input[channel][start + i] ?? 0;
        energy += sample * sample;
        real[i] = sample * window[i];
      }
      fft(real, imaginary);
      for (let k = 0; k < bins; k++) power[k] += (real[k] ** 2 + imaginary[k] ** 2) / channels;
    }
    return Math.sqrt(energy / (frame * channels));
  }

  // Pasada 1: energía y planitud por trama. Sirve para separar las tramas de ruido de las de voz.
  for (let index = 0; index < frames; index++) {
    rms[index] = analyse(index);
    let sum = 0, logs = 0, used = 0;
    for (let k = 1; k < bins; k++) {
      const hz = (k * rate) / frame;
      if (hz < 150 || hz > topHz) continue;
      const value = Math.max(1e-20, power[k]);
      sum += value;
      logs += Math.log(value);
      used++;
    }
    flatness[index] = used && sum ? Math.exp(logs / used) / (sum / used) : 1;
    if (index % 128 === 0) progress(0.35 * (index / frames));
  }

  const finite = Array.from(rms).filter(value => value > 1e-7).sort((a, b) => a - b);
  if (!finite.length) {
    progress(0.98);
    return { channels: input.map(channel => channel.slice()), gain: 1, noiseRms: 0 };
  }
  // Suelo de ruido: las tramas más calladas que no son silencio digital. Marca qué tramas son ruido y no voz.
  const noiseRms = Math.max(1e-6, finite[Math.floor((finite.length - 1) * 0.2)] * 1.15);
  const noise = new Float64Array(bins);

  // Pasada 2: perfil de ruido como media de las tramas que quedan por debajo de la voz. La media (y no un
  // percentil) evita quedarse corto y dejar la mitad del fondo durante las frases.
  let profiles = 0;
  for (let index = 0; index < frames; index++) {
    if (rms[index] > 1e-7 && rms[index] <= noiseRms * 1.8) {
      analyse(index);
      for (let k = 0; k < bins; k++) noise[k] += power[k];
      profiles++;
    }
    if (index % 128 === 0) progress(0.35 + 0.2 * (index / frames));
  }
  if (profiles) {
    for (let k = 0; k < bins; k++) noise[k] /= profiles;
    // Un perfil con agujeros produce "ruido musical": se suaviza en frecuencia sin perder los bordes.
    for (let pass = 0; pass < 2; pass++) {
      const previous = noise.slice();
      for (let k = 1; k < bins - 1; k++) noise[k] = previous[k - 1] * 0.25 + previous[k] * 0.5 + previous[k + 1] * 0.25;
    }
  }
  // Suelo de ruido medido en el tiempo: sirve para no tratar una toma sin pausas como si todo fuera voz.
  const snrGateDb = 2 + (thresholdDb + 60) * (12 / 35);

  // Presencia de voz por trama: energía sobre el ruido y, como refuerzo, estructura tonal (la voz y los tonos
  // sostenidos tienen planitud baja; el aire y el ruido de banda ancha, alta).
  const presence = new Float32Array(frames);
  const speech = new Uint8Array(frames);
  for (let index = 0; index < frames; index++) {
    const snrDb = 20 * Math.log10((rms[index] + 1e-12) / noiseRms);
    const byEnergy = clamp((snrDb - (snrGateDb - 3)) / 6, 0, 1);
    const tonal = clamp((0.35 - flatness[index]) / 0.2, 0, 1);
    const byTone = 0.45 * tonal * clamp((snrDb + 4) / 10, 0, 1);
    presence[index] = Math.max(byEnergy, byTone);
    if (presence[index] >= 0.4 || snrDb > 12) speech[index] = 1;
  }

  // Histéresis: se abre un poco antes de la primera sílaba y se cierra ~160 ms después de la última, para no
  // cortar consonantes finales ni el inicio de una palabra.
  const voiced = new Uint8Array(frames);
  let last = -999;
  for (let index = 0; index < frames; index++) {
    if (speech[index]) last = index;
    if (index - last <= 30) voiced[index] = 1;
  }
  let next = 9999;
  for (let index = frames - 1; index >= 0; index--) {
    if (speech[index]) next = index;
    if (next - index <= 8) voiced[index] = 1;
  }

  // Pasada 2: resta espectral con sobre-sustracción, suavizado temporal/frecuencial y compuerta profunda.
  const output = input.map(() => new Float32Array(length));
  const weight = new Float32Array(length);
  const smooth = new Float64Array(bins).fill(1);
  const gains = new Float64Array(bins);
  let gate = 1;
  let peak = 0;
  for (let index = 0; index < frames; index++) {
    analyse(index);
    const start = index * hop - frame / 2;
    const isVoice = voiced[index] === 1;
    const alpha = isVoice ? 2.2 : 4.5;
    for (let k = 0; k < bins; k++) {
      const value = Math.max(power[k], 1e-20);
      let gain = Math.sqrt(Math.max(0, (value - alpha * noise[k]) / value));
      gain = clamp(gain, isVoice ? 0.03 : 0.0008, 1);
      // Abre rápido (no se come el ataque) y cierra despacio (sin "ruido musical").
      smooth[k] = gain > smooth[k] ? smooth[k] + 0.65 * (gain - smooth[k]) : smooth[k] + 0.18 * (gain - smooth[k]);
    }
    for (let k = 0; k < bins; k++) {
      const hz = (k * rate) / frame;
      const highpass = hz <= 0 ? 0 : 1 / Math.sqrt(1 + (90 / hz) ** 4);
      gains[k] = ((smooth[Math.max(0, k - 1)] + 2 * smooth[k] + smooth[Math.min(bins - 1, k + 1)]) / 4) * highpass;
    }
    gate += ((isVoice ? 1 : 0.0006) - gate) * (isVoice ? 0.55 : 0.08);
    for (let channel = 0; channel < channels; channel++) {
      for (let k = 0; k < frame; k++) {
        const gain = gains[Math.min(k, frame - k)] * gate;
        re[channel][k] *= gain;
        im[channel][k] *= gain;
      }
      fft(re[channel], im[channel], true);
      for (let i = 0; i < frame; i++) {
        const at = start + i;
        if (at < 0 || at >= length) continue;
        output[channel][at] += re[channel][i] * window[i];
        if (channel === 0) weight[at] += window[i] ** 2;
      }
    }
    if (index % 128 === 0) progress(0.55 + 0.43 * (index / frames));
  }

  for (let channel = 0; channel < channels; channel++) {
    const samples = output[channel];
    for (let i = 0; i < length; i++) {
      const value = samples[i] / Math.max(1e-8, weight[i]);
      samples[i] = value;
      peak = Math.max(peak, Math.abs(value));
    }
  }
  const gain = peak > 0.99 ? 0.99 / peak : 1;
  if (gain !== 1) for (const samples of output) for (let i = 0; i < length; i++) samples[i] *= gain;
  progress(0.99);
  return { channels: output, gain, noiseRms };
}
