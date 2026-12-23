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
 * Reduce el fondo. El umbral controla la detección por energía sin anular la protección de voz.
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
  const structured = new Uint8Array(frames);
  const dominant = new Uint16Array(frames);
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
    let sum = 0, logs = 0, used = 0, peak = 0;
    for (let k = 1; k < bins; k++) {
      const hz = (k * rate) / frame;
      if (hz < 85 || hz > topHz) continue;
      const value = Math.max(1e-20, power[k]);
      if (hz <= 3500 && value > peak) {
        peak = value;
        dominant[index] = k;
      }
      sum += value;
      logs += Math.log(value);
      used++;
    }
    const flatness = used && sum ? Math.exp(logs / used) / (sum / used) : 1;
    // Un pico armónico puede sobresalir aunque la energía total apenas cambie.
    if (rms[index] > 1e-7 && (flatness < .14 || peak > .095 * sum)) structured[index] = 1;
    if (index % 128 === 0) progress(0.35 * (index / frames));
  }

  const finite = Array.from(rms).filter(value => value > 1e-7).sort((a, b) => a - b);
  if (!finite.length) {
    progress(0.98);
    return { channels: input.map(channel => channel.slice()), gain: 1, noiseRms: 0 };
  }
  // Suelo de ruido: las tramas más calladas que no son silencio digital. Marca qué tramas son ruido y no voz.
  const noiseRms = Math.max(1e-6, finite[Math.floor((finite.length - 1) * 0.1)] * 1.1);
  const noise = new Float64Array(bins);
  const reference = finite[Math.floor((finite.length - 1) * .95)];
  // Un zumbido estable aparece en muchas pausas en la misma frecuencia. No usar
  // esta excepción sin suficiente contraste entre la voz y el fondo.
  if (reference > noiseRms * 3) {
    const counts = new Uint32Array(bins);
    for (let i=0;i<frames;i++) {
      if (structured[i] && rms[i]<=noiseRms*1.15) counts[dominant[i]]++;
    }
    const minimum = Math.max(rate * .45 / hop, finite.length * .09);
    for (let i=0;i<frames;i++) {
      if (rms[i]<=noiseRms*1.15 && counts[dominant[i]]>=minimum) structured[i]=0;
    }
  }

  // Pasada 2: perfil de ruido como media de las tramas que quedan por debajo de la voz. La media (y no un
  // percentil) evita quedarse corto y dejar la mitad del fondo durante las frases.
  let profiles = 0;
  for (let index = 0; index < frames; index++) {
    if (!structured[index] && rms[index] > 1e-7 && rms[index] <= noiseRms * 1.15) {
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

  // Evitar que un pico aislado del fondo abra la compuerta durante toda una pausa.
  const speech = new Uint8Array(frames);
  const breath = new Uint8Array(frames);
  let run = -1;
  for (let index = 0; index < frames; index++) {
    const snrDb = 20 * Math.log10((rms[index] + 1e-12) / noiseRms);
    const voiced = structured[index] && (structured[index-1] || structured[index+1]);
    if (voiced || snrDb > snrGateDb) speech[index] = 1;
    // El aire sostenido y débil entre frases se atenúa. Un sonido breve puede ser una consonante.
    const air = !voiced && rms[index] > noiseRms * 1.12 && rms[index] < reference * .65;
    if (air && run < 0) run = index;
    if (run >= 0 && (!air || index === frames - 1)) {
      const end = air ? index + 1 : index;
      if ((end-run)*hop >= rate*.13) {
        breath.fill(1,run,end);
        speech.fill(0,run,end);
      }
      run = -1;
    }
  }

  // Proteger consonantes y finales de palabra con márgenes independientes de la frecuencia de muestreo.
  const voiced = new Uint8Array(frames);
  let last = -Infinity;
  for (let index = 0; index < frames; index++) {
    if (speech[index]) last = index;
    if (index - last <= Math.ceil(.18 * rate / hop)) voiced[index] = 1;
  }
  let next = Infinity;
  for (let index = frames - 1; index >= 0; index--) {
    if (speech[index]) next = index;
    if (next - index <= Math.ceil(.09 * rate / hop)) voiced[index] = 1;
  }

  // Pasada 3: reducir el ruido sin silenciar por completo los sonidos dudosos.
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
    const alpha = isVoice ? 1.9 : 3.5;
    for (let k = 0; k < bins; k++) {
      const value = Math.max(power[k], 1e-20);
      let gain = Math.sqrt(Math.max(0, (value - alpha * noise[k]) / value));
      gain = clamp(gain, isVoice ? .19 : .06, 1);
      // Abre rápido (no se come el ataque) y cierra despacio (sin "ruido musical").
      smooth[k] = gain > smooth[k] ? smooth[k] + 0.65 * (gain - smooth[k]) : smooth[k] + 0.18 * (gain - smooth[k]);
    }
    for (let k = 0; k < bins; k++) {
      const hz = (k * rate) / frame;
      const highpass = hz <= 0 ? 0 : 1 / Math.sqrt(1 + (90 / hz) ** 4);
      gains[k] = ((smooth[Math.max(0, k - 1)] + 2 * smooth[k] + smooth[Math.min(bins - 1, k + 1)]) / 4) * highpass;
    }
    const target = isVoice ? 1 : breath[index] ? .22 : .09;
    gate += (target - gate) * (1 - Math.exp(-hop / (rate * (target > gate ? .006 : .035))));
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
