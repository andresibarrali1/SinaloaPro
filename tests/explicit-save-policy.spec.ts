import {test,expect} from '@playwright/test';
import {voiceWav} from '../lib/editor/voice-preset';
const bytes=Buffer.from(voiceWav([new Float32Array(4800).fill(.05)],48000));
test('solo Guardar crea una entrada; cerrar sin guardar elimina solo medios temporales',async({page})=>{
 await page.addInitScript(()=>{const w=window as any;w.closeCount=0;w.__TAURI__={core:{invoke:async(cmd:string)=>{if(cmd==='close_editor')w.closeCount++;}},event:{listen:async(name:string,cb:any)=>{if(name==='sinaloa-close-requested')w.requestClose=cb;return()=>{};}}};});
 await page.goto('/?bienvenida=no');
 const saved=()=>page.evaluate(async()=>{const m=await import('/lib/editor/project-library.ts' as string);return m.listSavedProjects();});
 const importFile=async(name:string)=>{await page.locator('input[type=file][multiple]').setInputFiles({name,mimeType:'audio/wav',buffer:bytes});await expect(page.locator('.media-item').filter({hasText:name})).toHaveCount(1);};
 await importFile('guardado.wav');
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('corte15-autosave-v1')||'{}').media?.length)).toBe(1);
 await page.waitForTimeout(1500);expect(await saved()).toHaveLength(0);
 const download=page.waitForEvent('download');await page.keyboard.press('Control+s');await download;await expect.poll(async()=>(await saved()).length).toBe(1);
 const originalId=await page.evaluate(()=>JSON.parse(localStorage.getItem('corte15-autosave-v1')!).media[0].id);
 await importFile('temporal.wav');await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('corte15-autosave-v1')||'{}').media?.length)).toBe(2);
 const temporaryId=await page.evaluate(()=>JSON.parse(localStorage.getItem('corte15-autosave-v1')!).media[1].id);
 await page.waitForTimeout(1500);expect((await saved())[0].mediaCount).toBe(1);
 await page.evaluate(()=>(window as any).requestClose());await page.getByRole('button',{name:'Cerrar sin guardar',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>(window as any).closeCount)).toBe(1);
 await expect.poll(()=>page.evaluate(async id=>{const {readFile}=await import('/lib/editor/storage.ts' as string);return !!await readFile(id);},temporaryId)).toBe(false);
 expect(await page.evaluate(async id=>{const {readFile}=await import('/lib/editor/storage.ts' as string);return !!await readFile(id);},originalId)).toBe(true);
 expect(await page.evaluate(()=>localStorage.getItem('corte15-autosave-v1'))).toBeNull();expect((await saved())[0].mediaCount).toBe(1);
});
test('la limpieza conserva medios de otras ventanas y de una recuperación inesperada',async({page})=>{
 await page.goto('/?bienvenida=no');
 const result=await page.evaluate(async()=>{
  const {storeFile,clearTemporaryMedia,readFile}=await import('/lib/editor/storage.ts' as string);const {newProject}=await import('/lib/editor/project.ts' as string);
  await storeFile('other',new File(['audio'],'a.wav'));await storeFile('own',new File(['audio'],'b.wav'));await storeFile('unused',new File(['audio'],'c.wav'));
  const p=newProject();p.media=[{id:'other',name:'a.wav',kind:'audio',size:5,modified:0,duration:4800,width:0,height:0,mime:'audio/wav',hasAudio:true}];
  localStorage.setItem('corte15-autosave-v1:window:other',JSON.stringify(p));p.media[0]={...p.media[0],id:'own'};localStorage.setItem('corte15-autosave-v1',JSON.stringify(p));
  await clearTemporaryMedia();localStorage.removeItem('corte15-autosave-v1');await clearTemporaryMedia();return {other:!!await readFile('other'),own:!!await readFile('own'),unused:!!await readFile('unused')};
 });expect(result).toEqual({other:true,own:false,unused:false});
});
