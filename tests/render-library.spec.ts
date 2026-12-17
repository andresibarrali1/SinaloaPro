import {expect,test} from '@playwright/test';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {newEvent,newProject,ticks} from '../lib/editor/project';

for(const [name,pattern] of [
 ['4K UHD fluido',/Video: h264.*3840x2160.*60 fps/],
 ['AAC musical',/Audio: aac/],
 ['Opus para web',/Audio: opus/],
 ['Estudio sin pérdida',/Audio: pcm_s16le/],
 ['Música de alta calidad',/Audio: mp3/],
] as const)test('archivo final de '+name,async({page},info)=>{
 const project=newProject();
 project.events.push(newEvent(project.tracks[0].id,'color',0,ticks(.2)));
 await page.goto('/?bienvenida=no');
 await page.locator('input[type=file][accept*=".sinaloapro"]').setInputFiles({
   name:'Render.sinaloapro',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project)),
 });
 await page.locator('.render-button').click();
 await page.getByLabel('Buscar plantillas').fill(name);
 await page.locator('.rl-options strong').first().click();
 const native=info.project.name==='tauri';
 if(native)await page.evaluate(()=>{
   const bytes:number[]=[];
   Object.assign(window,{__TAURI__:{core:{async invoke(cmd:string,args:{bytes:number[];position?:number;name:string}){
     if(cmd==='begin_render')return {name:args.name,token:'test'};
     if(cmd==='begin_download')return 'test';
     if(cmd==='download_chunk'){
       const pos=args.position??bytes.length;
       args.bytes.forEach((v,i)=>bytes[pos+i]=v);
     }
     if(cmd==='finish_download')Object.assign(window,{renderOutput:bytes});
   }}}});
 });
 const download=native?null:page.waitForEvent('download',{timeout:15000});
 await page.locator('.render-cta').click();
 const path=download?await (await download).path():info.outputPath('native.bin');
 if(native){
   const data=await page.waitForFunction(()=>(window as Window & {renderOutput?:number[]}).renderOutput);
   writeFileSync(path!,Buffer.from((await data.jsonValue())!));
 }
 const probe=spawnSync(createRequire(import.meta.url)('@ffmpeg-installer/ffmpeg').path,['-hide_banner','-i',path!],{encoding:'utf8'});
 expect(probe.stderr).toMatch(pattern);
 if(!name.startsWith('4K'))expect(probe.stderr).not.toContain('Video:');
});
test('seleccionar 4K, buscar audio y recordar favoritos',async({page},info)=>{
 await page.goto('/?bienvenida=no');
 await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/Video_A.mp4');
 await page.locator('.media-item').first().dblclick();
 const open=page.getByRole('button',{name:'Renderizar como…',exact:true});
 await open.click();
 const studio=page.locator('.render-studio');
 await expect(studio).toBeVisible();
 await page.screenshot({path:info.outputPath('studio.png')});
 await studio.locator('.rl-tabs').getByText('4K').click();
 await studio.getByRole('button',{name:/^4K UHD fluido/}).click();
 await expect(studio.getByLabel('Ancho',{exact:true})).toHaveValue('3840');
 await expect(studio.locator('.render-hero')).toContainText('60 fps');
 await studio.getByLabel('Buscar plantillas').fill('mp3 320');
 await studio.locator('.rl-star').click();
 await studio.locator('.rl-options strong').click();
 await expect(studio.locator('.render-frame-meta')).toHaveText('320 kbps');
 await expect(studio.locator('.render-dimensions')).toHaveCount(0);
 await page.keyboard.press('Escape');
 await open.click();
 await studio.locator('.rl-tabs').getByText('Favoritas').click();
 await expect(studio.locator('.rl-options')).toContainText('320 kbps');
 await studio.locator('.rl-tabs').getByText('Audio').click();
 await studio.getByText('Estudio sin pérdida').click();
 await expect(studio.locator('.render-file-preview')).toContainText('.wav');
 await page.setViewportSize({width:960,height:640});
 await page.screenshot({path:info.outputPath('small.png')});
 await expect(studio.locator('.render-cta')).toBeInViewport();
});
