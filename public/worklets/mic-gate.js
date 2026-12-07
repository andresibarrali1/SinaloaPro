// Puerta de ruido del micrófono en tiempo real (AudioWorklet). Baja lo que queda por debajo del umbral —ruido de
// fondo constante y el aire de las respiraciones entre frases— sin cortar las palabras: la ganancia se mueve con un
// expansor suave y nunca baja del todo, para que no se oigan huecos. Lo usa la grabadora de pantalla; el mismo cálculo
// está en `reduceQuietNoise` para las tomas de voz, que se procesan después de grabar.
class MicGateProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'threshold', defaultValue: -48, minValue: -85, maxValue: -10, automationRate: 'k-rate' },
      { name: 'release', defaultValue: 0.15, minValue: 0.02, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.envelope = 0;
    this.gain = 1;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || input.length === 0 || !output || output.length === 0) return true;
    const threshold = Math.max(1e-5, Math.pow(10, (parameters.threshold[0] ?? -48) / 20));
    const releaseSeconds = parameters.release[0] ?? 0.15;
    const attack = Math.exp(-1 / (sampleRate * 0.004));
    const release = Math.exp(-1 / (sampleRate * releaseSeconds));
    for (let channel = 0; channel < output.length; channel++) {
      const from = input[channel] || input[0];
      const to = output[channel];
      for (let i = 0; i < to.length; i++) {
        const level = Math.abs(from[i]);
        const coefficient = level > this.envelope ? attack : release;
        this.envelope = coefficient * this.envelope + (1 - coefficient) * level;
        const target = Math.max(0.08, Math.min(1, Math.pow(this.envelope / threshold, 2)));
        const smooth = target > this.gain ? attack : release;
        this.gain = smooth * this.gain + (1 - smooth) * target;
        to[i] = from[i] * this.gain;
      }
    }
    return true;
  }
}

registerProcessor('mic-gate', MicGateProcessor);
