// Limpieza del micrófono en directo. A diferencia del Estudio de voz, aquí solo
// se dispone del audio pasado y de la ventana actual, sin añadir espera al vídeo.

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
      {name: 'noise', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate'},
      {name: 'breaths', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate'},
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
    this.lastVoice = -Infinity;
    this.airSeconds = 0;
    this.burstSeconds = 0;
    this.reference = 0;
    this.seconds = HOP / sampleRate;
    this.attack = 1 - Math.exp(-this.seconds / .003);
    this.release = 1 - Math.exp(-this.seconds / .035);
    this.decay = Math.exp(-this.seconds / 4);
    this.gate = 1;
  }

  /** Procesa la última ventana de SIZE muestras y deja el siguiente salto en `fifo`. */
  processFrame(thresholdDb, reduceNoise, reduceBreaths) {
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

    // Buscar armónicos incluso cuando el volumen de la voz apenas supera el fondo.
    let sum = 0;
    let peak = 0;
    let logs = 0;
    let used = 0;
    for (let k = 1; k < BINS; k++) {
      const hz = (k * sampleRate) / SIZE;
      if (hz < 85 || hz > Math.min(8000, sampleRate * 0.45)) continue;
      const value = Math.max(1e-20, this.power[k]);
      if (hz <= 3500) peak = Math.max(peak, value);
      sum += value;
      logs += Math.log(value);
      used++;
    }
    const flatness = used && sum ? Math.exp(logs / used) / (sum / used) : 1;

    const structured = rms > 1e-7 && (flatness < .14 || peak > .095 * sum);
    this.reference = Math.max(this.reference * this.decay, structured ? rms : 0);
    this.airSeconds = structured || rms < 1e-7 ? 0 : this.airSeconds + this.seconds;
    const snr = this.noiseRms ? 20 * Math.log10((rms + 1e-12) / this.noiseRms) : 0;
    const threshold = 2 + (thresholdDb + 60) * (12 / 35);
    // Una consonante puede empezar después de varios segundos de ruido continuo.
    this.burstSeconds = !structured && snr > threshold ? this.burstSeconds + this.seconds : 0;
    const transient = this.burstSeconds > 0 && this.burstSeconds < .13;
    if (structured || transient) this.lastVoice = this.frames;
    const protectedVoice = (this.frames - this.lastVoice) * this.seconds <= .18;
    const breath = reduceBreaths && !transient && this.airSeconds >= .13 && rms < this.reference * .65
      && (!this.noiseRms || rms > this.noiseRms * 1.25);

    // Nunca inicializar el perfil con la primera ventana: puede contener una palabra.
    // Esperar a una pausa estable y evitar aprender la respiración como fondo.
    if (this.airSeconds >= .13 && !protectedVoice && (!breath || this.airSeconds > .65)) {
      const learn = this.noiseRms ? (rms < this.noiseRms ? .15 : .025) : 1;
      if (reduceNoise) for (let k = 0; k < BINS; k++) this.noise[k] += learn * (this.power[k] - this.noise[k]);
      this.noiseRms += learn * (rms - this.noiseRms);
    }

    const alpha = protectedVoice ? 1.9 : 3.5;
    const floor = protectedVoice ? .19 : .06;
    for (let k = 0; k < BINS; k++) {
      const value = Math.max(1e-20, this.power[k]);
      let gain = Math.sqrt(Math.max(0, (value - alpha * this.noise[k]) / value));
      gain = clamp(gain, floor, 1);
      this.smooth[k] = gain > this.smooth[k] ? this.smooth[k] + 0.65 * (gain - this.smooth[k]) : this.smooth[k] + 0.18 * (gain - this.smooth[k]);
    }
    for (let k = 0; k < BINS; k++) {
      const hz = (k * sampleRate) / SIZE;
      const highpass = !reduceNoise ? 1 : hz <= 0 ? 0 : 1 / Math.sqrt(1 + (75 / hz) ** 4);
      this.gains[k] = ((this.smooth[Math.max(0, k - 1)] + 2 * this.smooth[k] + this.smooth[Math.min(BINS - 1, k + 1)]) / 4) * highpass;
    }
    const target = breath ? .2 : !reduceNoise || protectedVoice || this.airSeconds < .13 ? 1 : .09;
    this.gate += (target - this.gate) * (target > this.gate ? this.attack : this.release);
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
        this.processFrame(threshold, parameters.noise[0] > .5, parameters.breaths[0] > .5);
      }
      target[i] = this.fifoPos < HOP ? this.fifo[this.fifoPos++] * amount : 0;
    }
    for (let channel = 1; channel < output.length; channel++) output[channel].set(target);
    return true;
  }
}

registerProcessor('mic-denoise', MicDenoiseProcessor);
