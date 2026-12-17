import {fft} from './voice-preset';

export type SoundProfile={power:number[];rate:number};
export type SoundRemoval={profile:SoundProfile;start:number;end:number;scope:'selection'|'all';threshold:number;reduction:number;from:number;to:number};
export type SoundMatch={start:number;end:number};
const N=1024,HOP=256;
const window=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N));
function validate(input:Float32Array[],rate:number){
 if(!input.length||input.length>2||!input[0].length||!Number.isFinite(rate)||rate<8000||input.some(c=>c.length!==input[0].length||c.some(v=>!Number.isFinite(v))))throw new Error('El audio debe ser mono o estéreo y contener muestras válidas.');
}
function spectrum(input:Float32Array[],center:number){
 const power=new Float64Array(N/2+1),re=input.map(()=>new Float64Array(N)),im=input.map(()=>new Float64Array(N));
 for(let ch=0;ch<input.length;ch++){
  for(let i=0;i<N;i++)re[ch][i]=(input[ch][center-N/2+i]??0)*window[i];
  fft(re[ch],im[ch]);for(let k=0;k<power.length;k++)power[k]+=(re[ch][k]**2+im[ch][k]**2)/input.length;
 }
 return {power,re,im};
}
export function learnSound(input:Float32Array[],rate:number,start:number,end:number):SoundProfile{
 validate(input,rate);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>input[0].length/rate+.001||end-start<.05)throw new Error('Selecciona al menos 0,05 segundos del sonido.');
 const power=new Array<number>(N/2+1).fill(0);let count=0;
 // Profile only the selected material, excluding neighbouring speech.
 const sample=input.map(c=>c.slice(Math.round(start*rate),Math.round(end*rate)));
 for(let at=0;at<sample[0].length;at+=HOP){const frame=spectrum(sample,at);for(let k=0;k<power.length;k++)power[k]+=frame.power[k];count++;}
 for(let k=0;k<power.length;k++)power[k]/=count;
 if(power.reduce((a,b)=>a+b,0)<1e-9)throw new Error('La muestra está en silencio. Selecciona un sonido audible.');
 return {power,rate};
}
function similarity(a:Float64Array,b:number[]){let dot=0,aa=0,bb=0;for(let k=1;k<a.length;k++){const x=Math.sqrt(a[k]),y=Math.sqrt(b[k]);dot+=x*y;aa+=x*x;bb+=y*y;}return dot/Math.sqrt(Math.max(1e-30,aa*bb));}
/** Spectral exemplar matching, not semantic sound/source separation. */
export function removeSound(input:Float32Array[],rate:number,settings:SoundRemoval,progress:(p:number)=>void=()=>{},analyseOnly=false){
 validate(input,rate);const {profile,start,end,from,to,threshold,reduction,scope}=settings;
 if(profile.rate!==rate||profile.power.length!==N/2+1||profile.power.some(v=>!Number.isFinite(v)||v<0)||![start,end,from,to,threshold,reduction].every(Number.isFinite)||start<0||end<=start||from<0||to<=from||threshold<.5||threshold>1||reduction<0||reduction>60)throw new Error('La muestra o los ajustes del eliminador no son válidos. Vuelve a analizar el sonido.');
 const length=input[0].length,frames=Math.ceil((length+N/2)/HOP),weight=analyseOnly?null:new Float32Array(length),output=analyseOnly?[]:input.map(()=>new Float32Array(length));
 const floor=reduction===60?0:10**(-reduction/20),matches:SoundMatch[]=[];let active:SoundMatch|undefined;
 for(let f=0;f<frames;f++){
  const center=f*HOP,t=center/rate,{power,re,im}=spectrum(input,center);
  const inRange=t>=from&&t<to;
  const selected=t>=start&&t<end;
  const hit=inRange&&(scope==='selection'?selected:similarity(power,profile.power)>=threshold);
  if(hit){if(active&&t-active.end<.035)active.end=Math.min(to,(center+HOP)/rate);else{active={start:t,end:Math.min(to,(center+HOP)/rate)};matches.push(active);}}
  if(!analyseOnly){
   for(let ch=0;ch<input.length;ch++){
    if(hit)for(let k=0;k<N;k++){const bin=Math.min(k,N-k);const gain=Math.max(floor,Math.sqrt(Math.max(0,1-1.5*profile.power[bin]/Math.max(power[bin],1e-18))));re[ch][k]*=gain;im[ch][k]*=gain;}
    fft(re[ch],im[ch],true);
    for(let i=0;i<N;i++){const at=center-N/2+i;if(at>=0&&at<length){output[ch][at]+=re[ch][i]*window[i];if(ch===0)weight![at]+=window[i]**2;}}
   }
  }
  if(f%128===0)progress(f/frames);
 }
 if(!analyseOnly)for(let ch=0;ch<output.length;ch++)for(let i=0;i<length;i++)output[ch][i]=(i/rate<from||i/rate>=to)?input[ch][i]:output[ch][i]/Math.max(1e-8,weight![i]);
 progress(1);return {channels:!analyseOnly&&!matches.length?input.map(c=>c.slice()):output,matches};
}
