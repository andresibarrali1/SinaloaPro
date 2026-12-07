import {SoundTouch,SimpleFilter} from 'soundtouchjs';
/** Streaming tempo conversion: output samples play at 1x, preserving voice pitch. */
export class PreviewTempo {
 private filter:SimpleFilter;
 constructor(rate:number,tempo:number,public read:(position:number,count:number)=>Float32Array[]){
  const processor=new SoundTouch();processor.stretch.setParameters(rate,0,0,8);processor.tempo=tempo;processor.pitch=1;
  this.filter=new SimpleFilter({extract:(target,count,position)=>{
   const channels=this.read(position,count);
   for(let i=0;i<count;i++){target[2*i]=channels[0][i]??0;target[2*i+1]=channels[1]?.[i]??channels[0][i]??0;}
   return count;
  }},processor);
 }
 take(count:number){const interleaved=new Float32Array(count*2);this.filter.extract(interleaved,count);const channels=[new Float32Array(count),new Float32Array(count)];for(let i=0;i<count;i++){channels[0][i]=interleaved[2*i];channels[1][i]=interleaved[2*i+1];}return channels;}
}
