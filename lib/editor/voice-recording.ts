import {voiceWav} from './voice-preset';

export type VoiceFilters = {gate:boolean;threshold:number;clarity:boolean;compress:boolean;normalize:boolean};
export const DEFAULT_VOICE_FILTERS:VoiceFilters={gate:true,threshold:-48,clarity:true,compress:true,normalize:true};

// Expansor suave: atenúa los pasajes débiles sin cortar las consonantes. El suelo (0,02 ≈ −34 dB) es más profundo que
// antes (0,06): las pausas quedan casi en silencio y el ruido constante se nota menos. El aislador de voz del Estudio
// de voz (`voice-isolation.ts`, en un worker) quita además el ruido que suena por debajo de la voz y deja las pausas
// en silencio real; este expansor queda como primera limpieza y como respaldo si el aislador no puede correr.
export function reduceQuietNoise(samples:Float32Array,rate:number,thresholdDb:number){
 const threshold=10**(thresholdDb/20),attack=Math.exp(-1/(rate*.005)),release=Math.exp(-1/(rate*.15));
 let envelope=0,gain=1;
 for(let i=0;i<samples.length;i++){
  const level=Math.abs(samples[i]),coefficient=level>envelope?attack:release;
  envelope=coefficient*envelope+(1-coefficient)*level;
  const target=Math.max(.02,Math.min(1,(envelope/threshold)**2));
  const smooth=target>gain?attack:release;gain=smooth*gain+(1-smooth)*target;
  samples[i]*=gain;
 }
}

export async function prepareVoiceRecording(input:AudioBuffer,filters:VoiceFilters):Promise<Blob>{
 const context=new OfflineAudioContext(input.numberOfChannels,input.length,input.sampleRate);
 const source=context.createBufferSource();source.buffer=input;let tail:AudioNode=source;
 if(filters.clarity){
  const high=context.createBiquadFilter();high.type='highpass';high.frequency.value=85;high.Q.value=.707;
  const low=context.createBiquadFilter();low.type='lowpass';low.frequency.value=Math.min(12000,input.sampleRate*.45);low.Q.value=.707;
  tail.connect(high);high.connect(low);tail=low;
 }
 if(filters.compress){const compressor=context.createDynamicsCompressor();compressor.threshold.value=-22;compressor.knee.value=12;compressor.ratio.value=3;compressor.attack.value=.008;compressor.release.value=.18;tail.connect(compressor);tail=compressor;}
 tail.connect(context.destination);source.start();const result=await context.startRendering();
 const channels=Array.from({length:result.numberOfChannels},(_,i)=>result.getChannelData(i));
 for(const channel of channels){if(filters.gate)reduceQuietNoise(channel,result.sampleRate,filters.threshold);await new Promise(resolve=>setTimeout(resolve,0));}
 let peak=0;for(const channel of channels)for(const sample of channel)peak=Math.max(peak,Math.abs(sample));
 // Do not amplify digital silence or very quiet background noise into a full-volume recording.
 const gain=filters.normalize&&peak>.001?Math.min(4,10**(-3/20)/peak):Math.min(1,.99/Math.max(peak,.00001));
 for(const channel of channels)for(let i=0;i<channel.length;i++)channel[i]*=gain;
 return new Blob([voiceWav(channels,result.sampleRate)],{type:'audio/wav'});
}

export function microphoneError(error:unknown){
 const name=error instanceof DOMException?error.name:'';
 if(name==='NotAllowedError'||name==='SecurityError')return 'No hay permiso para usar el micrófono. Autorízalo en los permisos del navegador o en Privacidad del sistema y vuelve a intentar.';
 if(name==='NotFoundError')return 'No se encontró un micrófono. Conecta uno y vuelve a intentar.';
 if(name==='NotReadableError')return 'No se pudo abrir el micrófono. Comprueba que otro programa no lo esté usando en exclusiva.';
 return error instanceof Error?error.message:'No se pudo grabar el audio.';
}
