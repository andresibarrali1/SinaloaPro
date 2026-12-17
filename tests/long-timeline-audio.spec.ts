import {test,expect} from '@playwright/test';

test('decoded audio keeps pitch and level in preview and export past 50 minutes',async({page})=>{
 await page.goto('/?bienvenida=no');
 await page.getByRole('combobox',{name:'Velocidad de reproducción'}).waitFor();
 const result=await page.evaluate(async()=>{
  const load=(u:string):Promise<any>=>import(/* @vite-ignore */u);
  const {MediaLibrary,downsamplePcm}=await load('/lib/editor/media.ts');
  const {newProject,newEvent,ticks}=await load('/lib/editor/project.ts');
  const {voiceWav}=await load('/lib/editor/voice-preset.ts');
  const {PlaybackAudio}=await load('/lib/editor/audio.ts');
  const {renderProject}=await load('/lib/editor/export.ts');
  const rate=48000;
  const input=Float32Array.from({length:rate*3},(_,i)=>.25*Math.sin(2*Math.PI*440*i/rate));
  const lib=new MediaLibrary(),p=newProject();
  const meta=await lib.import(new File([voiceWav([input],rate)],'voice-reference.wav',{type:'audio/wav'}));
  p.media.push(meta);
  const runtime=lib.items.get(meta.id)!;
  const compact=runtime.pcm.channels[0] instanceof Int16Array;
  // Exercise the same conversion used when cumulative media pressure triggers rebalancing.
  runtime.pcm=downsamplePcm(downsamplePcm(runtime.pcm));
  const track=p.tracks.find((t:any)=>t.kind==='audio');
  for(let i=0;i<61;i++){const e=newEvent(track.id,'audio',ticks(i*60),ticks(60));e.mediaId=meta.id;e.loop=true;p.events.push(e);}
  const start=51*60+.25,end=start+1;
  const metrics=(data:Float32Array)=>{
   let a=0,b=0,sq=0,clipped=0;
   for(let i=0;i<data.length;i++){a+=data[i]*Math.cos(2*Math.PI*440*i/rate);b+=data[i]*Math.sin(2*Math.PI*440*i/rate);sq+=data[i]*data[i];if(Math.abs(data[i])>.99)clipped++;}
   return {amplitude:2*Math.hypot(a,b)/data.length,rms:Math.sqrt(sq/data.length),clipped};
  };
  const player=new PlaybackAudio();await player.start(start);player.schedule(p,lib,end);
  const buffers=[...player.nodes] as AudioBufferSourceNode[];
  const preview=metrics(buffers[0].buffer!.getChannelData(0));player.dispose();
  p.region={start:ticks(start),end:ticks(end)};
  const output=await renderProject(p,lib,{width:320,height:180,fps:p.fps,format:'wav',quality:'high',scope:'range',start:ticks(start),end:ticks(end),includeVideo:false,includeAudio:true,bitrateMbps:null},new AbortController().signal,()=>{});
  const ctx=new OfflineAudioContext(2,1,rate),decoded=await ctx.decodeAudioData(await output.blob.arrayBuffer());
  const exported=metrics(decoded.getChannelData(0));lib.dispose();
  return {compact,preview,exported,duration:decoded.duration};
 });
 expect(result.compact).toBe(true);
 for(const signal of [result.preview,result.exported]){
  expect(signal.amplitude).toBeGreaterThan(.24);expect(signal.amplitude).toBeLessThan(.26);
  expect(signal.rms).toBeGreaterThan(.17);expect(signal.rms).toBeLessThan(.18);expect(signal.clipped).toBe(0);
 }
 expect(result.duration).toBeCloseTo(1,2);
});
