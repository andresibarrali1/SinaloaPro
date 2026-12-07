import {fft} from './voice-preset';
export const CLEANUP_PRESET_ID='voice-cleanup-v1' as const;
export const CLEANUP_PRESET_NAME='Voz limpia — Ruido y respiraciones';

/** Offline, conservative spectral reduction. Not speech separation: overlapping voices
 * and breaths as loud as speech cannot be reliably identified by these heuristics. */
export function processVoiceCleanup(input:Float32Array[],rate:number,progress:(p:number)=>void=()=>{}){
 if(!input.length||input.length>2||!input[0].length||!Number.isFinite(rate)||rate<8000||input.some(c=>c.length!==input[0].length||c.some(v=>!Number.isFinite(v))))throw new Error('La limpieza requiere audio mono o estéreo válido.');
 const n=1024,hop=256,bins=n/2+1,length=input[0].length,count=Math.ceil((length+n/2)/hop);
 const window=Float64Array.from({length:n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/n));
 const rms=new Float64Array(count),flatness=new Float64Array(count),noise=new Float64Array(bins);
 const re=input.map(()=>new Float64Array(n)),im=input.map(()=>new Float64Array(n)),power=new Float64Array(bins);
 function frame(index:number){const start=index*hop-n/2;power.fill(0);let energy=0;
  for(let ch=0;ch<input.length;ch++){
   im[ch].fill(0);for(let i=0;i<n;i++){const sample=input[ch][start+i]??0;energy+=sample*sample;re[ch][i]=sample*window[i];}
   fft(re[ch],im[ch]);for(let k=0;k<bins;k++)power[k]+=(re[ch][k]**2+im[ch][k]**2)/input.length;
  }return Math.sqrt(energy/(n*input.length));
 }
 for(let f=0;f<count;f++){
  rms[f]=frame(f);let sum=0,logs=0,used=0;
  for(let k=1;k<bins;k++)if(k*rate/n>=150&&k*rate/n<=8000){const p=Math.max(1e-18,power[k]);sum+=p;logs+=Math.log(p);used++;}
  flatness[f]=sum?Math.exp(logs/used)/(sum/used):0;if(f%128===0)progress(.25*f/count);
 }
 const levels=Array.from(rms).filter(v=>v>1e-7).sort((a,b)=>a-b);
 if(!levels.length){progress(.95);return {channels:input.map(c=>c.slice()),gain:1};}
 const speech=levels[Math.floor((levels.length-1)*.9)],quiet=levels[Math.floor((levels.length-1)*.15)];
 // Estimate from actual quiet passages, not an assumed silent first second.
 let profiles=0;
 if(quiet<speech*.45)for(let f=0;f<count;f++){
  if(rms[f]>1e-7&&rms[f]<=quiet*1.15){frame(f);for(let k=0;k<bins;k++)noise[k]+=power[k];profiles++;}
  if(f%128===0)progress(.25+.2*f/count);
 }
 if(profiles)for(let k=0;k<bins;k++)noise[k]/=profiles;
 // Only attenuate sustained, soft, noise-like passages. Short consonants are spared.
 const breath=new Uint8Array(count);let run=-1;
 for(let f=0;f<=count;f++){
  const candidate=f<count&&rms[f]<speech*.5&&rms[f]>quiet*1.5&&flatness[f]>.2;
  if(candidate&&run<0)run=f;
  if(!candidate&&run>=0){if((f-run)*hop/rate>=.12)breath.fill(1,run,f);run=-1;}
 }
 const output=input.map(()=>new Float32Array(length)),weight=new Float32Array(length),smooth=new Float64Array(bins).fill(1),gains=new Float64Array(bins);
 let breathGain=1;
 for(let f=0;f<count;f++){
  frame(f);const start=f*hop-n/2;
  for(let k=0;k<bins;k++){
   const desired=profiles?Math.max(.08,Math.sqrt(Math.max(0,1-2*noise[k]/Math.max(power[k],1e-18)))):1;
   smooth[k]=desired>smooth[k]?desired:.55*smooth[k]+.45*desired;
  }
  for(let k=0;k<bins;k++){
   const hz=k*rate/n,highpass=hz===0?0:1/Math.sqrt(1+(75/hz)**4);
   gains[k]=(smooth[Math.max(0,k-1)]+2*smooth[k]+smooth[Math.min(bins-1,k+1)])/4*highpass;
  }
  const target=breath[f]?.4:1;breathGain+=(target-breathGain)*(1-Math.exp(-hop/(rate*.025)));
  for(let ch=0;ch<input.length;ch++){
   for(let k=0;k<n;k++){const gain=gains[Math.min(k,n-k)]*breathGain;re[ch][k]*=gain;im[ch][k]*=gain;}
   fft(re[ch],im[ch],true);
   for(let i=0;i<n;i++){const at=start+i;if(at>=0&&at<length){output[ch][at]+=re[ch][i]*window[i];if(ch===0)weight[at]+=window[i]**2;}}
  }
  if(f%128===0)progress(.45+.48*f/count);
 }
 let peak=0;for(const c of output)for(let i=0;i<length;i++){c[i]/=Math.max(1e-8,weight[i]);peak=Math.max(peak,Math.abs(c[i]));}
 const gain=peak>.99?.99/peak:1;for(const c of output)for(let i=0;i<length;i++)c[i]*=gain;
 progress(.95);return {channels:output,gain};
}
