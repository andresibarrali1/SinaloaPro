import {test,expect} from '@playwright/test';
test('wheel zoom centers the playhead, not the mouse',async({page})=>{
 await page.goto('/?bienvenida=no');
 const ruler=page.locator('.ruler');await ruler.click({position:{x:900,y:30}});
 const time=await page.locator('.big-timecode').innerText();
 const timeline=page.locator('.timeline-scroll');const box=(await timeline.boundingBox())!;
 await page.mouse.move(box.x+80,box.y+80);
 for(const delta of [-180,-180,180]){
  await page.mouse.wheel(0,delta);
  await expect.poll(async()=>page.evaluate(()=>{const t=document.querySelector('.timeline-scroll')!,h=document.querySelector('.playhead')!;const b=t.getBoundingClientRect();return Math.abs(h.getBoundingClientRect().left-b.left-t.clientWidth/2);})).toBeLessThan(2);
  await expect(page.locator('.big-timecode')).toHaveText(time);
 }
 await page.mouse.wheel(0,10000);
 await expect.poll(()=>timeline.evaluate(e=>e.scrollLeft)).toBe(0);
 await expect(page.locator('.big-timecode')).toHaveText(time);
});

test('la rueda funciona al separar y volver a anclar la línea de tiempo',async({page})=>{
 await page.goto('/?bienvenida=no');
 const opening=page.waitForEvent('popup');
 await page.getByRole('button',{name:'Abrir Línea de tiempo en otra ventana'}).click();
 const external=await opening;
 for(const target of [external,page]){
  const timeline=target.locator('.timeline-scroll');
  const ruler=target.locator('.ruler');
  await expect(ruler).toBeVisible();
  const b=(await timeline.boundingBox())!;
  const width=()=>ruler.evaluate(el=>el.getBoundingClientRect().width);
  const start=await width();
  await target.mouse.move(b.x+100,b.y+60);
  await target.mouse.wheel(0,-300);
  await expect.poll(width).toBeGreaterThan(start);
  const zoomed=await width();
  await target.mouse.wheel(0,240);
  await expect.poll(width).toBeLessThan(zoomed);
  if(target===external)await external.getByText('Volver al editor').click();
 }
});
