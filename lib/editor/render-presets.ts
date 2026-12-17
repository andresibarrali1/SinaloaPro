import type { ExportFormat, ExportQuality, ExportSettings } from './export';

export type RenderPreset = { id:string; label:string; category:'Video'|'4K'|'Redes'|'Audio'; settings:Partial<ExportSettings> };
function video(id:string,label:string,width:number,height:number,fps:number,quality:ExportQuality='high'):RenderPreset {
 const format=id.startsWith('webm')?'webm':'mp4';
 return {id,label,category:width>=3840?'4K':height>=width?'Redes':'Video',
  settings:{width,height,fps:{num:fps,den:1},format,quality,bitrateMbps:null,includeVideo:true,includeAudio:true}};
}
function audio(id:string,label:string,format:ExportFormat,quality:ExportQuality):RenderPreset {
 return {id,label,category:'Audio',settings:{format,quality,includeVideo:false,includeAudio:true,bitrateMbps:null}};
}
export const RENDER_PRESETS: RenderPreset[] = [
 video('mp4-1080','Full HD',1920,1080,30),
 video('mp4-1080-60','Juegos y deportes',1920,1080,60),
 video('mp4-1080-24','Cine Full HD',1920,1080,24),
 video('mp4-1080-25','Televisión HD',1920,1080,25),
 video('mp4-1080-50','Acción HD',1920,1080,50),
 video('mp4-1440','QHD 1440p',2560,1440,30),
 video('mp4-1440-60','QHD fluido',2560,1440,60),
 video('mp4-720','HD ligero',1280,720,30,'medium'),
 video('mp4-480','Revisión rápida',854,480,30,'draft'),
 video('webm-720','Web ligera',1280,720,30,'medium'),
 video('webm-1080','Web Full HD',1920,1080,30),
 video('webm-1080-60','Web fluida',1920,1080,60),
 video('webm-1440','Web QHD',2560,1440,30),
 video('mp4-2160','4K UHD',3840,2160,30),
 video('mp4-2160-60','4K UHD fluido',3840,2160,60),
 video('mp4-2160-24','4K Cine',3840,2160,24,'master'),
 video('mp4-2160-25','4K Televisión',3840,2160,25),
 video('mp4-2160-50','4K Deportes',3840,2160,50),
 video('mp4-2160-master','4K Máxima calidad',3840,2160,30,'master'),
 video('webm-2160','4K Web',3840,2160,30),
 video('webm-2160-60','4K Web fluida',3840,2160,60),
 video('mp4-vertical','Reels, Shorts y TikTok',1080,1920,30),
 video('mp4-vertical-60','Vertical fluido',1080,1920,60),
 video('mp4-story','Historia ligera',720,1280,30,'medium'),
 video('mp4-square','Cuadrado 1:1',1080,1080,30),
 video('mp4-portrait','Retrato 4:5',1080,1350,30),
 video('webm-vertical','Vertical web',1080,1920,30),
 audio('mp3-draft','Notas de voz','mp3','draft'),
 audio('mp3-medium','Podcast ligero','mp3','medium'),
 audio('mp3-high','Podcast y entrevistas','mp3','high'),
 audio('mp3-master','Música de alta calidad','mp3','master'),
 audio('wav','Estudio sin pérdida','wav','master'),
 audio('aac-high','AAC para video','mp4','high'),
 audio('aac-master','AAC musical','mp4','master'),
 audio('opus-draft','Opus para voz','webm','draft'),
 audio('opus-high','Opus para web','webm','high'),
];

// ---------------------------------------------------------------------------------------------------
// Plantillas propias: los ajustes que el usuario guarda con un nombre desde la ventana de renderizado.
// Viven en el almacén local del navegador (nunca en un servidor) y se validan al leerlas, porque el
// contenido del almacén lo puede haber escrito una versión anterior o cualquier otra pestaña.
// ---------------------------------------------------------------------------------------------------

export const SAVED_PRESETS_KEY = 'sinaloa.render.presets.v1';
export const MAX_SAVED_PRESETS = 8;
const FORMATS: ExportFormat[] = ['mp4', 'webm', 'wav', 'mp3'];
const QUALITIES: ExportQuality[] = ['draft', 'medium', 'high', 'master'];

export type SavedRenderPreset = { id: string; name: string; settings: Partial<ExportSettings>; savedAt: number };
export type PresetStorage = { getItem(key: string): string | null; setItem(key: string, value: string): void };

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Solo se aceptan los campos que describen una salida; el ámbito depende del proyecto y no se guarda. */
export function sanitizePresetSettings(value: unknown): Partial<ExportSettings> | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const patch: Partial<ExportSettings> = {};
  if (isFiniteNumber(raw.width) && raw.width >= 16 && raw.width <= 3840) patch.width = Math.round(raw.width / 2) * 2;
  if (isFiniteNumber(raw.height) && raw.height >= 16 && raw.height <= 2160) patch.height = Math.round(raw.height / 2) * 2;
  if (raw.fps && typeof raw.fps === 'object') {
    const fps = raw.fps as Record<string, unknown>;
    if (isFiniteNumber(fps.num) && isFiniteNumber(fps.den) && fps.num > 0 && fps.den > 0) patch.fps = { num: fps.num, den: fps.den };
  }
  if (typeof raw.format === 'string' && FORMATS.includes(raw.format as ExportFormat)) patch.format = raw.format as ExportFormat;
  if (typeof raw.quality === 'string' && QUALITIES.includes(raw.quality as ExportQuality)) patch.quality = raw.quality as ExportQuality;
  if (raw.bitrateMbps === null) patch.bitrateMbps = null;
  else if (isFiniteNumber(raw.bitrateMbps) && raw.bitrateMbps > 0 && raw.bitrateMbps <= 100) patch.bitrateMbps = raw.bitrateMbps;
  if (typeof raw.includeVideo === 'boolean') patch.includeVideo = raw.includeVideo;
  if (typeof raw.includeAudio === 'boolean') patch.includeAudio = raw.includeAudio;
  return Object.keys(patch).length ? patch : null;
}

let presetCounter = 0;
function presetId(): string {
  const random = globalThis.crypto?.randomUUID?.();
  if (random) return `p-${random.slice(0, 8)}`;
  presetCounter += 1;
  return `p-${Date.now().toString(36)}-${presetCounter}`;
}

export function presetFromSettings(name: string, settings: ExportSettings, id = presetId(), savedAt = Date.now()): SavedRenderPreset {
  return {
    id,
    name: name.trim().replace(/\s+/g, ' ').slice(0, 40) || 'Sin nombre',
    savedAt,
    settings: {
      width: settings.width,
      height: settings.height,
      fps: { ...settings.fps },
      format: settings.format,
      quality: settings.quality,
      bitrateMbps: settings.bitrateMbps,
      includeVideo: settings.includeVideo,
      includeAudio: settings.includeAudio,
    },
  };
}

export function loadSavedPresets(storage: PresetStorage | null | undefined): SavedRenderPreset[] {
  if (!storage) return [];
  try {
    const text = storage.getItem(SAVED_PRESETS_KEY);
    if (!text) return [];
    const parsed = JSON.parse(text) as unknown;
    if (!Array.isArray(parsed)) return [];
    const presets: SavedRenderPreset[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const raw = item as Record<string, unknown>;
      if (typeof raw.id !== 'string' || typeof raw.name !== 'string') continue;
      const settings = sanitizePresetSettings(raw.settings);
      if (!settings) continue;
      presets.push({ id: raw.id, name: raw.name.slice(0, 40), settings, savedAt: isFiniteNumber(raw.savedAt) ? raw.savedAt : 0 });
      if (presets.length >= MAX_SAVED_PRESETS) break;
    }
    return presets;
  } catch {
    return [];
  }
}

export function writeSavedPresets(list: SavedRenderPreset[], storage: PresetStorage | null | undefined): void {
  if (!storage) return;
  try {
    storage.setItem(SAVED_PRESETS_KEY, JSON.stringify(list.slice(0, MAX_SAVED_PRESETS)));
  } catch {
    // Almacén lleno o bloqueado: la lista sigue viva en memoria durante esta sesión.
  }
}

/** Guarda o reemplaza por nombre, con la más reciente primero y un tope de ocho. */
export function upsertSavedPreset(list: SavedRenderPreset[], preset: SavedRenderPreset): SavedRenderPreset[] {
  const withoutSameName = list.filter(item => item.name.toLowerCase() !== preset.name.toLowerCase());
  return [preset, ...withoutSameName].slice(0, MAX_SAVED_PRESETS);
}

export function removeSavedPreset(list: SavedRenderPreset[], id: string): SavedRenderPreset[] {
  return list.filter(item => item.id !== id);
}
