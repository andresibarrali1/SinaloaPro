import {test,expect} from '@playwright/test';
import {newProject,newEvent} from '../lib/editor/project';

test('una sola barra horizontal desplaza la línea de tiempo',async({page},info)=>{
  await page.goto('/?bienvenida=no');
  const tracks=page.locator('.timeline-scroll');
  const bar=page.locator('.timeline-scrollbar');
  await expect(bar).toBeVisible();
  await expect(bar.locator('input')).toBeEnabled();
  const height=await tracks.evaluate(el=>(el as HTMLElement).offsetHeight-el.clientHeight-el.clientTop*2);
  expect(height).toBeLessThanOrEqual(1);
  await bar.getByRole('button',{name:/derecha/}).click();
  await expect.poll(()=>tracks.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
  await page.locator('.timeline-viewport').screenshot({path:info.outputPath('timeline.png')});
  await bar.getByRole('button',{name:/izquierda/}).click();
  await expect.poll(()=>tracks.evaluate(el=>el.scrollLeft)).toBe(0);
});

test('galería premium con estilos persistentes y transiciones animadas',async({page},info)=>{
  await page.goto('/?bienvenida=no');
  const generate=page.getByRole('button',{name:'Generar subtítulos'}).first();
  await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/Audio.wav');
  await page.locator('.media-item').first().dblclick();
  await generate.click();
  const gallery=page.locator('.studio-captions');
  await expect(gallery.locator('canvas')).toHaveCount(6);
  const lime=gallery.getByRole('button',{name:'Limón eléctrico'});
  await lime.click();
  await expect(lime).toHaveAttribute('aria-pressed','true');
  await page.mouse.move(1,1);
  await page.screenshot({path:info.outputPath('premium.png')});
  await expect(gallery.locator('[data-error]')).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>localStorage.getItem('corte15-autosave-v1'))).toContain('Audio.wav');
  await page.reload();
  await generate.click();
  await expect(lime).toHaveAttribute('aria-pressed','true');
  await page.reload();
  await page.getByRole('tab',{name:'Transiciones'}).click();
  const wave=page.getByRole('button',{name:'Ola de seda'});
  await wave.hover();
  await expect(wave.locator('canvas')).toBeVisible();
  await expect(wave.locator('[data-error]')).toHaveCount(0);
});

test('guías de la vista previa atraen, liberan y recuerdan el interruptor',async ({page},info)=>{
  const project=newProject();
  const clip=newEvent(project.tracks[0].id,'color');
  clip.transform.scale=.25;
  clip.transform.x=-.2;
  project.events.push(clip);
  await page.goto('/?bienvenida=no');
  await page.locator('input[type=file][accept*=".sinaloapro"]').setInputFiles({
    name:'Guias.sinaloapro',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project)),
  });
  await page.locator('[data-event-id="'+clip.id+'"]').click();
  const button=page.locator('.guide-toggle');
  await expect(button).toHaveAttribute('aria-pressed','true');
  const center=async(selector:string)=>{
    const rect=(await page.locator(selector).boundingBox())!;
    return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};
  };
  const frame=await center('.monitor-frame'), box=await center('.preview-box');
  await page.mouse.move(box.x,box.y);
  await page.mouse.down();
  await page.mouse.move(frame.x-11,frame.y+9);
  await expect(page.locator('.preview-guides [data-center=true][data-snap=true]')).toHaveCount(2);
  await page.mouse.move(frame.x+18,frame.y+9);
  await page.screenshot({path:info.outputPath('guias.png')});
  expect(Math.abs((await center('.preview-box')).x-frame.x)).toBeLessThan(1);
  await page.mouse.move(frame.x+28,frame.y);
  await expect(page.locator('.preview-guides .x[data-center=true][data-snap=true]')).toHaveCount(0);
  await page.mouse.move(frame.x,frame.y);
  await page.mouse.up();
  await button.click();
  await expect(page.locator('.preview-guides')).toHaveCount(0);
  await page.mouse.move(frame.x,frame.y);
  await page.mouse.down();
  await page.mouse.move(frame.x+9,frame.y);
  await page.mouse.up();
  expect(Math.abs((await center('.preview-box')).x-frame.x-9)).toBeLessThan(1);
  await page.reload();
  await expect(button).toHaveAttribute('aria-pressed','false');
});

test('barras visibles y pistas alineadas al redimensionar', async ({page}) => {
  await page.goto('/?bienvenida=no');
  await expect(page.locator('.ruler')).toBeVisible();
  for (const [width,height] of [[960,640],[1280,800],[1366,768],[1920,1080]]) {
    await page.setViewportSize({width,height});
    await expect(page.locator('.statusbar')).toBeInViewport({ratio:0.99});
    const clipped=await page.locator('.toolbar,.panel-toolbar,.panel-tabs,.preview-transport,.vegas-toolbar,.bottom-toolbar')
      .evaluateAll(bars=>bars.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className));
    expect(clipped, String(width)).toEqual([]);
    const header=await page.locator('.track-header').first().boundingBox();
    const lane=await page.locator('.track-lane').first().boundingBox();
    expect(Math.abs(header!.y-lane!.y)).toBeLessThan(1);
    await expect(page.getByRole('tab',{name:'Medios de proyecto'})).toBeInViewport({ratio:.95});
  }
});

test('filtros, inserción y desplazamiento al código de tiempo',async ({page})=>{
  await page.goto('/?bienvenida=no');
  await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/cuadro.png');
  await expect(page.locator('.media-item')).toHaveCount(1);
  await page.getByLabel('Buscar medios').fill('sin-coincidencias');
  await page.getByRole('button',{name:'Mostrar todos los medios'}).click();
  await page.locator('.media-item').dblclick();
  await expect(page.locator('.timeline-event')).toHaveCount(1);
  const time=page.getByLabel('Ir a timecode');
  await time.fill('1');
  await time.press('Enter');
  await expect(page.locator('.big-timecode')).toHaveText('00:00:01:00');
  await page.locator('.toolbar').getByRole('button',{name:'Dividir (S)'}).click();
  await expect(page.locator('.timeline-event')).toHaveCount(2);
});
