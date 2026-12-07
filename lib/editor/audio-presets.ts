import {VOICE_PRESET_ID,VOICE_PRESET_NAME} from './voice-preset';
import {CLEANUP_PRESET_ID,CLEANUP_PRESET_NAME} from './voice-cleanup';
export const AUDIO_PRESETS=[
 {id:VOICE_PRESET_ID,name:VOICE_PRESET_NAME,description:'EQ gráfico → EQ paramétrico → Compresor → Normalizar',detail:'−20 dB · 12:1 · Pico −3,04 dB'},
 {id:CLEANUP_PRESET_ID,name:CLEANUP_PRESET_NAME,description:'Reducción de ruido constante → Atenuación de respiraciones suaves → Filtro de graves',detail:'Conserva la duración y el volumen de la voz; no amplifica el ruido restante.'},
] as const;
export type AudioPresetId=typeof AUDIO_PRESETS[number]['id'];
export const isAudioPreset=(id:string):id is AudioPresetId=>AUDIO_PRESETS.some(p=>p.id===id);
