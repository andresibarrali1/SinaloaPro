// Preferencias de la grabadora de pantalla: lo que se elige una vez y debe seguir ahí la próxima vez (calidad,
// micrófono, volúmenes, silencios y filtros). El nombre de la toma y la fuente compartida no se guardan: el nombre es
// de cada grabación y el navegador siempre pide elegir qué pantalla o ventana compartir por seguridad.
import {
  DEFAULT_MIC_FILTERS,
  SCREEN_FPS,
  SCREEN_RESOLUTIONS,
  clampVolume,
  type MicFilters,
  type ScreenFps,
  type ScreenResolution,
  type ScreenSurface,
} from './screen-recording';

export type ScreenRecorderSettings = {
  followCursor: boolean;
  cursorZoom: number;
  surface: ScreenSurface;
  resolution: ScreenResolution;
  fps: ScreenFps;
  device: string;
  micVolume: number;
  desktopVolume: number;
  micMuted: boolean;
  desktopMuted: boolean;
  filters: MicFilters;
};

/** Ajustes de fábrica: pantalla o ventana, resolución nativa, 60 fps, micrófono del sistema y filtros activos. */
export function defaultScreenSettings(): ScreenRecorderSettings {
  return {
    followCursor: false,
    cursorZoom: 2,
    surface: 'any',
    resolution: 'native',
    fps: 60,
    device: '',
    micVolume: 1,
    desktopVolume: 1,
    micMuted: false,
    desktopMuted: false,
    filters: { ...DEFAULT_MIC_FILTERS },
  };
}

const KEY = 'corte15-grabacion-pantalla-v1';
const SURFACES: ScreenSurface[] = ['any', 'monitor', 'window'];

/** Deja cualquier valor leído en un ajuste válido: versiones viejas, datos corruptos o valores fuera de rango. */
export function normalizeScreenSettings(value: unknown): ScreenRecorderSettings {
  const defaults = defaultScreenSettings();
  if (!value || typeof value !== 'object') return defaults;
  const raw = value as Partial<Record<keyof ScreenRecorderSettings, unknown>>;
  const filters = raw.filters && typeof raw.filters === 'object' ? (raw.filters as Partial<Record<keyof MicFilters, unknown>>) : {};
  const threshold = Number(filters.threshold);
  const fps = Number(raw.fps);
  return {
    followCursor: raw.followCursor === true,
    cursorZoom: Number.isFinite(Number(raw.cursorZoom)) ? Math.min(4,Math.max(1,Number(raw.cursorZoom))) : defaults.cursorZoom,
    surface: SURFACES.includes(raw.surface as ScreenSurface) ? (raw.surface as ScreenSurface) : defaults.surface,
    resolution: SCREEN_RESOLUTIONS.includes(raw.resolution as ScreenResolution) ? (raw.resolution as ScreenResolution) : defaults.resolution,
    fps: (SCREEN_FPS as readonly number[]).includes(fps) ? (fps as ScreenFps) : defaults.fps,
    device: typeof raw.device === 'string' ? raw.device : defaults.device,
    micVolume: raw.micVolume === undefined ? defaults.micVolume : clampVolume(Number(raw.micVolume)),
    desktopVolume: raw.desktopVolume === undefined ? defaults.desktopVolume : clampVolume(Number(raw.desktopVolume)),
    micMuted: typeof raw.micMuted === 'boolean' ? raw.micMuted : defaults.micMuted,
    desktopMuted: typeof raw.desktopMuted === 'boolean' ? raw.desktopMuted : defaults.desktopMuted,
    filters: {
      noise: typeof filters.noise === 'boolean' ? filters.noise : defaults.filters.noise,
      breaths: typeof filters.breaths === 'boolean' ? filters.breaths : defaults.filters.breaths,
      clarity: typeof filters.clarity === 'boolean' ? filters.clarity : defaults.filters.clarity,
      even: typeof filters.even === 'boolean' ? filters.even : defaults.filters.even,
      threshold: Number.isFinite(threshold) ? Math.min(-25, Math.max(-60, threshold)) : defaults.filters.threshold,
    },
  };
}

/** Lee los ajustes guardados; si no hay nada o están rotos, vuelve a los de fábrica. */
export function loadScreenSettings(): ScreenRecorderSettings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? normalizeScreenSettings(JSON.parse(raw)) : defaultScreenSettings();
  } catch {
    return defaultScreenSettings();
  }
}

/** Guarda los ajustes en cuanto cambian, para no depender de cerrar la ventana. */
export function saveScreenSettings(settings: ScreenRecorderSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* el navegador puede bloquear el almacenamiento: la grabadora seguirá funcionando con lo elegido en esta sesión */
  }
}
