import {test,expect} from '@playwright/test';
test('audio preset cards adapt without overlap or horizontal overflow',async({page})=>{
 await page.goto('/?bienvenida=no');await page.getByRole('tab',{name:'Presets de audio',exact:true}).click();
 const panel=page.locator('.audio-preset-panel'),cards=panel.locator('.voice-preset-card');await expect(cards).toHaveCount(2);
 for(const width of [800,340]){
  await page.locator('.media-panel').evaluate((el,width)=>{(el as HTMLElement).style.width=width+'px';(el as HTMLElement).style.flex='0 0 '+width+'px';},width);
  const geometry=await cards.evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}));
  expect(Math.abs(geometry[0].w-geometry[1].w)).toBeLessThan(1);
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  if(width===800)expect(geometry[0].y).toBe(geometry[1].y);else expect(geometry[1].y).toBeGreaterThan(geometry[0].y+geometry[0].h);
  await panel.screenshot({path:`sinaloa-tauri/evidence/audio-presets-${width}.png`});
 }
});
