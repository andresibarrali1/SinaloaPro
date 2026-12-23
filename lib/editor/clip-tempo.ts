import {PreviewTempo} from './preview-tempo';
import {PCM_INT16_SCALE} from './media';
import type {PreviewPCM as PCM} from './preview-audio-cache';
import {sourceTime, seconds, ticks, type Event, type FPS} from './project';

type Stream = {pcm:PCM; signature:string; next:number; tempo:PreviewTempo};
/** Session-local, bounded streaming state. Preview, export and transcription never share buffers. */
export class ClipTempoState {
 private streams=new Map<string,Stream>();
 clear(){this.streams.clear();}
 retain(ids:ReadonlySet<string>){for(const id of this.streams.keys())if(!ids.has(id))this.streams.delete(id);}
 read(event:Event,pcm:PCM,mediaDuration:number,fps:FPS,rate:number,localFrame:number,count:number):Float32Array[]{
  const signature=[event.speed,event.offset,event.duration,event.reversed,event.loop,event.conform,event.resample,event.undersample,mediaDuration,pcm.sampleRate,rate,fps.num,fps.den].join(':');
  let stream=this.streams.get(event.id);
  if(!stream||stream.pcm!==pcm||stream.signature!==signature||stream.next!==localFrame){
   // A seek warms only a short preceding window, never the full clip (which may last hours).
   const warmup=Math.min(Math.max(0,localFrame),Math.ceil(rate*.12));
   const from=(localFrame-warmup)/rate;
   const snapshot={...event};
   const left=pcm.channels[0],right=pcm.channels[1]??left;
   const scales=[left,right].map(c=>c instanceof Int16Array?1/PCM_INT16_SCALE:1);
   const duration=seconds(event.duration);
   const tempo=new PreviewTempo(rate,event.speed,(position,frames)=>{
    const out=[new Float32Array(frames),new Float32Array(frames)];
    for(let i=0;i<frames;i++){
     // Feed original-pitch samples at the output sample rate. SoundTouch changes tempo once.
     const local=from+(position+i)/(rate*snapshot.speed);
     if(local<0||local>=duration)continue;
     const at=sourceTime(snapshot,ticks(local),mediaDuration,fps)*pcm.sampleRate;
     const k=Math.floor(at),fraction=at-k;
     if(k<0)continue;
     if(pcm.sample){
      for(let ch=0;ch<2;ch++)out[ch][i]=pcm.sample(k,ch)*(1-fraction)+pcm.sample(k+1,ch)*fraction;
      continue;
     }
     if(k>=left.length)continue;
     out[0][i]=(left[k]*(1-fraction)+(left[k+1]??0)*fraction)*scales[0];
     out[1][i]=(right[k]*(1-fraction)+(right[k+1]??0)*fraction)*scales[1];
    }
    return out;
   });
   if(warmup)tempo.take(warmup);
   stream={pcm,signature,next:localFrame,tempo};this.streams.set(event.id,stream);
  }
  const result=stream.tempo.take(count);stream.next=localFrame+count;return result;
 }
}
