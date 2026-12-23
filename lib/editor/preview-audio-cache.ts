import {AudioBufferSink} from 'mediabunny';
import {seconds,silencedIds,sourceTime,ticks,type Project} from './project';
import type {MediaLibrary,PCM,RuntimeMedia} from './media';

// Mantener las muestras parciales fuera de la biblioteca: nunca se exportan ni
// sustituyen el PCM completo que se está preparando para editar y renderizar.
export type PreviewPCM=PCM & {sample?:(frame:number,channel:number)=>number};
type Page={data?:Float32Array[];expires:number};
type Stream={pages:Map<number,Page>;pcm:PreviewPCM;failed:boolean;recovering?:boolean};
const pageSeconds=1;

export class PreviewAudioCache {
  private streams=new Map<RuntimeMedia,Stream>();
  private jobs=0;
  private generation=0;
  onError?:(message:string)=>void;

  clear(){
    this.streams.clear();
    this.generation++;
    this.jobs=0;
  }
  source(runtime:RuntimeMedia):PreviewPCM|undefined{
    return runtime.pcm??this.streams.get(runtime)?.pcm;
  }
  private stream(runtime:RuntimeMedia){
    const found=this.streams.get(runtime);
    if(found)return found;
    const pages=new Map<number,Page>();
    const pcm:PreviewPCM={channels:[],sampleRate:48000,sample(frame,ch){
      const size=pcm.sampleRate*pageSeconds;
      const index=Math.floor(frame/size);
      const data=pages.get(index)?.data;
      return (data?.[ch]??data?.[0])?.[frame-index*size]??0;
    }};
    const value:Stream={pages,pcm,failed:false};
    this.streams.set(runtime,value);
    return value;
  }
  private async decode(library:MediaLibrary,id:string,runtime:RuntimeMedia,stream:Stream,index:number,page:Page){
    const generation=this.generation;
    this.jobs++;
    try{
      const track=await runtime.input!.getPrimaryAudioTrack();
      if(!track)throw new Error('Sin pista de audio');
      const at=index*pageSeconds;
      const sink=new AudioBufferSink(track);
      let data:Float32Array[]|undefined;
      // Incluir el paquete que contiene el corte y una muestra de interpolación.
      for await(const {buffer,timestamp} of sink.buffers(Math.max(0,at-.12),at+pageSeconds+.01)){
        if(this.streams.get(runtime)!==stream||runtime.pcm||stream.pages.get(index)!==page)return;
        const rate=buffer.sampleRate;
        if(!data){
          stream.pcm.sampleRate=rate;
          data=Array.from({length:Math.min(2,buffer.numberOfChannels)},()=>new Float32Array(rate*pageSeconds+1));
        }
        const offset=Math.round((timestamp-at)*rate);
        const from=Math.max(0,-offset),to=Math.min(buffer.length,data[0].length-offset);
        if(to<=from)continue;
        for(let ch=0;ch<data.length;ch++){
          data[ch].set(buffer.getChannelData(ch).subarray(from,to),offset+from);
        }
      }
      page.data=data??[];
    }catch{
      if(this.streams.get(runtime)===stream&&library.items.get(id)===runtime&&!runtime.pcm&&!stream.failed){
        stream.failed=true;
        stream.recovering=true;
        this.onError?.('Preparando el audio de «'+runtime.file.name+'»…');
        const ok=await library.ensurePcm(id).catch(()=>false);
        stream.recovering=false;
        if(this.streams.get(runtime)===stream)this.onError?.(ok?'Audio preparado.':'No se pudo leer el audio de «'+runtime.file.name+'».');
      }
    }finally{if(generation===this.generation)this.jobs--;}
  }

  // Devuelve false únicamente mientras falta alguna muestra del tramo que se va a mezclar.
  prepare(p:Project,library:MediaLibrary,start:number,end:number){
    const now=performance.now();
    for(const [runtime,stream] of this.streams){
      if(runtime.pcm){this.streams.delete(runtime);continue;}
      for(const [index,page] of stream.pages)if(page.expires<now)stream.pages.delete(index);
      if(!stream.pages.size&&!stream.failed)this.streams.delete(runtime);
    }
    let ready=true;
    const muted=silencedIds(p),tracks=p.tracks.filter(t=>t.kind==='audio'),buses=p.buses??[];
    const solo=tracks.some(t=>t.solo)||buses.some(b=>b.solo);
    const audible=new Set(tracks.filter(t=>{
      const bus=buses.find(b=>b.id===t.busId);
      return !t.mute&&!bus?.mute&&(!solo||t.solo||bus?.solo);
    }).map(t=>t.id));
    for(const event of p.events){
      if(event.kind!=='audio'||!event.mediaId||!audible.has(event.trackId)||muted.has(event.id))continue;
      const origin=seconds(event.start),duration=seconds(event.duration);
      if(origin>=end||origin+duration<=start)continue;
      const runtime=library.items.get(event.mediaId);
      if(!runtime?.input||runtime.pcm)continue;
      const media=p.media.find(m=>m.id===event.mediaId);
      if(!media?.hasAudio)continue;
      const stream=this.stream(runtime);
      if(stream.failed){if(stream.recovering)ready=false;continue;}
      const length=seconds(media.duration);
      // SoundTouch necesita una pequeña ventana antes y después del corte.
      const stretch=event.speed!==1&&event.speed>0;
      const begin=Math.max(0,start-origin-(stretch ? .12 : 0));
      const finish=Math.min(duration,end-origin+(stretch ? .6/event.speed : 0));
      const time=(t:number)=>sourceTime({...event,loop:false},ticks(t),length,p.fps);
      const a=time(begin),b=time(finish);
      const range=(lo:number,hi:number)=>{
        const first=Math.floor(Math.max(0,lo)/pageSeconds);
        const last=Math.floor(Math.min(hi,length)/pageSeconds);
        for(let index=first;index<=last&&index*pageSeconds<length;index++){
          let page=stream.pages.get(index);
          if(!page){
            if(this.jobs>=6){ready=false;break;}
            page={expires:now+4000};
            stream.pages.set(index,page);
            void this.decode(library,event.mediaId!,runtime,stream,index,page);
          }
          page.expires=now+4000;
          if(!page.data)ready=false;
        }
      };
      const lo=Math.min(a,b),hi=Math.max(a,b);
      if(event.loop&&length>0){
        if(hi-lo>=length)range(0,length);
        else if(Math.floor(lo/length)!==Math.floor(hi/length)){range(lo%length,length);range(0,hi%length);}
        else range(lo%length,hi%length);
      }else range(lo,hi);
    }
    return ready;
  }
}
