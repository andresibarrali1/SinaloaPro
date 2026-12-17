import {test,expect} from '@playwright/test';
import {createCanvas} from '@napi-rs/canvas';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url),ffmpeg=require('@ffmpeg-installer/ffmpeg').path;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sinaloa-color-'));
const colors=['#000000','#101010','#404040','#808080','#c0c0c0','#ebebeb','#ffffff','#df3131','#26c14d','#3855e0','#23c5cb','#e0bd36'];
const canvas=createCanvas(384,128),ctx=canvas.getContext('2d');colors.forEach((color,i)=>{ctx.fillStyle=color;ctx.fillRect(i*32,0,32,128);});fs.writeFileSync(path.join(dir,'chart.png'),canvas.toBuffer('image/png'));
for(const mode of ['limited','full','partial','browser'] as const){
 const filename=path.join(dir,`${mode}.mp4`);
 if(mode!=='browser')execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-loop','1','-i',path.join(dir,'chart.png'),'-t','0.2','-r','30','-vf',`scale=in_range=full:out_range=${mode==='full'?'full':'limited'}:out_color_matrix=${mode==='partial'?'bt601':'bt709'},format=yuv420p`,'-c:v','libx264','-crf','10','-color_range',mode==='full'?'pc':'tv','-colorspace',mode==='partial'?'smpte170m':'bt709',...(mode==='partial'?[]:['-color_primaries','bt709','-color_trc','bt709']),'-y',filename],{windowsHide:true});
 for(const format of ['mp4','webm'] as const)test(`color comparison ${mode} ${format}`,async({page})=>{
  await page.goto('/?bienvenida=no');await page.locator('.vegas-toolbar').waitFor();
  const result=await page.evaluate(async ({encoded,mode,format,colors})=>{
   const load=(u:string):Promise<any>=>import(/* @vite-ignore */u);
   const {MediaLibrary}=await load('/lib/editor/media.ts'),{newProject,newEvent,ticks}=await load('/lib/editor/project.ts'),{compose}=await load('/lib/editor/compositor.ts'),{renderProject}=await load('/lib/editor/export.ts');
   const file=mode==='browser'?await (await load('/tests/browser-color-fixture.ts')).browserColorRecording(colors):new File([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],'chart.mp4',{type:'video/mp4'});
   const native=document.createElement('video');native.muted=true;native.src=URL.createObjectURL(file);await new Promise<void>((resolve,reject)=>{native.onloadeddata=()=>resolve();native.onerror=()=>reject(new Error('native decode'));});
   native.currentTime=.05;await new Promise<void>(resolve=>{native.onseeked=()=>resolve();});
   const reference=document.createElement('canvas');reference.width=384;reference.height=128;reference.getContext('2d')!.drawImage(native,0,0);
   const pixels=(c:HTMLCanvasElement)=>Array.from({length:12},(_,i)=>Array.from(c.getContext('2d')!.getImageData(i*32+16,64,1,1).data).slice(0,3));
   const lib=new MediaLibrary(),meta=await lib.import(file),p=newProject();p.width=384;p.height=128;p.media.push(meta);const e=newEvent(p.tracks.find((t:any)=>t.kind==='video').id,'video',0,ticks(.2));e.mediaId=meta.id;p.events.push(e);
   const preview=document.createElement('canvas');preview.width=384;preview.height=128;await compose(preview,p,lib,0);
   const output=await renderProject(p,lib,{width:384,height:128,fps:p.fps,format,quality:'master',scope:'full',start:0,end:0,includeVideo:true,includeAudio:false,bitrateMbps:10},new AbortController().signal,()=>{});
   const encodedLib=new MediaLibrary(),encodedMeta=await encodedLib.import(new File([output.blob],`export.${format}`,{type:format==='mp4'?'video/mp4':'video/webm'}));
   const encodedCanvas=(await encodedLib.items.get(encodedMeta.id).canvas.getCanvas(0)).canvas;
   const track=await lib.items.get(meta.id).input.getPrimaryVideoTrack();
   const outTrack=await encodedLib.items.get(encodedMeta.id).input.getPrimaryVideoTrack();
   const nativeOut=document.createElement('video');nativeOut.muted=true;nativeOut.src=URL.createObjectURL(output.blob);await new Promise<void>(resolve=>{nativeOut.onloadeddata=()=>resolve();});nativeOut.currentTime=.05;await new Promise<void>(resolve=>{nativeOut.onseeked=()=>resolve();});const nativeCanvas=document.createElement('canvas');nativeCanvas.width=384;nativeCanvas.height=128;nativeCanvas.getContext('2d')!.drawImage(nativeOut,0,0);

   const encodedBytes=new Uint8Array(await output.blob.arrayBuffer());let binary='';for(const byte of encodedBytes)binary+=String.fromCharCode(byte);
   const result={nativeExport:pixels(nativeCanvas),encoded:btoa(binary),sourceConfig:await track.getDecoderConfig(),outputConfig:await outTrack.getDecoderConfig(),reference:pixels(reference),preview:pixels(preview),exported:pixels(encodedCanvas)};
   native.removeAttribute('src');native.load();lib.dispose();encodedLib.dispose();return result;
  },{encoded:mode==='browser'?'':fs.readFileSync(filename).toString('base64'),mode,format,colors});
  const exportedPath=path.join(dir,`${mode}-export.${format}`);fs.writeFileSync(exportedPath,Buffer.from(result.encoded,'base64'));
  const probe=require('@ffprobe-installer/ffprobe').path;
  const metadata=JSON.parse(execFileSync(probe,['-v','error','-show_entries','stream=color_space,color_transfer,color_primaries,color_range','-of','json',exportedPath],{windowsHide:true,encoding:'utf8'}));
  const raw=execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-i',exportedPath,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'],{windowsHide:true});
  const independent=colors.map((_,i)=>Array.from(raw.subarray((64*384+i*32+16)*3,(64*384+i*32+16)*3+3)));
  const expected=mode==='browser'?colors.map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))):result.reference;
  const error=(a:number[][],b:number[][])=>Math.max(...a.flatMap((pixel,i)=>pixel.map((v,ch)=>Math.abs(v-b[i][ch]))));
  const measured={preview:error(result.preview,expected),export:error(result.exported,result.preview),nativeExport:error(result.nativeExport,result.preview),independent:error(independent,result.preview)};
  console.log(mode,format,JSON.stringify(measured));

  expect(measured.preview).toBeLessThanOrEqual(mode==='browser'?6:1);
  // AVC is lossy even at 10 Mbps: allow up to 8 code values after encoding.
  // The direct pre-encode conversion below is held to 2; the former matrix bug exceeded 20.
  const codecTolerance=format==='mp4'?8:6;
  expect(measured.export).toBeLessThanOrEqual(codecTolerance);
  expect(measured.nativeExport).toBeLessThanOrEqual(codecTolerance);
  expect(error(result.nativeExport,independent)).toBeLessThanOrEqual(3);
  expect(measured.independent).toBeLessThanOrEqual(6);
  expect(result.outputConfig.colorSpace.matrix).toBe('bt709');
  expect(result.outputConfig.colorSpace.fullRange).toBe(false);
  expect(metadata.streams[0].color_range).toBe('tv');
 });
}

// Separate matrix correctness from codec quantization, including odd-sized canvases.
test('explicit YUV conversion preserves colors and odd dimensions',async({page})=>{
 await page.goto('/?bienvenida=no');await page.locator('.vegas-toolbar').waitFor();
 const result=await page.evaluate(async colors=>{
  const load=(u:string):Promise<any>=>import(/* @vite-ignore */u);
  const {canvasVideoSample}=await load('/lib/editor/video-color.ts');
  const errors:number[]=[];
  for(const width of [384,385]){
   const canvas=document.createElement('canvas');canvas.width=width;canvas.height=129;
   const ctx=canvas.getContext('2d')!;
   colors.forEach((color,i)=>{ctx.fillStyle=color;ctx.fillRect(i*32,0,33,129);});
   const sample=canvasVideoSample(canvas,1.5,1/30);
   const output=document.createElement('canvas');output.width=sample.displayWidth;output.height=sample.displayHeight;
   sample.draw(output.getContext('2d')!,0,0,output.width,output.height);
   for(let i=0;i<colors.length;i++){
    const before=ctx.getImageData(i*32+16,64,1,1).data;
    const after=output.getContext('2d')!.getImageData(i*32+16,64,1,1).data;
    errors.push(...[0,1,2].map(ch=>Math.abs(before[ch]-after[ch])));
   }
   const edge=output.getContext('2d')!.getImageData(width-1,128,1,1).data;
   const expected=ctx.getImageData(width-1,128,1,1).data;
   errors.push(...[0,1,2].map(ch=>Math.abs(edge[ch]-expected[ch])));
   if(output.width!==width||output.height!==129)throw new Error('Visible dimensions changed');
   if(sample.timestamp!==1.5||sample.duration!==1/30)throw new Error('Timing changed');
   sample.close();
  }
  const hd=document.createElement('canvas');hd.width=1920;hd.height=1080;
  const ctx=hd.getContext('2d')!;ctx.fillStyle='#3855e0';ctx.fillRect(0,0,hd.width,hd.height);
  canvasVideoSample(hd,0,1/30).close();
  const start=performance.now();for(let i=0;i<10;i++)canvasVideoSample(hd,i/30,1/30).close();
  return {error:Math.max(...errors),conversionMs1080p:(performance.now()-start)/10};
 },colors);
 console.log('Direct conversion',result);
 expect(result.error).toBeLessThanOrEqual(2);
});
