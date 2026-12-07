import {test,expect} from '@playwright/test';
test('generator opens directly, edits actual content and reopens from the timeline',async({page})=>{
 await page.goto('/?bienvenida=no');await page.getByRole('button',{name:'Insertar',exact:true}).click();await page.getByRole('menuitem',{name:'Color sólido→',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Generador de medios',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Usar color #e11d48',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('corte15-autosave-v1')||'{}').events?.[0]?.color)).toBe('#e11d48');
 await page.getByLabel('Tipo de generador',{exact:true}).selectOption('gradient');
 await expect(page.getByLabel('Segundo color',{exact:false}).first()).toBeVisible();
 await page.getByLabel('Dirección del degradado (°)',{exact:true}).fill('90');await page.getByLabel('Dirección del degradado (°)',{exact:true}).press('Tab');
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('corte15-autosave-v1')||'{}').events?.[0]?.generator?.angle)).toBe(90);
 await page.screenshot({path:'sinaloa-tauri/evidence/generator-editor.png'});
 await page.getByRole('button',{name:'Listo',exact:true}).click();await expect(page.getByRole('heading',{name:'Generador de medios',exact:true})).not.toBeVisible();
 await page.locator('.timeline-event').first().dblclick();await expect(page.getByRole('heading',{name:'Generador de medios',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Listo',exact:true}).click();
 const lane=page.locator('.track-lane').first();await lane.evaluate(el=>{const r=el.getBoundingClientRect(),dataTransfer=new DataTransfer();dataTransfer.setData('application/sinaloapro-generator','checkerboard');el.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer,clientX:r.left+300,clientY:r.top+20}));});
 await expect(page.getByRole('heading',{name:'Generador de medios',exact:true})).toBeVisible();await expect(page.getByLabel('Tamaño de los cuadros (px)',{exact:true})).toBeVisible();
});
