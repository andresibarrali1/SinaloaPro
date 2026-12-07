import {ticks,type Event} from './project';
const smooth=(v:number)=>{const t=Math.max(0,Math.min(1,v));return t*t*(3-2*t);};
export function viralPopScale(local:number){const t=Math.max(0,local)/ticks(.2);return t<=.5?.8+.4*smooth(t*2):t<1?1.2-.2*smooth((t-.5)*2):1;}
const normalize=(text:string)=>text.toLocaleLowerCase('es').replace(/[^\p{L}\p{N}]/gu,'');
export function activeCaptionWord(event:Pick<Event,'text'|'wordTimings'|'duration'|'offset'|'speed'>,local:number){
 const words=event.text.trim().split(/\s+/).filter(Boolean);
 const timed=event.wordTimings?.length===words.length&&event.wordTimings.every((w,i)=>normalize(w.text)===normalize(words[i]));
 const time=timed?event.offset+local*event.speed:local;
 const timings=timed?event.wordTimings!:words.map((text,i)=>({text,start:event.duration*i/words.length,end:event.duration*(i+1)/words.length}));
 const index=timings.findIndex(w=>time>=w.start&&time<w.end);
 if(index<0)return {activeWord:-1,activeMix:0};
 const word=timings[index],edge=Math.min(ticks(.035),(word.end-word.start)/4);
 return {activeWord:index,activeMix:edge>0?smooth(Math.min(time-word.start,word.end-time)/edge):1};
}
export function captionColor(base:string,highlight:string,mix:number){
 const a=base.replace('#',''),b=highlight.replace('#','');
 if(!/^[\da-f]{6}$/i.test(a)||!/^[\da-f]{6}$/i.test(b))return mix>.5?highlight:base;
 return '#'+[0,2,4].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-mix)+parseInt(b.slice(i,i+2),16)*mix).toString(16).padStart(2,'0')).join('');
}
