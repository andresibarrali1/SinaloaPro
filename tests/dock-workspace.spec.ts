import {test,expect,type Locator,type Page} from '@playwright/test';

async function drag(page:Page,handle:Locator,x:number,y:number){
  const b=(await handle.boundingBox())!;
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
  await page.mouse.down();
  await page.mouse.move(x,y,{steps:9});
  await page.mouse.up();
}
test.beforeEach(async({page})=>{
  await page.goto('/?bienvenida=no');
  await expect(page.locator('.dock-head')).toHaveCount(4);
});
test('desprender, redimensionar, anclar y restablecer sin reemplazar el lienzo',async({page},info)=>{
  const preview=page.locator('[data-panel=preview]');
  const media=page.locator('[data-panel=media]');
  const rect=(await media.boundingBox())!;
  const canvas=await preview.locator('canvas').first().elementHandle();
  await page.screenshot({path:info.outputPath('initial.png')});
  await drag(page,preview.locator('.dock-grip'),rect.x+rect.width/2,rect.y+rect.height/2);
  await expect(preview).toHaveAttribute('data-floating','true');
  const box=(await preview.boundingBox())!;
  await drag(page,preview.locator('.dock-corner'),box.x+box.width-90,box.y+box.height-68);
  expect((await preview.boundingBox())!.width).toBeLessThan(box.width-50);
  await page.screenshot({path:info.outputPath('floating.png')});
  const next=(await media.boundingBox())!;
  await drag(page,preview.locator('.dock-grip'),next.x+10,next.y+next.height/2);
  await expect(preview).toHaveAttribute('data-floating','false');
  expect((await preview.boundingBox())!.x).toBeLessThan((await media.boundingBox())!.x);
  expect(await canvas!.evaluate(el=>el.isConnected)).toBe(true);
  await page.reload();
  await expect(preview).toBeVisible();
  expect((await preview.boundingBox())!.x).toBeLessThan((await media.boundingBox())!.x);
  await page.getByRole('button',{name:'Configuración',exact:true}).click();
  await page.getByText('Restablecer interfaz',{exact:true}).click();
  expect((await preview.boundingBox())!.x).toBeGreaterThan((await media.boundingBox())!.x);
});
test('las pestañas se separan, persisten y vuelven al grupo de medios',async({page},info)=>{
  const effects=page.locator('[data-panel=effects]');
  const tab=page.getByRole('tab',{name:'Efectos de video',exact:true});
  const preview=(await page.locator('[data-panel=preview]').boundingBox())!;
  await drag(page,tab,preview.x+preview.width/2,preview.y+preview.height/2);
  await expect(effects).toHaveAttribute('data-floating','true');
  await expect(effects.locator('.catalog')).toBeVisible();
  await page.reload();
  await expect(effects).toHaveAttribute('data-floating','true');
  const timeline=(await page.locator('[data-panel=timeline]').boundingBox())!;
  await drag(page,effects.locator('.dock-grip'),timeline.x+timeline.width-15,timeline.y+timeline.height/2);
  await expect(effects).toHaveAttribute('data-floating','false');
  await page.screenshot({path:info.outputPath('docked.png')});
  await effects.getByRole('button',{name:'Reintegrar Efectos de video'}).click();
  await expect(tab).toHaveAttribute('aria-selected','true');
  await expect(effects).toHaveCount(0);
});
test('separador de medidores y panel de línea de tiempo',async({page})=>{
  const meters=page.locator('.meters');
  const b=(await meters.boundingBox())!;
  await drag(page,page.locator('.meters-splitter'),b.x-76,b.y+60);
  expect((await meters.boundingBox())!.width).toBeGreaterThan(b.width+60);
  await page.getByRole('button',{name:'Desprender Línea de tiempo'}).click();
  await expect(page.locator('[data-panel=timeline]')).toHaveAttribute('data-floating','true');
  await page.getByRole('button',{name:'Anclar Línea de tiempo'}).click();
  await expect(page.locator('[data-panel=timeline]')).toHaveAttribute('data-floating','false');
});
test('los cuatro paneles pueden flotar y el restablecimiento persiste',async({page})=>{
  await page.setViewportSize({width:1280,height:800});
  for(const name of ['Medios y recursos','Vista previa','Medidores','Línea de tiempo']){
    await page.getByRole('button',{name:'Desprender '+name,exact:true}).click();
  }
  await expect(page.locator('.dock-panel[data-floating=true]')).toHaveCount(4);
  await page.reload();
  await expect(page.locator('.dock-panel[data-floating=true]')).toHaveCount(4);
  await page.getByRole('button',{name:'Configuración',exact:true}).click();
  await page.getByText('Restablecer interfaz',{exact:true}).click();
  await page.reload();
  await expect(page.locator('.dock-panel[data-floating=false]')).toHaveCount(4);
  await expect(page.locator('.panel-tabs [role=tab]')).toHaveCount(7);
});
test('anclar una pestaña sobre la vista previa y devolverla al centro de Medios',async({page})=>{
  const preview=page.locator('[data-panel=preview]');
  const b=(await preview.boundingBox())!;
  const tab=page.getByRole('tab',{name:'Transiciones',exact:true});
  await drag(page,tab,b.x+b.width/2,b.y+8);
  const panel=page.locator('[data-panel=transitions]');
  await expect(panel).toHaveAttribute('data-floating','false');
  expect((await panel.boundingBox())!.y).toBeLessThan((await preview.boundingBox())!.y);
  const m=(await page.locator('[data-panel=media]').boundingBox())!;
  await drag(page,panel.locator('.dock-grip'),m.x+m.width/2,m.y+m.height/2);
  await expect(tab).toHaveAttribute('aria-selected','true');
});

test('ventana externa comparte el lienzo y vuelve al editor con su botón o al cerrarla',async({page},info)=>{
  const preview=page.locator('[data-panel=preview]');
  const original=await preview.locator('canvas').first().elementHandle();
  for(const button of [true,false]){
    const opened=page.waitForEvent('popup');
    await preview.getByRole('button',{name:'Abrir Vista previa en otra ventana'}).click();
    const popup=await opened;
    const panel=popup.locator('[data-panel=preview]');
    await expect(panel).toBeVisible();
    await expect(preview).toHaveCount(0);
    await popup.setViewportSize({width:850,height:540});
    await expect(panel).toHaveCSS('width','850px');
    await expect(panel.locator('canvas').first()).toBeVisible();
    if(button){
      await popup.screenshot({path:info.outputPath('external.png')});
      const guides=popup.getByRole('button',{name:'Guías e imán'});
      const old=await guides.getAttribute('aria-pressed');
      await guides.click();
      await expect(guides).not.toHaveAttribute('aria-pressed',old!);
      await popup.getByText('Volver al editor').click();
    }else await popup.close();
    await expect(preview).toBeVisible();
    expect(await original!.evaluate(node=>node.isConnected&&node.ownerDocument===document)).toBe(true);
    await expect.poll(()=>popup.isClosed()).toBe(true);
  }
});
test('ventanas externas simultáneas y recuperación desde Ver',async({page})=>{
  const popups:Page[]=[];
  for(const name of ['Medios y recursos','Línea de tiempo','Medidores']){
    const popup=page.waitForEvent('popup');
    await page.getByRole('button',{name:'Abrir '+name+' en otra ventana'}).click();
    popups.push(await popup);
  }
  await popups[0].getByRole('tab',{name:'Transiciones'}).click();
  await expect(popups[0].locator('.catalog').filter({hasText:'Transiciones'}).first()).toBeVisible();
  await expect(popups[1].locator('.timeline-scroll')).toBeVisible();
  await expect(popups[2].locator('.meter-scale')).toBeVisible();
  await page.getByRole('button',{name:'Ver',exact:true}).click();
  await page.getByText('Recuperar paneles externos',{exact:true}).click();
  await expect(page.locator('.dock-head')).toHaveCount(4);
  await expect.poll(()=>popups.every(p=>p.isClosed())).toBe(true);
  await expect(page.getByRole('tab',{name:'Transiciones'})).toHaveAttribute('aria-selected','true');
});
test('si se bloquean las ventanas emergentes el panel se conserva',async({page})=>{
  await page.evaluate(()=>{window.open=()=>null;});
  await page.getByRole('button',{name:'Abrir Vista previa en otra ventana'}).click();
  await expect(page.getByText(/Permite las ventanas emergentes/)).toBeVisible();
  await expect(page.locator('[data-panel=preview]')).toBeVisible();
});

test('arrastrar fuera del editor abre una ventana independiente',async({page})=>{
  const grab=page.locator('[data-panel=preview] .dock-grip');
  const opened=page.waitForEvent('popup',{timeout:5000});
  await drag(page,grab,page.viewportSize()!.width+80,160);
  const popup=await opened;
  await expect(popup.locator('[data-panel=preview]')).toBeVisible();
  await popup.close();
  await expect(grab).toBeVisible();
});
test('abrir solo la pestaña de efectos y restablecer la interfaz',async({page})=>{
  const tab=page.getByRole('tab',{name:'Efectos de video',exact:true});
  await tab.click();
  const opened=page.waitForEvent('popup');
  await page.getByRole('button',{name:'Abrir Efectos de video en otra ventana'}).click();
  const popup=await opened;
  await expect(popup.locator('[data-panel=effects] .catalog')).toBeVisible();
  await expect(page.locator('[data-panel=media]')).toBeVisible();
  await page.getByRole('button',{name:'Configuración',exact:true}).click();
  await page.getByText('Restablecer interfaz',{exact:true}).click();
  await expect.poll(()=>popup.isClosed()).toBe(true);
  await expect(tab).toBeVisible();
  await expect(page.locator('.dock-head')).toHaveCount(4);
});

test('restaura las ventanas abiertas y respeta el cierre individual',async({page})=>{
  const old:Page[]=[];
  for(const name of ['Vista previa','Medidores']){
    const opening=page.waitForEvent('popup');
    await page.getByRole('button',{name:'Abrir '+name+' en otra ventana'}).click();
    old.push(await opening);
  }
  await old[0].setViewportSize({width:730,height:490});
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sinaloa-window-v1:panel-preview')!).width)).toBe(730);
  const restored:Page[]=[];
  page.on('popup',child=>restored.push(child));
  await page.reload();
  await expect.poll(()=>restored.length).toBe(2);
  await expect.poll(()=>old.every(w=>w.isClosed())).toBe(true);
  await expect(page.locator('.dock-panel')).toHaveCount(2);
  await restored[0].close();
  await expect(page.locator('.dock-panel')).toHaveCount(3);
  await page.reload();
  await expect.poll(()=>restored.length).toBe(3);
  await expect(page.locator('.dock-panel')).toHaveCount(3);
  await page.getByRole('button',{name:'Configuración',exact:true}).click();
  await page.getByText('Restablecer interfaz',{exact:true}).click();
  await page.reload();
  await expect(page.locator('.dock-panel')).toHaveCount(4);
  expect(await page.evaluate(()=>localStorage.getItem('sinaloa-external-panels-v1'))).toBe('[]');
});
test('recupera los paneles pendientes si se bloquean las ventanas al arrancar',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('sinaloa-external-panels-v1','["preview","otro","preview"]');
    const open=window.open.bind(window);
    window.open=(...args)=>{window.open=open;return null;};
  });
  await page.reload();
  await page.getByRole('button',{name:'Restaurar paneles (1)'}).click();
  await expect(page.locator('[data-panel=preview]')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Restaurar paneles (1)'})).toHaveCount(0);
});

async function spaces(page:Page){
  await page.getByRole('button',{name:'Configuración',exact:true}).click();
  await page.getByText('Espacios de trabajo',{exact:true}).click();
  const dialog=page.locator('[data-window=workspaces]');
  await expect(dialog).toBeVisible();
  return dialog;
}
test('espacios con nombre conservan sus paneles y tamaños de manera independiente',async({page},info)=>{
  const opening=page.waitForEvent('popup');
  await page.getByRole('button',{name:'Abrir Vista previa en otra ventana'}).click();
  const preview=await opening;
  await preview.setViewportSize({width:743,height:416});
  await page.getByRole('button',{name:'Desprender Medidores'}).click();
  let dialog=await spaces(page);
  const save=async(name:string)=>{
    await dialog.locator('input').fill(name);
    await dialog.getByRole('button',{name:'Guardar',exact:true}).click();
    await expect(dialog.getByRole('status')).toContainText('guardado');
  };
  await save('Montaje');
  await dialog.locator('input').fill(' MONTAJE ');
  await dialog.getByRole('button',{name:'Guardar',exact:true}).click();
  await expect(dialog.getByRole('alert')).toContainText('ya existe');
  await page.keyboard.press('Escape');
  await preview.close();
  await expect(page.locator('[data-panel=preview]')).toBeVisible();
  await page.getByRole('button',{name:'Anclar Medidores'}).click();
  await page.getByRole('tab',{name:'Transiciones'}).click();
  dialog=await spaces(page);
  await save('Un monitor');
  await dialog.screenshot({path:info.outputPath('spaces.png')});
  await page.reload();
  dialog=await spaces(page);
  const reopened=page.waitForEvent('popup');
  await dialog.getByRole('article',{name:'Montaje'}).getByText('Aplicar').click();
  const restored=await reopened;
  await expect(restored.locator('[data-panel=preview]')).toBeVisible();
  await expect(page.locator('[data-panel=meters]')).toHaveAttribute('data-floating','true');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('sinaloa-workspaces-v1')!)[1].external[0].frame.width)).toBe(743);
  dialog=await spaces(page);
  await dialog.getByRole('article',{name:'Un monitor'}).getByText('Aplicar').click();
  await expect.poll(()=>restored.isClosed()).toBe(true);
  await expect(page.getByRole('tab',{name:'Transiciones'})).toHaveAttribute('aria-selected','true');
  await expect(page.locator('[data-panel=meters]')).toHaveAttribute('data-floating','false');
});
test('renombrar, actualizar y eliminar un espacio requiere acciones explícitas',async({page})=>{
  const dialog=await spaces(page);
  await dialog.locator('input').fill('Corte');
  await dialog.getByText('Guardar',{exact:true}).click();
  await dialog.getByLabel('Renombrar Corte').click();
  await dialog.locator('input').fill('Mezcla');
  await dialog.getByText('Guardar nombre',{exact:true}).click();
  await dialog.getByLabel('Actualizar Mezcla').click();
  await dialog.getByText('Actualizar',{exact:true}).click();
  await expect(dialog.getByRole('status')).toContainText('actualizado');
  await dialog.getByLabel('Eliminar Mezcla').click();
  await dialog.getByText('Cancelar',{exact:true}).click();
  await dialog.getByLabel('Eliminar Mezcla').click();
  await dialog.getByText('Eliminar',{exact:true}).click();
  await expect(dialog.getByRole('article')).toHaveCount(0);
});
