import {test,expect} from '@playwright/test';
test('crop coordinates handle zoom, monitor scaling and edges',async({page,context})=>{
 await context.route('**/follow-test',r=>r.fulfill({contentType:'text/html',body:'<html></html>'}));await page.goto('/follow-test');
 const crops=await page.evaluate(async()=>{const {cursorCrop}=await import('/lib/editor/cursor-follow.ts' as string);const m={x:-800,y:100,width:800,height:400,name:'test'};return [cursorCrop(400,200,m,{x:-400,y:300},2),cursorCrop(400,200,m,{x:1000,y:1000},4),cursorCrop(400,200,m,{x:-999,y:-999},1)];});
 expect(crops).toEqual([{x:100,y:50,w:200,h:100},{x:300,y:150,w:100,h:50},{x:0,y:0,w:400,h:200}]);
});
test('encoded video follows native cursor position and stops cleanly',async({page,context})=>{
 await context.route('**/follow-test',r=>r.fulfill({contentType:'text/html',body:'<html></html>'}));await page.goto('/follow-test');
 const result=await page.evaluate(async()=>{
  const {followCursor}=await import('/lib/editor/cursor-follow.ts' as string);
  let x=0,calls=0;(window as any).__TAURI__={core:{invoke:async()=>{calls++;return {x,y:100};}}};
  const c=document.createElement('canvas');c.width=400;c.height=200;const ctx=c.getContext('2d')!;
  const draw=()=>{ctx.fillStyle='red';ctx.fillRect(0,0,200,200);ctx.fillStyle='blue';ctx.fillRect(200,0,200,200);};draw();
  const source=c.captureStream(30),timer=setInterval(draw,30);const errors:string[]=[];
  const followed=await followCursor(source,{x:0,y:0,width:400,height:200,name:'test'},30,()=>2,(m:string)=>errors.push(m));
  try{
   const preview=document.createElement('video');preview.muted=true;preview.srcObject=followed.stream;await preview.play();
   const pixel=()=>{const sample=document.createElement('canvas');sample.width=400;sample.height=200;const cx=sample.getContext('2d')!;cx.drawImage(preview,0,0);return Array.from(cx.getImageData(200,100,1,1).data);};
   await new Promise(r=>setTimeout(r,200));const left=pixel();x=400;for(let i=0;i<100&&pixel()[2]<220;i++)await new Promise(r=>setTimeout(r,50));const right=pixel();
   const chunks:Blob[]=[];const rec=new MediaRecorder(followed.stream,{mimeType:'video/webm;codecs=vp8'});rec.ondataavailable=e=>chunks.push(e.data);const done=new Promise<Blob>(resolve=>rec.onstop=()=>resolve(new Blob(chunks,{type:'video/webm'})));rec.start();await new Promise(r=>setTimeout(r,400));rec.stop();const blob=await done;
   preview.srcObject=null;preview.src=URL.createObjectURL(blob);await preview.play();await new Promise(r=>setTimeout(r,100));const encoded=pixel();URL.revokeObjectURL(preview.src);preview.pause();
   followed.stop();return {calls,left,right,encoded,bytes:blob.size,state:followed.stream.getVideoTracks()[0].readyState,sourceState:source.getVideoTracks()[0].readyState,errors};
  }finally{followed.stop();clearInterval(timer);source.getTracks().forEach(t=>t.stop());}
 });
 console.log(JSON.stringify(result));
 expect(result.left[0]).toBeGreaterThan(220);expect(result.right[2]).toBeGreaterThan(220);expect(result.encoded[2]).toBeGreaterThan(200);expect(result.bytes).toBeGreaterThan(100);expect(result.state).toBe('ended');expect(result.sourceState).toBe('live');expect(result.errors).toEqual([]);
});
test('follow checkbox and zoom are available and persist in desktop recorder',async({page})=>{
 await page.addInitScript(()=>{(window as any).__TAURI__={core:{invoke:async(cmd:string)=>cmd==='recording_monitors'?[{name:'Monitor',x:0,y:0,width:1920,height:1080}]:null},event:{listen:async()=>()=>{}}};});
 await page.goto('/?bienvenida=no');await page.getByRole('button',{name:'Grabar pantalla',exact:true}).click();
 await page.getByLabel('Seguimiento del cursor',{exact:true}).check();
 await page.getByLabel('Zoom del seguimiento').fill('3');await expect(page.getByText('3.0×',{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('corte15-grabacion-pantalla-v1')!).cursorZoom)).toBe(3);
 await page.getByLabel('Seguimiento del cursor',{exact:true}).uncheck();await expect(page.getByLabel('Zoom del seguimiento')).not.toBeVisible();
});

test('follow can be enabled and disabled after sharing a screen',async({page})=>{
 await page.addInitScript(()=>{
  localStorage.setItem('corte15-grabacion-pantalla-v1',JSON.stringify({device:'none',fps:30}));
  (window as any).__TAURI__={core:{invoke:async(cmd:string)=>cmd==='recording_monitors'?[{name:'Monitor',x:0,y:0,width:400,height:200}]:{x:100,y:100}},event:{listen:async()=>()=>{}}};
 });
 await page.goto('/?bienvenida=no');
 await page.evaluate(()=>{Object.defineProperty(navigator.mediaDevices,'getDisplayMedia',{configurable:true,value:async()=>{
  const canvas=document.createElement('canvas');canvas.width=400;canvas.height=200;const ctx=canvas.getContext('2d')!;
  const stream=canvas.captureStream(30);const timer=setInterval(()=>{ctx.fillStyle='blue';ctx.fillRect(0,0,400,200);},30);
  const track=stream.getVideoTracks()[0];track.getSettings=()=>({width:400,height:200,displaySurface:'monitor',frameRate:30});
  const stop=track.stop.bind(track);track.stop=()=>{clearInterval(timer);stop();};return stream;
 }});});
 await page.getByRole('button',{name:'Grabar pantalla',exact:true}).click();
 await page.getByRole('button',{name:'Elegir pantalla o ventana',exact:true}).click();
 await expect(page.getByRole('button',{name:'Grabar',exact:true})).toBeVisible();
 const follow=page.getByLabel('Seguimiento del cursor',{exact:true});await expect(follow).toBeEnabled();await follow.check();
 await expect(page.getByText('Seguimiento activado. Ajusta el zoom y pulsa Grabar.',{exact:true})).toBeVisible();
 await expect(follow).toBeChecked();await follow.uncheck();await expect(follow).not.toBeChecked();
 await expect(page.getByRole('button',{name:'Grabar',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'Cerrar',exact:true}).click();await page.getByRole('button',{name:'Descartar grabación',exact:true}).click();
});
