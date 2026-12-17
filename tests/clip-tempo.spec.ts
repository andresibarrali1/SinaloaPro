import {test,expect} from '@playwright/test';
import {voiceWav} from '../lib/editor/voice-preset';
const RATE=48000;
const wav=Buffer.from(voiceWav([Float32Array.from({length:RATE*4},(_,i)=>.25*Math.sin(2*Math.PI*220*i/RATE))],RATE));
for(const slow of [false,true])test(`Ctrl-drag ${slow?'right slows':'left accelerates'} while preview and export keep voice pitch`,async({page})=>{
 await page.goto('/?bienvenida=no');
 await page.locator('input[type=file][multiple]').setInputFiles({name:'Voz.wav',mimeType:'audio/wav',buffer:wav});
 await page.locator('.media-item').filter({hasText:'Voz.wav'}).dblclick();
 const clip=page.locator('.timeline-event.audio');await expect(clip).toHaveCount(1);
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('corte15-autosave-v1')||'{}'));
 await expect.poll(async()=>(await state()).events?.length).toBe(1);
 const width=(await clip.boundingBox())!.width,edge=(await clip.locator('.trim-handle.right').boundingBox())!;
 await page.keyboard.down('Control');await page.mouse.move(edge.x+3,edge.y+35);await page.mouse.down();await page.mouse.move(edge.x+3+(slow?width:-width/2),edge.y+35,{steps:8});await page.mouse.up();await page.keyboard.up('Control');
 await expect.poll(async()=>Math.abs((await state()).events?.[0]?.speed-(slow ? .5 : 2))).toBeLessThan(.06);
 await page.evaluate(()=>{
  const w=window as any;w.previewSamples=[];
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args:Parameters<typeof start>){if(this.buffer&&w.previewSamples.length<8)w.previewSamples.push(Array.from(this.buffer.getChannelData(0)));return start.apply(this,args);};
 });
 await page.locator('.bottom-toolbar').getByRole('button',{name:'Ir al inicio',exact:true}).click();
 await page.locator('.preview-transport').getByRole('button',{name:'Reproducir',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>(window as any).previewSamples.length)).toBeGreaterThan(1);
 await page.getByRole('button',{name:'Pausa (Enter)',exact:true}).click();
 const measured=await page.evaluate(async encoded=>{
  const load=(u:string):Promise<any>=>import(/* @vite-ignore */u);
  const {MediaLibrary}=await load('/lib/editor/media.ts'),{renderProject}=await load('/lib/editor/export.ts');
  const p=JSON.parse(localStorage.getItem('corte15-autosave-v1')!);const lib=new MediaLibrary();
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));await lib.import(new File([bytes],'Voz.wav',{type:'audio/wav'}),p.media[0].id);
  const result=await renderProject(p,lib,{width:320,height:180,fps:p.fps,format:'wav',quality:'high',scope:'full',start:0,end:0,includeVideo:false,includeAudio:true,bitrateMbps:null},new AbortController().signal,()=>{});
  const ctx=new OfflineAudioContext(2,1,48000),out=await ctx.decodeAudioData(await result.blob.arrayBuffer());
  const amplitude=(data:ArrayLike<number>,hz:number)=>{let a=0,b=0;for(let i=0;i<data.length;i++){a+=data[i]*Math.cos(2*Math.PI*hz*i/48000);b+=data[i]*Math.sin(2*Math.PI*hz*i/48000);}return 2*Math.hypot(a,b)/data.length;};
  const preview=(window as any).previewSamples[1],exported=out.getChannelData(0).slice(12000,24000),speed=p.events[0].speed;
  lib.dispose();return {duration:out.duration,preview:amplitude(preview,220),exported:amplitude(exported,220),wrongPreview:amplitude(preview,220*speed),wrongExport:amplitude(exported,220*speed)};
 },wav.toString('base64'));
 expect(measured.duration).toBeCloseTo(slow?8:2,1);
 expect(measured.preview).toBeGreaterThan(.15);expect(measured.exported).toBeGreaterThan(.15);
 expect(measured.wrongPreview).toBeLessThan(.035);expect(measured.wrongExport).toBeLessThan(.035);
});
