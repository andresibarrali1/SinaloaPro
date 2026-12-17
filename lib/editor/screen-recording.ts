// Grabación de pantalla: todo lo que se puede decidir sin tocar el navegador (qué formato pedir, cuánta calidad,
// cómo se llama el archivo, cuánta ganancia aplica cada control y qué decir cuando algo falla) para poder probarlo con
// `node:test`. La captura en sí vive en `components/editor/screen-recorder.tsx`.

/** Audio de la toma: 192 kbps estéreo en AAC/Opus, de sobra para voz y sonido del equipo. */
export const SCREEN_AUDIO_BITS = 192_000;
/** Frames por segundo disponibles para el vídeo. */
export const SCREEN_FPS = [30, 60] as const;
export type ScreenFps = (typeof SCREEN_FPS)[number];
/** Resoluciones disponibles: la nativa del monitor o una ventana (sin reescalar) o un tope para archivos pequeños. */
export const SCREEN_RESOLUTIONS = ['native', '1080p', '720p'] as const;
export type ScreenResolution = (typeof SCREEN_RESOLUTIONS)[number];
export const SCREEN_RESOLUTION_LABEL: Record<ScreenResolution, string> = {
  native: 'Nativa (sin reescalar)',
  '1080p': '1080p como máximo',
  '720p': '720p como máximo',
};

const MP4_WITH_AUDIO = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'];
const MP4_SILENT = ['video/mp4;codecs=avc1', 'video/mp4'];
const WEBM_WITH_AUDIO = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
const WEBM_SILENT = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

/**
 * Formatos a probar, en orden de preferencia. MP4 va primero porque el MP4 de MediaRecorder sí guarda la duración y
 * se ve en cualquier reproductor; el WebM de MediaRecorder no lleva duración y algunos reproductores muestran 0:00.
 * Sin pista de audio no se piden códecs de audio.
 */
export function screenMimeCandidates(withAudio: boolean): string[] {
  return [...(withAudio ? MP4_WITH_AUDIO : MP4_SILENT), ...(withAudio ? WEBM_WITH_AUDIO : WEBM_SILENT)];
}

/** MIME sin parámetros de códecs, que es lo que espera un selector de archivos o un `File`. */
export function screenFileType(mime: string): string {
  return (mime.split(';')[0] || 'video/webm').trim();
}

/** Primer formato que el navegador dice poder grabar, o `null` si no hay ninguno. */
export function pickScreenMime(supported: (type: string) => boolean, withAudio: boolean): string | null {
  for (const type of screenMimeCandidates(withAudio)) if (supported(type)) return type;
  return null;
}

/** Extensión que le corresponde al archivo grabado. */
export function screenExtension(mime: string): 'webm' | 'mp4' {
  return mime.startsWith('video/mp4') ? 'mp4' : 'webm';
}

/** Nombre de archivo limpio: sin extensión vieja, sin caracteres que Windows no acepta y con un nombre por defecto. */
export function screenRecordingName(name: string, extension: string): string {
  const base = (name ?? '')
    .trim()
    .replace(/\.(webm|mp4|mkv|mov|avi)$/i, '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return `${base || 'Grabación de pantalla'}.${extension}`;
}

/** Volumen del control, acotado a 0–200 %. */
export function clampVolume(value: number): number {
  return Number.isFinite(value) ? Math.min(2, Math.max(0, value)) : 1;
}

/** Ganancia que se aplica a una fuente: el silencio manda sobre el volumen del deslizador. */
export function mixGain(volume: number, muted: boolean): number {
  return muted ? 0 : clampVolume(volume);
}

export type ScreenSurface = 'any' | 'monitor' | 'window';
export type ScreenVideoConstraints = {
  frameRate: { ideal: number; max: number };
  width?: { ideal: number; max: number };
  height?: { ideal: number; max: number };
  displaySurface?: Exclude<ScreenSurface, 'any'>;
};

const RESOLUTION_CAP: Record<Exclude<ScreenResolution, 'native'>, { width: number; height: number }> = {
  '1080p': { width: 1920, height: 1080 },
  '720p': { width: 1280, height: 720 },
};

/**
 * Pistas de vídeo que se piden. Sin tope de resolución (nativa) no se mandan `width`/`height`: así el monitor 4K se
 * captura a 4K en lugar de reescalarse a 1080p. `displaySurface` es una sugerencia: el selector del sistema manda.
 */
export function screenVideoConstraints(
  surface: ScreenSurface,
  options: { fps?: ScreenFps; resolution?: ScreenResolution } = {},
): ScreenVideoConstraints {
  const fps = options.fps ?? 60;
  const resolution = options.resolution ?? 'native';
  const constraints: ScreenVideoConstraints = { frameRate: { ideal: fps, max: fps } };
  if (resolution !== 'native') {
    const cap = RESOLUTION_CAP[resolution];
    constraints.width = { ideal: cap.width, max: cap.width };
    constraints.height = { ideal: cap.height, max: cap.height };
  }
  if (surface !== 'any') constraints.displaySurface = surface;
  return constraints;
}

/**
 * Bitrate de vídeo según los píxeles y los frames reales. 0,12 bits por píxel y frame es nitidez de sobra para texto
 * de pantalla (≈12 Mbps en 1080p60, ≈30 Mbps en 4K30) con un mínimo de 12 Mbps y un techo de 60 Mbps.
 */
export function screenVideoBitrate(width: number, height: number, fps: number): number {
  const pixels = (width > 0 ? width : 1920) * (height > 0 ? height : 1080);
  const bits = pixels * (fps > 0 ? fps : 30) * 0.12;
  return Math.round(Math.min(60_000_000, Math.max(12_000_000, bits)));
}

/** Texto corto de la calidad que se está grabando, para enseñarla junto a la vista previa. */
export function screenQualityLabel(width: number, height: number, fps: number, bits: number): string {
  const size = width > 0 && height > 0 ? `${width}×${height}` : 'tamaño de la pantalla';
  return `${size} · ${fps} fps · ${Math.round(bits / 1_000_000)} Mbps`;
}

/** Filtros del micrófono. `noise` es el aislador de voz en vivo (el control «Solo mi voz»); `breaths` añade la
 *  compuerta fina que corta el aire entre frases. `clarity` y `even` moldean y igualan la voz. */
export type MicFilters = { noise: boolean; breaths: boolean; clarity: boolean; even: boolean; threshold: number };
export const DEFAULT_MIC_FILTERS: MicFilters = { noise: true, breaths: true, clarity: true, even: true, threshold: -48 };

/**
 * Ajustes de la compuerta fina del micrófono. Con el aislador encendido la compuerta usa el mismo umbral (el aislador
 * ya deja las pausas en silencio y no hace falta subirlo, que se comería la voz suave); las respiraciones solo la
 * cierran más rápido. Sin aislador, las respiraciones suben el umbral 8 dB para cortar el aire sobre la señal cruda.
 */
export function micGateSettings(filters: Pick<MicFilters, 'noise' | 'breaths' | 'threshold'>): { threshold: number; release: number } | null {
  if (!filters.noise && !filters.breaths) return null;
  if (filters.noise) return { threshold: filters.threshold, release: filters.breaths ? 0.06 : 0.15 };
  return { threshold: -32, release: 0.06 };
}

/** Mensajes de la captura de pantalla. Los del micrófono los pone `microphoneError` de la grabación de voz. */
export function screenCaptureError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'AbortError') return 'Se canceló la selección de pantalla. Elige una ventana o la pantalla completa y vuelve a intentarlo.';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'No hay permiso para compartir la pantalla. Autorízalo en el navegador y vuelve a intentarlo.';
  if (name === 'NotFoundError') return 'No hay ninguna pantalla o ventana disponible para compartir.';
  if (name === 'NotReadableError') return 'No se pudo capturar la pantalla: otro programa puede estar usándola en exclusiva.';
  if (name === 'NotSupportedError') return 'Este navegador no permite grabar la pantalla. Usa Chrome, Edge o la app de escritorio actualizada.';
  if (name === 'InvalidStateError') return 'La compartición de pantalla ya terminó. Vuelve a elegir la fuente.';
  if (error instanceof Error && error.message) return error.message;
  return 'No se pudo grabar la pantalla. Comprueba la fuente seleccionada y vuelve a intentarlo.';
}
