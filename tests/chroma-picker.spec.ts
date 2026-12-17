import {createRequire} from 'node:module';
import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {newProject,newEvent,ticks} from '../lib/editor/project';
import {defaultEffect} from '../lib/editor/effects';

test('la clave toma el color del clip antes de quitarlo y revela la pista inferior',async({page},info)=>{
  const project=newProject();
  project.width=320; project.height=180;
  const clip=newEvent(project.tracks[0].id,'color');
  const bg=newEvent(project.tracks[1].id,'color');
  clip.name='Primer plano';
  clip.color='#e23b15';
  bg.color='#2244aa';
  clip.effects=[defaultEffect('invert','invertir')];
  clip.duration=bg.duration=ticks(.5);
  project.events.push(clip,bg);
  await page.goto('/?bienvenida=no');
  await page.locator('input[type=file][accept*=".sinaloapro"]').setInputFiles({
    name:'Clave.sinaloapro',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project)),
  });
  await page.locator('[data-event-id="'+clip.id+'"]').click();
  await page.getByRole('tab',{name:'Efectos de video',exact:true}).click();
  await page.getByRole('button',{name:'Clave cromática',exact:true}).click();
  const picker=page.getByRole('button',{name:'Cuentagotas',exact:true});
  const color=page.getByLabel('Color: Clave cromática');
  await expect(color).toHaveValue('#00ff00');
  await picker.click();
  const image=page.locator('.chroma-source');
  await expect(image).toBeVisible();
  await image.hover();
  await expect(page.locator('.chroma-readout')).toHaveText('#1DC4EA');
  await page.locator('.editor-dialog').screenshot({path:info.outputPath('cuentagotas.png')});
  await page.keyboard.press('Escape');
  await expect(picker).toBeVisible();
  await expect(color).toHaveValue('#00ff00');
  await picker.click();
  await image.click();
  await expect(color).toHaveValue('#1dc4ea');
  const output=page.getByLabel('Vista previa de los efectos');
  const pixel=()=>output.evaluate(el=>{
    const c=el as HTMLCanvasElement;
    return Array.from(c.getContext('2d')!.getImageData(c.width/2,c.height/2,1,1).data);
  });
  await expect.poll(pixel).toEqual([34,68,170,255]);
  await picker.click();
  await image.hover();
  await expect(page.locator('.chroma-readout')).toHaveText('#1DC4EA');
  await image.click();
  await page.getByRole('button',{name:'Rojo',exact:true}).click();
  await expect(color).toHaveValue('#ff0000');
  await expect.poll(pixel).toEqual([29,196,234,255]);
  if(info.project.name==='web'){
    await picker.click();
    await image.click();
    await page.keyboard.press('Escape');
    await page.locator('.editor-dialog').waitFor({state:'detached'});
    await page.locator('.render-button').click();
    const download=page.waitForEvent('download',{timeout:12000});
    await page.getByRole('button',{name:'Renderizar y descargar'}).click();
    const file=await download;
    const frame=execFileSync(createRequire(import.meta.url)('@ffmpeg-installer/ffmpeg').path,[
      '-loglevel','error','-i',(await file.path())!,'-frames:v','1','-vf','crop=2:2','-pix_fmt','rgb24','-f','rawvideo','-',
    ]);
    console.log('RGB exportado',Array.from(frame.subarray(0,3)));
    for(const [i,channel] of [34,68,170].entries())expect(Math.abs(frame[i]-channel)).toBeLessThan(8);
  }
});
