import type {SoundRemoval,SoundMatch} from './sound-removal';
export async function decodeSound(file:File){
 if(file.size>512*1024*1024)throw new Error('Este audio supera 512 MB. Divide el recurso antes de analizarlo.');
 const ctx=new OfflineAudioContext(2,1,48000);const buffer=await ctx.decodeAudioData(await file.arrayBuffer());
 if(buffer.numberOfChannels>2||buffer.length*buffer.numberOfChannels*4>384*1024*1024)throw new Error('El audio es demasiado largo para analizarlo en memoria. Divide el recurso.');
 return buffer;
}
export function runSoundRemoval(buffer:AudioBuffer,settings:SoundRemoval,signal:AbortSignal,progress:(p:number)=>void,options:{learn?:boolean;analyseOnly?:boolean}={}):Promise<{settings:SoundRemoval;matches:SoundMatch[];wav?:ArrayBuffer}>{
 if(signal.aborted)return Promise.reject(new DOMException('Cancelado','AbortError'));
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./sound-removal.worker.ts',import.meta.url),{type:'module'});
  const cleanup=()=>{worker.terminate();signal.removeEventListener('abort',cancel);};
  const cancel=()=>{cleanup();reject(new DOMException('Cancelado','AbortError'));};signal.addEventListener('abort',cancel,{once:true});
  worker.onerror=()=>{cleanup();reject(new Error('No se pudo analizar el sonido.'));};
  worker.onmessage=({data})=>{if(data.error){cleanup();reject(new Error(data.error));}else if(data.done){cleanup();resolve(data);}else progress(data.progress);};
  try{const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i).slice());worker.postMessage({channels,rate:buffer.sampleRate,settings,...options},channels.map(c=>c.buffer));}catch(e){cleanup();reject(e);}
 });
}
export async function renderSoundRemoval(file:File,settings:SoundRemoval,signal:AbortSignal,progress:(p:number)=>void){
 const audio=await decodeSound(file);const result=await runSoundRemoval(audio,settings,signal,progress);
 return new File([result.wav!],file.name.replace(/\.[^.]+$/,'')+' — Eliminar sonido.wav',{type:'audio/wav'});
}
