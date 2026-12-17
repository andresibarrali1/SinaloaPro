import {learnSound,removeSound,type SoundRemoval} from './sound-removal';
import {voiceWav} from './voice-preset';
self.onmessage=({data}:{data:{channels:Float32Array[];rate:number;settings:SoundRemoval;learn?:boolean;analyseOnly?:boolean}})=>{
 try{
  const settings={...data.settings};if(data.learn)settings.profile=learnSound(data.channels,data.rate,settings.start,settings.end);
  const result=removeSound(data.channels,data.rate,settings,p=>self.postMessage({progress:p}),data.analyseOnly);
  if(data.analyseOnly)self.postMessage({done:true,settings,matches:result.matches});
  else{const wav=voiceWav(result.channels,data.rate);self.postMessage({done:true,settings,matches:result.matches,wav},{transfer:[wav]});}
 }catch(error){self.postMessage({error:error instanceof Error?error.message:String(error)});}
};
