import {test,expect} from '@playwright/test';
test('style sliders and numeric values update and persist the selected title',async({page})=>{
 await page.goto('/?bienvenida=no');await page.getByRole('button',{name:'Insertar',exact:true}).click();await page.getByRole('menuitem',{name:'Texto→',exact:true}).click();
 await page.getByRole('tab',{name:'Estilo',exact:true}).click();
 const width=page.getByRole('slider',{name:'Ajustar ancho del texto',exact:true});await width.focus();await width.press('Home');await width.press('ArrowRight');
 await expect(page.getByRole('spinbutton',{name:'Ancho del texto',exact:true})).toHaveValue('11');
 await page.getByRole('spinbutton',{name:'Grosor del contorno',exact:true}).fill('12');
 const shadow=page.locator('.text-style-card').filter({has:page.locator('summary strong',{hasText:/^Sombra$/})});await shadow.locator('summary').click();
 await page.getByRole('switch',{name:'Activar sombra',exact:true}).check();
 await page.getByRole('slider',{name:'Ajustar suavidad de la sombra',exact:true}).focus();await page.keyboard.press('End');
 const bg=page.locator('.text-style-card').filter({has:page.locator('summary strong',{hasText:/^Fondo del texto$/})});await bg.locator('summary').click();
 await page.getByRole('spinbutton',{name:'Opacidad del fondo',exact:true}).fill('65');
 await expect.poll(()=>page.evaluate(()=>{const e=JSON.parse(localStorage.getItem('corte15-autosave-v1')||'{}').events?.[0];return e?{wrap:e.wrap,outline:e.outlineWidth,shadow:e.shadow.enabled,blur:e.shadow.blur,opacity:e.background.opacity}:null;})).toEqual({wrap:.11,outline:12,shadow:true,blur:200,opacity:.65});
 await page.getByRole('spinbutton',{name:'Ancho del texto',exact:true}).fill('80');
 await page.getByRole('spinbutton',{name:'Suavidad de la sombra',exact:true}).fill('18');
 await page.locator('.titles-panel').evaluate(el=>el.scrollTop=0);
 await page.screenshot({path:'sinaloa-tauri/evidence/text-style-sliders.png'});
 expect(await page.locator('.titles-panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});
