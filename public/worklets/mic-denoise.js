// Aislador de voz en tiempo real para el micrófono (AudioWorklet). Resta el ruido estacionario con un perfil
// adaptativo por frecuencia, protege las frases y cierra una compuerta profunda en las pausas. Se usa en la grabadora
// de pantalla, donde el audio se graba en directo y no se puede procesar después. El mismo cálculo, en versión de dos
// pasadas y más precisa, vive en `voice-isolation.ts` para las tomas del Estudio de voz.

const SIZE = 1024;
const HOP = 256;
const BINS = SIZE / 2 + 1;
const OLA_GAIN = 1 / 1.5; // suma de Hann² con 75 % de solape

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const WINDOW = (() => {
  const values = new Float64Array(SIZE);
  for (let i = 0; i < SIZE; i++) values[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE);
  return values;
})();

/** FFT iterativa en el sitio (radix 2), igual que la del procesado offline. */
function fft(re, im, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let swap = re[i];
      re[i] = re[j];
      re[j] = swap;
      swap = im[i];
      im[i] = im[j];
      im[j] = swap;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(angle);
    const wi = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let ur = 1;
      let ui = 0;
      for (let j = 0; j < len / 2; j++) {
        const a = i + j;
        const b = a + len / 2;
        const tr = re[b] * ur - im[b] * ui;
        const ti = re[b] * ui + im[b] * ur;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const next = ur * wr - ui * wi;
        ui = ur * wi + ui * wr;
        ur = next;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

class MicDenoiseProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {name: 'threshold', defaultValue: -48, minValue: -85, maxValue: -10, automationRate: 'k-rate'},
      {name: 'amount', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate'},
    ];
  }

  constructor() {
    super();
    this.ring = new Float32Array(SIZE);
    this.write = 0;
    this.sinceHop = 0;
    this.frame = new Float64Array(SIZE);
    this.re = new Float64Array(SIZE);
    this.im = new Float64Array(SIZE);
    this.power = new Float64Array(BINS);
    this.noise = new Float64Array(BINS);
    this.smooth = new Float64Array(BINS).fill(1);
    this.gains = new Float64Array(BINS);
    this.ola = new Float64Array(SIZE);
    this.fifo = new Float32Array(HOP);
    this.fifoPos = HOP;
    this.frames = 0;
    this.noiseRms = 0;
    this.lastVoice = -999;
    this.gate = 1;
  }

  /** Procesa la última ventana de SIZE muestras y deja el siguiente salto en `fifo`. */
  processFrame(thresholdDb) {
    for (let i = 0; i < SIZE; i++) this.frame[i] = this.ring[(this.write + i) % SIZE];
    let energy = 0;
    this.re.fill(0);
    this.im.fill(0);
    for (let i = 0; i < SIZE; i++) {
      const sample = this.frame[i] * WINDOW[i];
      this.re[i] = sample;
      energy += this.frame[i] * this.frame[i];
    }
    fft(this.re, this.im);
    this.power.fill(0);
    for (let k = 0; k < BINS; k++) this.power[k] = this.re[k] ** 2 + this.im[k] ** 2;
    const rms = Math.sqrt(energy / SIZE);

    // Planitud espectral aproximada entre 150 Hz y 8 kHz: la voz tiene estructura, el aire no.
    let sum = 0;
    let logs = 0;
    let used = 0;
    for (let k = 1; k < BINS; k++) {
      const hz = (k * sampleRate) / SIZE;
      if (hz < 150 || hz > Math.min(8000, sampleRate * 0.45)) continue;
      const value = Math.max(1e-20, this.power[k]);
      sum += value;
      logs += Math.log(value);
      used++;
    }
    const flatness = used && sum ? Math.exp(logs / used) / (sum / used) : 1;

    if (this.frames === 0 || (this.noiseRms < 1e-6 && rms > 1e-6)) {
      this.noiseRms = rms > 1e-6 ? rms : 1e-5;
      for (let k = 0; k < BINS; k++) this.noise[k] = Math.max(1e-20, this.power[k]);
    }
    const snrDb = 20 * Math.log10((rms + 1e-12) / Math.max(1e-6, this.noiseRms));
    const snrGateDb = 2 + (thresholdDb + 60) * (12 / 35);
    let voice = clamp((snrDb - (snrGateDb - 3)) / 6, 0, 1);
    const tonal = clamp((0.35 - flatness) / 0.2, 0, 1);
    voice = Math.max(voice, 0.45 * tonal * clamp((snrDb + 4) / 10, 0, 1));
    if (voice >= 0.4) this.lastVoice = this.frames;
    const isVoice = this.frames - this.lastVoice <= 30;

    // Perfil de ruido: baja rápido si la energía cae, sube muy despacio para no comerse una frase.
    const learn = voice < 0.4 ? 0.06 : 0.0005;
    for (let k = 0; k < BINS; k++) {
      const value = Math.max(1e-20, this.power[k]);
      const rate = value < this.noise[k] ? 0.3 : learn;
      this.noise[k] += rate * (value - this.noise[k]);
    }
    this.noiseRms += (voice < 0.4 ? 0.06 : 0.0005) * (rms - this.noiseRms);

    const alpha = isVoice ? 2.2 : 4.5;
    const floor = isVoice ? 0.03 : 0.0008;
    for (let k = 0; k < BINS; k++) {
      const value = Math.max(1e-20, this.power[k]);
      let gain = Math.sqrt(Math.max(0, (value - alpha * this.noise[k]) / value));
      gain = clamp(gain, floor, 1);
      this.smooth[k] = gain > this.smooth[k] ? this.smooth[k] + 0.65 * (gain - this.smooth[k]) : this.smooth[k] + 0.18 * (gain - this.smooth[k]);
    }
    for (let k = 0; k < BINS; k++) {
      const hz = (k * sampleRate) / SIZE;
      const highpass = hz <= 0 ? 0 : 1 / Math.sqrt(1 + (90 / hz) ** 4);
      this.gains[k] = ((this.smooth[Math.max(0, k - 1)] + 2 * this.smooth[k] + this.smooth[Math.min(BINS - 1, k + 1)]) / 4) * highpass;
    }
    this.gate += ((isVoice ? 1 : 0.0006) - this.gate) * (isVoice ? 0.55 : 0.08);
    for (let k = 0; k < SIZE; k++) {
      const gain = this.gains[Math.min(k, SIZE - k)] * this.gate;
      this.re[k] *= gain;
      this.im[k] *= gain;
    }
    fft(this.re, this.im, true);
    for (let i = 0; i < SIZE; i++) this.ola[i] += this.re[i] * WINDOW[i];
    for (let i = 0; i < HOP; i++) this.fifo[i] = this.ola[i] * OLA_GAIN;
    this.fifoPos = 0;
    this.ola.copyWithin(0, HOP);
    this.ola.fill(0, SIZE - HOP);
    this.frames++;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const source = input && input.length ? input[0] : null;
    const threshold = parameters.threshold[0] ?? -48;
    const amount = parameters.amount[0] ?? 1;
    const target = output[0];
    for (let i = 0; i < target.length; i++) {
      const sample = source ? source[i] ?? 0 : 0;
      this.ring[this.write] = sample;
      this.write = (this.write + 1) % SIZE;
      this.sinceHop++;
      if (this.sinceHop >= HOP) {
        this.sinceHop = 0;
        this.processFrame(threshold);
      }
      target[i] = this.fifoPos < HOP ? this.fifo[this.fifoPos++] * amount : 0;
    }
    for (let channel = 1; channel < output.length; channel++) output[channel].set(target);
    return true;
  }
}

registerProcessor('mic-denoise', MicDenoiseProcessor);
