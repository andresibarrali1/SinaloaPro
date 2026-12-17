// Presupuesto de memoria del audio decodificado.
//
// El mezclador necesita las muestras completas para poder leer en cualquier instante de la línea de tiempo, así que el
// audio se decodifica entero. Al guardar las muestras como `Int16Array` (2 bytes por muestra) en vez de `Float32Array`
// (4 bytes), cabe el doble de audio en el mismo presupuesto (~93 minutos estéreo a 48 kHz en 1 GiB). Además, cuando un
// archivo largo o un montaje con muchos vídeos supera el límite, el plan prioriza conservar al menos ~11-12 kHz de
// frecuencia de muestreo (pasando a mono antes que bajar a 3-6 kHz) para no destruir las consonantes ni la claridad de
// la voz.
export const PCM_PER_FILE_BUDGET = 192 * 1024 * 1024;
export const PCM_TOTAL_BUDGET = 1024 * 1024 * 1024;
export const PCM_SAMPLE_BYTES = 2;
/** Paso máximo con el que se conserva buena inteligibilidad de voz (>= 11-12 kHz en audio de 44.1-48 kHz). */
export const PCM_VOICE_SAFE_STEP = 4;
/** Máxima reducción de emergencia para archivos de muchas horas. */
export const PCM_MAX_DECIMATION = 16;

/** Bytes que ocuparían `durationSeconds` de audio estéreo (o `channels` canales) decodificado a `sampleRate / step`. */
export function pcmBytes(durationSeconds: number, sampleRate: number, channels: number, step = 1): number {
  const porCanal = Math.ceil((Math.max(0, durationSeconds) * sampleRate) / Math.max(1, step));
  return porCanal * Math.max(1, channels) * PCM_SAMPLE_BYTES;
}

/** Factor de reducción (potencia de 2) necesario para que el archivo quepa en el presupuesto. */
export function audioDecimationStep(
  durationSeconds: number,
  sampleRate: number,
  channels: number,
  budgetBytes = PCM_PER_FILE_BUDGET,
): number {
  let step = 1;
  while (step < PCM_MAX_DECIMATION && pcmBytes(durationSeconds, sampleRate, channels, step) > budgetBytes) step *= 2;
  return step;
}

/** Frecuencia de muestreo resultante tras aplicar el factor. */
export function effectiveSampleRate(sampleRate: number, step: number): number {
  return sampleRate / Math.max(1, step);
}

/** Cómo decodificar un archivo para que quepa en un presupuesto: factor de reducción, canales y bytes resultantes. */
export type PcmPlan = { step: number; channels: number; bytes: number };

/**
 * Plan de decodificación para un presupuesto concreto:
 * 1) Intenta en el número de canales original manteniendo una frecuencia segura para voz (`step <= PCM_VOICE_SAFE_STEP`).
 * 2) Si en estéreo tendría que bajar de 11-12 kHz, prefiere mezclar a mono antes que recortar la banda de voz.
 * 3) Solo si ni en mono cabe con `step <= PCM_VOICE_SAFE_STEP`, sigue reduciendo hasta `PCM_MAX_DECIMATION`.
 */
export function planPcmDecoding(
  durationSeconds: number,
  sampleRate: number,
  sourceChannels: number,
  budgetBytes: number,
): PcmPlan | null {
  const channels = Math.max(1, Math.min(2, Math.floor(sourceChannels) || 1));
  const attempts = channels === 2 ? [2, 1] : [1];
  for (const attempt of attempts) {
    const step = audioDecimationStep(durationSeconds, sampleRate, attempt, budgetBytes);
    const bytes = pcmBytes(durationSeconds, sampleRate, attempt, step);
    if (bytes <= budgetBytes && step <= PCM_VOICE_SAFE_STEP) return { step, channels: attempt, bytes };
  }
  for (const attempt of attempts) {
    const step = audioDecimationStep(durationSeconds, sampleRate, attempt, budgetBytes);
    const bytes = pcmBytes(durationSeconds, sampleRate, attempt, step);
    if (bytes <= budgetBytes) return { step, channels: attempt, bytes };
  }
  return null;
}
