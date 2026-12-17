import type {SoundRemoval} from './sound-removal';
import {VOICE_PRESET_ID,VOICE_PRESET_NAME} from './voice-preset';
import {CLEANUP_PRESET_ID,CLEANUP_PRESET_NAME} from './voice-cleanup';
export const AUDIO_PRESETS=[
 {id:'sound-removal-v1',name:'Eliminar sonido',description:'Selecciona una muestra → Analiza → Elimina aquí o en todo el audio',detail:'Busca sonidos similares y permite escuchar el resultado antes de aplicar.'},
 {id:VOICE_PRESET_ID,name:VOICE_PRESET_NAME,description:'EQ gráfico → EQ paramétrico → Compresor → Normalizar',detail:'−20 dB · 12:1 · Pico −3,04 dB'},
 {id:CLEANUP_PRESET_ID,name:CLEANUP_PRESET_NAME,description:'Reducción de ruido constante → Atenuación de respiraciones suaves → Filtro de graves',detail:'Conserva la duración y el volumen de la voz; no amplifica el ruido restante.'},
] as const;
export type AudioPresetId=typeof AUDIO_PRESETS[number]['id'];
export const isAudioPreset=(id:string):id is AudioPresetId=>AUDIO_PRESETS.some(p=>p.id===id);

export type AudioPresetStep=Exclude<AudioPresetId,'sound-removal-v1'>|{id:'sound-removal-v1';settings:SoundRemoval};
export const audioPresetId=(step:AudioPresetStep):AudioPresetId=>typeof step==='string'?step:step.id;
/** Projects with the original one-preset format remain compatible. */
export function audioPresetChain(event:{audioPreset?:{id:AudioPresetId;chain?:AudioPresetStep[]}}):AudioPresetStep[]{return event.audioPreset?[...(event.audioPreset.chain??(event.audioPreset.id==='sound-removal-v1'?[]:[event.audioPreset.id]))]:[];}
