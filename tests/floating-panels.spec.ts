import {expect,test,type Locator,type Page} from '@playwright/test';
import {newEvent,newProject,ticks} from '../lib/editor/project';
import {defaultEffect} from '../lib/editor/effects';

async function drag(page:Page,x:number,y:number,dx:number,dy:number){
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+dx,y+dy,{steps:8});
  await page.mouse.up();
}

async function exercise(page:Page,panel:Locator,title:Locator){
  await expect(panel).toBeVisible();
  const rect=(await panel.boundingBox())!;
  const handle=(await title.boundingBox())!;
  const dx=rect.x>100?-55:40;
  await drag(page,handle.x+80,handle.y+12,dx,-24);
  const moved=(await panel.boundingBox())!;
  expect(Math.abs(moved.x-rect.x-dx)).toBeLessThan(3);
  await drag(page,moved.x+moved.width-9,moved.y+moved.height-9,-38,-45);
  const resized=(await panel.boundingBox())!;
  expect(resized.width).toBeLessThan(moved.width-20);
  expect(resized.height).toBeLessThan(moved.height-20);
}

test('mover, redimensionar y editar detrás de propiedades',async({page})=>{
  await page.goto('/?bienvenida=no');
  await page.getByRole('button',{name:/^Propiedades del proyecto/}).first().click();
  const panel=page.locator('.editor-dialog');
  await exercise(page,panel,panel.locator('[data-slot=dialog-title]'));
  await page.locator('.add-track button').last().click();
  await expect(page.locator('.track-header')).toHaveCount(4);
  await expect(panel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
});

test('cuentagotas en el monitor principal con ventana flotante',async({page},info)=>{
  await page.setViewportSize({width:1440,height:900});
  const p=newProject(),clip=newEvent(p.tracks[0].id,'color');
  clip.name='Fondo';clip.duration=ticks(30);clip.color='#226688';
  clip.effects=[defaultEffect('chromaKey','key')];p.events.push(clip);
  await page.goto('/?bienvenida=no');
  await page.locator('input[type=file][accept*=".sinaloapro"]').setInputFiles({
    name:'Fondo.sinaloapro',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p)),
  });
  await page.getByRole('button',{name:'Editar efectos de Fondo',exact:true}).click();
  const panel=page.locator('.fx-floating');
  await exercise(page,panel,page.locator('.fx-handle'));
  const input=page.getByLabel('Ir a timecode');
  await input.fill('2');
  await input.press('Enter');
  await expect(page.locator('.big-timecode')).toHaveText('00:00:02:00');
  await page.getByRole('button',{name:'Cuentagotas',exact:true}).click();
  const monitor=page.getByLabel('Composición del proyecto');
  await monitor.hover();
  await expect(page.locator('.monitor-frame .chroma-readout')).toHaveText('#226688');
  await page.screenshot({path:info.outputPath('monitor.png')});
  await monitor.click();
  await expect(page.getByLabel('Color: Clave cromática')).toHaveValue('#226688');
  await expect(panel).toBeVisible();
  await expect(page.locator('.monitor-picking')).toHaveCount(0);
});

test('el inicio permite mover y redimensionar la biblioteca',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/');
  await page.getByRole('button',{name:'Cerrar la bienvenida'}).click();
  await exercise(page,page.locator('.project-hub-panel'),page.locator('.hub-header'));
  await page.locator('.add-track button').last().click();
  await expect(page.locator('.track-header')).toHaveCount(4);
});

test('los grabadores dejan usar la línea de tiempo',async({page})=>{
  await page.setViewportSize({width:1600,height:950});
  await page.goto('/?bienvenida=no');
  for(const name of ['Grabar voz','Grabar pantalla']){
    await page.getByRole('button',{name,exact:true}).click();
    const panel=page.locator('.voice-recorder');
    await exercise(page,panel,panel.locator('[data-slot=dialog-title]'));
    await page.locator('.add-track button').first().click();
    await expect(panel).toBeVisible();
    await panel.locator('[data-slot=dialog-close]').click();
    await expect(panel).toHaveCount(0);
  }
  await expect(page.locator('.track-header')).toHaveCount(5);
});

test('mover y redimensionar el estudio de renderizado',async({page})=>{
  await page.setViewportSize({width:1600,height:950});
  await page.goto('/?bienvenida=no');
  await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/cuadro.png');
  await page.locator('.media-item').dblclick();
  await page.locator('.render-button').click();
  await exercise(page,page.locator('.editor-dialog'),page.locator('.render-hero'));
  await page.locator('.add-track button').first().click();
  await expect(page.locator('.render-studio')).toBeVisible();
});

test('la geometría se conserva al cerrar, reiniciar, cambiar resolución y restablecer',async({page,context})=>{
  const size={width:1440,height:900};
  await page.setViewportSize(size);
  await page.goto('/?bienvenida=no');
  const open=async(p:Page)=>{
    await p.getByRole('button',{name:/^Propiedades del proyecto/}).first().click();
    const panel=p.locator('[data-window="project"]');
    await expect(panel).toBeVisible();
    return panel;
  };
  const panel=await open(page);
  const original=await panel.boundingBox();
  await exercise(page,panel,panel.locator('[data-slot=dialog-title]'));
  const frame=await panel.boundingBox();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  expect(await (await open(page)).boundingBox()).toEqual(frame);
  await page.close();
  const next=await context.newPage();
  await next.setViewportSize(size);
  await next.goto('/?bienvenida=no');
  const reopened=await open(next);
  expect(await reopened.boundingBox()).toEqual(frame);
  await next.setViewportSize({width:960,height:640});
  await expect(reopened).toBeInViewport({ratio:.99});
  await next.setViewportSize(size);
  await expect.poll(()=>reopened.boundingBox()).toEqual(frame);
  await reopened.locator('[data-slot=dialog-title]').dblclick();
  await next.keyboard.press('Escape');
  await expect(reopened).toHaveCount(0);
  expect(await (await open(next)).boundingBox()).toEqual(original);
});

test('voz y pantalla conservan posiciones distintas',async({page})=>{
  await page.setViewportSize({width:1600,height:950});
  await page.goto('/?bienvenida=no');
  const frames=[];
  for(const name of ['Grabar voz','Grabar pantalla']){
    await page.getByRole('button',{name,exact:true}).click();
    const panel=page.locator('.voice-recorder');
    await exercise(page,panel,panel.locator('[data-slot=dialog-title]'));
    frames.push(await panel.boundingBox());
    await panel.locator('[data-slot=dialog-close]').click();
    await expect(panel).toHaveCount(0);
  }
  await page.reload();
  for(const [i,name] of ['Grabar voz','Grabar pantalla'].entries()){
    await page.getByRole('button',{name,exact:true}).click();
    const panel=page.locator('.voice-recorder');
    await expect(panel).toBeVisible();
    expect(await panel.boundingBox()).toEqual(frames[i]);
    await panel.locator('[data-slot=dialog-close]').click();
    await expect(panel).toHaveCount(0);
  }
});

test('reiniciar el navegador conserva la ventana de efectos',async({playwright,baseURL},info)=>{
  test.setTimeout(45000);
  const dir=info.outputPath('perfil');
  const open=async()=>playwright.chromium.launchPersistentContext(dir,{
    channel:'msedge',headless:true,viewport:{width:1440,height:900},
  });
  const project=newProject();
  const clip=newEvent(project.tracks[0].id,'color');
  clip.name='Fondo';clip.effects=[defaultEffect('chromaKey','key')];
  project.events.push(clip);
  async function show(page:Page){
    await page.goto(baseURL+'/?bienvenida=no');
    await page.locator('input[type=file][accept*=".sinaloapro"]').setInputFiles({
      name:'Prueba.sinaloapro',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project)),
    });
    await page.getByRole('button',{name:'Editar efectos de Fondo',exact:true}).click();
    const panel=page.locator('.fx-floating');
    await expect(panel).toBeVisible();
    return panel;
  }
  const browser=await open();
  let saved;
  try{
    const page=browser.pages()[0];
    const panel=await show(page);
    await exercise(page,panel,page.locator('.fx-handle'));
    saved=await panel.boundingBox();
  }finally{await browser.close();}
  const restart=await open();
  try{
    const panel=await show(restart.pages()[0]);
    expect(await panel.boundingBox()).toEqual(saved);
  }finally{await restart.close();}
});

test('Pan/Crop y movimiento de pista guardan marcos independientes',async({page})=>{
  await page.setViewportSize({width:1600,height:1000});
  await page.goto('/?bienvenida=no');
  await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/cuadro.png');
  await page.locator('.media-item').dblclick();
  const crop=page.locator('.ec-window');
  const motion=page.locator('.pan-crop-window');
  const openCrop=async()=>{
    await page.getByRole('button',{name:'Panoramización y recorte de cuadro.png'}).click();
    await expect(crop).toBeVisible();
  };
  const openMotion=async()=>{
    await page.getByRole('button',{name:/^Movimiento de pista ·/}).first().click();
    await expect(motion).toBeVisible();
  };
  await openCrop();
  await exercise(page,crop,page.locator('.ec-title'));
  const rect=await crop.boundingBox();
  await page.getByLabel('Cerrar Panoramización/Recorte').click();
  await openMotion();
  await exercise(page,motion,page.locator('.pan-crop-titlebar'));
  const trackRect=await motion.boundingBox();
  await page.locator('.pan-crop-close').click();
  await openCrop();
  expect(await crop.boundingBox()).toEqual(rect);
  await page.getByLabel('Cerrar Panoramización/Recorte').click();
  await openMotion();
  expect(await motion.boundingBox()).toEqual(trackRect);
});
