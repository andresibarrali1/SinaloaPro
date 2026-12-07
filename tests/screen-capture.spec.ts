import {test,expect} from '@playwright/test';
test('capture button imports a persistent PNG and cancellation adds nothing',async({page})=>{
 await page.goto('/?bienvenida=no');
 await page.evaluate(()=>{const w=window as any;w.cancelCapture=false;w.__TAURI__={core:{invoke:async(cmd:string)=>{if(cmd!=='capture_region')return;if(w.cancelCapture)return null;const c=document.createElement('canvas');c.width=100;c.height=80;c.getContext('2d')!.fillRect(0,0,100,80);const b=await new Promise<Blob>(resolve=>c.toBlob(b=>resolve(b!)));return Array.from(new Uint8Array(await b.arrayBuffer()));}}};});
 await page.getByRole('button',{name:'Capturar región',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('corte15-autosave-v1')||'{}').media?.length)).toBe(1);
 const info=await page.evaluate(async()=>{const p=JSON.parse(localStorage.getItem('corte15-autosave-v1')!);const {readFile}=await import('/lib/editor/storage.ts' as string);const m=p.media[0],f=await readFile(m.id);return {w:m.width,h:m.height,kind:m.kind,saved:!!f,events:p.events.length};});
 expect(info).toEqual({w:100,h:80,kind:'image',saved:true,events:0});
 await page.evaluate(()=>(window as any).cancelCapture=true);await page.getByRole('button',{name:'Capturar región',exact:true}).click();await expect(page.getByText('Captura cancelada.',{exact:true})).toBeVisible();
 await expect(page.locator('.media-item')).toHaveCount(1);
 await page.reload();await expect(page.locator('.media-item')).toHaveCount(1);await expect(page.locator('.media-item.missing')).toHaveCount(0);
});

test('web screen capture lets the user crop a shared frame',async({page})=>{
 await page.goto('/?bienvenida=no');
 await page.evaluate(()=>{const c=document.createElement('canvas');c.width=400;c.height=300;const ctx=c.getContext('2d')!;ctx.fillStyle='#00aaff';ctx.fillRect(0,0,400,300);Object.defineProperty(navigator.mediaDevices,'getDisplayMedia',{configurable:true,value:async()=>{const stream=c.captureStream(5);const timer=setInterval(()=>ctx.fillRect(0,0,400,300),50);stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(timer));return stream;}});});
 await page.getByRole('button',{name:'Capturar región',exact:true}).click();
 const canvas=page.getByLabel('Seleccionar región de captura');await expect(canvas).toBeVisible();await expect(page.getByRole('button',{name:'Añadir captura',exact:true})).toBeDisabled();
 await expect.poll(()=>canvas.evaluate(el=>(el as HTMLCanvasElement).width)).toBe(400);
 const r=(await canvas.boundingBox())!;await page.mouse.move(r.x+r.width*.1,r.y+r.height*.1);await page.mouse.down();await page.mouse.move(r.x+r.width*.6,r.y+r.height*.6,{steps:5});await page.mouse.up();
 const selectedWidth=Number((await page.locator('.screen-capture-dialog .dialog-actions>span').innerText()).split(' × ')[0]);expect(selectedWidth).toBeGreaterThan(180);await page.getByRole('button',{name:'Añadir captura',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('corte15-autosave-v1')||'{}').media?.[0]?.width)).toBe(selectedWidth);
 await expect(page.getByRole('heading',{name:'Capturar una zona'})).not.toBeVisible();
});


