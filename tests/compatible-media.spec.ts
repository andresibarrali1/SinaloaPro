import {test,expect} from '@playwright/test';
test('unsupported decoder converts once and caches the compatible file',async({page})=>{
 await page.goto('/?bienvenida=no');
 await page.evaluate(async()=>{
  const load=(url:string):Promise<any>=>import(/* @vite-ignore */url);
  const {Input}=await load('/node_modules/.vite/deps/mediabunny.js');
  const original=Input.prototype.getPrimaryVideoTrack;let first=true;
  Input.prototype.getPrimaryVideoTrack=async function(...args:any[]){const track=await original.apply(this,args);if(track&&first){first=false;track.canDecode=async()=>false;}return track;};
  const w=window as any;w.conversions=0;
  w.sinaloaConvertMedia=async(file:File,status:any)=>{w.conversions++;status?.('Convirtiendo vídeo de prueba');return new File([file],'Video_A (compatible).mp4',{type:'video/mp4'});};
 });
 await page.locator('input[type=file][multiple]').first().setInputFiles('tests/fixtures/Video_A.mp4');
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('corte15-autosave-v1')||'{}').media?.length),{timeout:30000}).toBe(1);
 const result=await page.evaluate(async()=>{const p=JSON.parse(localStorage.getItem('corte15-autosave-v1')!);const {readFile}=await import('/lib/editor/storage.ts' as string);const file=await readFile(p.media[0].id);return {name:p.media[0].name,cached:file?.name,count:(window as any).conversions};});
 expect(result).toEqual({name:'Video_A (compatible).mp4',cached:'Video_A (compatible).mp4',count:1});
 await page.reload();await expect(page.locator('.media-item').filter({hasText:'Video_A (compatible).mp4'})).toBeVisible();
});
