import {test,expect} from '@playwright/test';
for(const kind of ['voz','pantalla'])test(`grabación de ${kind} sigue después de los antiguos límites`,async({page})=>{
 await page.addInitScript(()=>{
  const Native=window.MediaRecorder;
  window.MediaRecorder=class extends Native{constructor(stream:MediaStream,options?:MediaRecorderOptions){super(stream,options);(window as any).testRecorder=this;}};
  navigator.mediaDevices.getDisplayMedia=async()=>{const c=document.createElement('canvas');c.width=320;c.height=180;const ctx=c.getContext('2d')!;setInterval(()=>{ctx.fillStyle='#007acc';ctx.fillRect(0,0,320,180);},50);return c.captureStream(10);};
 });
 await page.goto('/?bienvenida=no');await page.getByRole('button',{name:`Grabar ${kind}`,exact:true}).click();
 const modal=page.getByRole('dialog');
 if(kind==='pantalla'){await modal.getByRole('button',{name:'Elegir pantalla o ventana'}).click();await modal.getByRole('button',{name:'Grabar',exact:true}).click();}
 else await modal.getByRole('button',{name:'Grabar voz',exact:true}).click();
 await expect(modal.getByRole('button',{name:'Detener grabación'})).toBeVisible();
 await page.evaluate(()=>{const now=performance.now.bind(performance);performance.now=()=>now()+3600000;
  // A small payload reporting a large size exercises the old size guards without allocating gigabytes.
  const blob=new Blob(['test']);Object.defineProperty(blob,'size',{value:2*1024*1024*1024});
  (window as any).testRecorder.ondataavailable({data:blob});
 });
 await expect(modal.getByLabel('Duración de la grabación')).toContainText('60:');
 expect(await page.evaluate(()=>(window as any).testRecorder.state)).toBe('recording');
 await modal.getByRole('button',{name:'Pausar',exact:true}).click();expect(await page.evaluate(()=>(window as any).testRecorder.state)).toBe('paused');
 await modal.getByRole('button',{name:'Reanudar',exact:true}).click();expect(await page.evaluate(()=>(window as any).testRecorder.state)).toBe('recording');
 await modal.getByRole('button',{name:'Detener grabación'}).click();expect(await page.evaluate(()=>(window as any).testRecorder.state)).toBe('inactive');
});

for(const kind of ['voz','pantalla'])test(`eliminar toma de ${kind} permite grabar otra sin insertar medios`,async({page})=>{
 await page.addInitScript(()=>{navigator.mediaDevices.getDisplayMedia=async()=>{const c=document.createElement('canvas');c.width=320;c.height=180;setInterval(()=>{c.getContext('2d')!.fillRect(0,0,320,180);},50);return c.captureStream(10);};});
 await page.goto('/?bienvenida=no');await page.getByRole('button',{name:`Grabar ${kind}`,exact:true}).click();const modal=page.getByRole('dialog');
 await expect(modal.getByRole('button',{name:'Eliminar grabación',exact:true})).toHaveCount(0);
 if(kind==='pantalla')await modal.getByRole('button',{name:'Elegir pantalla o ventana'}).click();
 const record=()=>modal.getByRole('button',{name:kind==='voz'?'Grabar voz':'Grabar',exact:true}).click();
 for(let i=0;i<2;i++){
  await record();await expect(modal.getByRole('button',{name:'Eliminar grabación',exact:true})).toHaveCount(0);
  await expect(modal.getByLabel('Duración de la grabación')).not.toHaveText('00:00');
  await modal.getByRole('button',{name:'Detener grabación'}).click();
  await modal.getByRole('button',{name:'Eliminar grabación',exact:true}).click();
  await expect(modal.getByLabel('Duración de la grabación')).toHaveText('00:00');
  await expect(modal.getByRole('button',{name:kind==='voz'?'Grabar voz':'Grabar',exact:true})).toBeEnabled();
  await expect(modal.locator('audio')).toHaveCount(0);
  await expect(page.locator('.timeline-event')).toHaveCount(0);
 }
});
