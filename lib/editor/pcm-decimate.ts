// Filtro antialias para bajar la frecuencia de muestreo de un archivo largo.
//
// El mezclador lee muestras predecodificadas de cualquier instante de la línea de tiempo. Cuando un archivo muy
// largo o un proyecto extenso reduce la frecuencia de muestreo (`step > 1`), todo lo que quede por encima de la
// nueva frecuencia de Nyquist (`f_out / 2`) se pliega hacia abajo si no se atenúa antes: eso producía el efecto
// metálico de «voz de demonio» cuando las frecuencias vocales (1.5–4 kHz) se plegaban invertidas sobre la voz.
//
// Una cascada de medias móviles (CIC) tiene su primer cero en `f_out`, no en `f_out / 2`, por lo que dejaba
// pasar la octava `[0.5 * f_out, f_out]` con solo ~15-20 dB de atenuación y además caía en los agudos útiles.
// Aquí usamos una cascada Butterworth paso bajo de 6.º orden (`DECIMATE_PASSES` bicuadrados en forma directa II
// transpuesta, en doble precisión) con corte en `0.34 * f_out`: banda de paso plana y rechazo fuerte antes de
// Nyquist, con estado continuo entre bloques y sin deriva en archivos de varias horas.
export const DECIMATE_PASSES = 3;
const CUTOFF_FRACTION = 0.34;

type BiquadSection = {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
  z1: number;
  z2: number;
};

function createButterworthSections(step: number, passes: number): BiquadSection[] {
  const order = passes * 2;
  const fc = Math.min(0.45, CUTOFF_FRACTION / step);
  const w0 = 2 * Math.PI * fc;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const sections: BiquadSection[] = [];
  for (let k = 0; k < passes; k++) {
    const angle = ((2 * k + 1) * Math.PI) / (2 * order);
    const q = 1 / (2 * Math.cos(angle));
    const alpha = sin / (2 * q);
    const a0 = 1 + alpha;
    sections.push({
      b0: ((1 - cos) / 2) / a0,
      b1: (1 - cos) / a0,
      b2: ((1 - cos) / 2) / a0,
      a1: (-2 * cos) / a0,
      a2: (1 - alpha) / a0,
      z1: 0,
      z2: 0,
    });
  }
  return sections;
}

export class AntiAliasDecimator {
  readonly step: number;
  private sections: BiquadSection[][];

  constructor(step: number, channels: number) {
    this.step = Math.max(1, Math.floor(step) || 1);
    const count = Math.max(1, Math.floor(channels) || 1);
    this.sections = Array.from({ length: count }, () =>
      this.step > 1 ? createButterworthSections(this.step, DECIMATE_PASSES) : [],
    );
  }

  /** Igual que `process`, pero para un solo canal. */
  processChannel(channel: number, input: Float32Array, output: Float32Array, frames: number): void {
    const sections = this.sections[channel] ?? [];
    if (!sections.length) {
      output.set(input.subarray(0, frames));
      return;
    }
    for (let i = 0; i < frames; i++) {
      let sample = input[i];
      for (let s = 0; s < sections.length; s++) {
        const sec = sections[s];
        const y = sec.b0 * sample + sec.z1;
        sec.z1 = sec.b1 * sample - sec.a1 * y + sec.z2;
        sec.z2 = sec.b2 * sample - sec.a2 * y;
        sample = y;
      }
      output[i] = sample;
    }
  }

  /** Procesa todos los canales en el sitio de `output` (uno por canal). */
  process(channels: number, input: Float32Array[], output: Float32Array[], frames: number): void {
    for (let channel = 0; channel < channels; channel++) this.processChannel(channel, input[channel], output[channel], frames);
  }
}
