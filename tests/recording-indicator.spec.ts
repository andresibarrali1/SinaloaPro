import {test,expect,type Page} from '@playwright/test';
test.use({launchOptions:{args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}});
async function prepare(page:Page){
 await page.addInitScript(()=>{
  navigator.mediaDevices.getDisplayMedia=async()=>{
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;
   const ctx=canvas.getContext('2d')!;ctx.fillStyle='#285fa4';ctx.fillRect(0,0,640,360);
   const timer=setInterval(()=>ctx.fillRect(0,0,640,360),100);
   const stream=canvas.captureStream(10);
   stream.getVideoTracks()[0].getSettings=()=>({displaySurface:'monitor',width:640,height:360});
   stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(timer));return stream;
  };
 });
 await page.goto('/?bienvenida=no');await page.locator('.vegas-toolbar').waitFor();
 // Observe IPC delivery without requiring the native capture picker in browser tests.
 await page.evaluate(()=>{(window as any).iconStates=[];(window as any).__TAURI__={event:{listen:async(name:string,fn:Function)=>{
   if(name==='recording-control')(window as any).sendTask=fn;
   return ()=>{};
  }},core:{invoke:async(command:string,args:any)=>{
  if(command==='recording_tasks')(window as any).currentTask=args;
  if(command==='set_recording_indicator')(window as any).iconStates.push(args.state);
  if(command==='recording_cursor_position'){
   (window as any).positions=((window as any).positions??0)+1;
   return {x:120,y:90};
  }
  return command==='recording_monitors'?[{name:'Test',width:640,height:360,x:0,y:0}]:null;
 }}};});
}
async function start(page:Page,kind:'voz'|'pantalla'){
 await page.getByRole('button',{name:`Grabar ${kind}`,exact:true}).click();
 const dialog=page.getByRole('dialog');
 if(kind==='pantalla'){
  await dialog.getByRole('button',{name:'Elegir pantalla o ventana'}).click();
  const toggle=dialog.locator('.live-cursor-toggle');
  await toggle.click();await expect(toggle).toHaveAttribute('aria-pressed','true');
  await toggle.click();await expect(toggle).toHaveAttribute('aria-pressed','false');
 }
 await dialog.getByRole('button',{name:kind==='voz'?'Grabar voz':'Grabar',exact:true}).click();
 await expect(dialog.locator('button.voice-stop')).toBeVisible();
 return dialog;
}
async function indicator(page:Page,state:string){
 await expect(page.locator('.recording-brand')).toHaveAttribute('data-recording-state',state);
 await expect.poll(()=>page.evaluate(()=>(window as any).iconStates.at(-1))).toBe(state);
 if(state!=='idle')await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute('href',new RegExp(`sinaloa-${state}\\.png$`));
}
for(const kind of ['voz','pantalla'] as const)test(`logo reflects ${kind} recording, minimized pause/resume and stop`,async({page})=>{
 await prepare(page);
 const icons=await page.locator('link[rel="icon"]').evaluateAll(links=>links.map(el=>el.outerHTML));
 const dialog=await start(page,kind);
 await indicator(page,'recording');
 await dialog.getByRole('button',{name:'Minimizar grabador'}).click();
 const dock=page.getByRole('region',{name:new RegExp(`Grabación de ${kind} minimizada`)});
 await dock.getByRole('button',{name:'Pausar',exact:true}).click();await indicator(page,'paused');
 await dock.getByRole('button',{name:'Reanudar',exact:true}).click();await indicator(page,'recording');
 await dock.getByRole('button',{name:'Detener grabación'}).click();await indicator(page,'idle');
 expect(await page.locator('link[rel="icon"]').evaluateAll(links=>links.map(el=>el.outerHTML))).toEqual(icons);
 expect(await page.evaluate(()=>(window as any).iconStates)).toEqual(['recording','paused','recording','idle']);
});
test('one paused recorder does not hide another active recorder; discard restores the logo',async({page})=>{
 await prepare(page);
 const voice=await start(page,'voz');await voice.getByRole('button',{name:'Minimizar grabador'}).click();
 const voiceDock=page.getByRole('region',{name:'Grabación de voz minimizada'});
 await voiceDock.getByRole('button',{name:'Pausar',exact:true}).click();await indicator(page,'paused');
 // Move the floating controls away from the next recorder's bottom-right buttons.
 const mover=voiceDock.getByLabel('Mover grabación de voz');await mover.focus();
 for(let i=0;i<25;i++)await mover.press('Shift+ArrowLeft');
 const screen=await start(page,'pantalla');await indicator(page,'recording');
 await screen.locator('button.voice-stop').click();await indicator(page,'paused');
 await voiceDock.getByRole('button',{name:'Restaurar grabación de voz'}).click();
 const voiceDialog=page.getByRole('dialog').filter({hasText:'Estudio de voz'});
 await voiceDialog.getByRole('button',{name:'Cerrar',exact:true}).click();
 await voiceDialog.getByRole('button',{name:'Descartar grabación',exact:true}).click();
 await indicator(page,'idle');
});

for(const kind of ['voz','pantalla'] as const)test('taskbar controls minimized '+kind,async({page})=>{
 await prepare(page);
 const dialog=await start(page,kind);
 await dialog.getByRole('button',{name:'Minimizar grabador'}).click();
 const dock=page.getByRole('region',{name:new RegExp('Grabación de '+kind+' minimizada')});
 await expect(dock).toBeVisible();
 const send=async(action:string)=>page.evaluate(action=>{
  const host=window as any;
  host.sendTask({payload:[host.currentTask.id,action]});
 },action);
 await expect(dock.getByLabel('Duración de la grabación')).not.toHaveText('00:00');
 if(kind==='pantalla'){
  const button=dock.locator('.live-cursor-toggle');
  await expect(button).toHaveAttribute('aria-pressed','false');
  await button.click();
  await expect.poll(()=>page.evaluate(()=>(window as any).currentTask.follow)).toBe(true);
  await expect.poll(()=>page.evaluate(()=>(window as any).positions??0)).toBeGreaterThan(0);
  await send('unfollow');
  await expect(button).toHaveAttribute('aria-pressed','false');
  await send('follow');
  await expect(button).toHaveAttribute('aria-pressed','true');
  await indicator(page,'recording');
 }else await expect(dock.locator('.live-cursor-toggle')).toHaveCount(0);
 await send('pause');await indicator(page,'paused');
 await expect(dock.getByRole('button',{name:'Reanudar'})).toBeVisible();
 await send('resume');await indicator(page,'recording');
 await send('stop');await indicator(page,'idle');
 await expect(dock).toContainText('Toma lista');
 await expect(page.getByRole('dialog')).toHaveCount(0);
 expect(await page.evaluate(()=>(window as any).currentTask.active)).toBe(false);
});
