import {test,expect} from '@playwright/test';
test('la regla muestra las horas reales en un proyecto largo',async({page})=>{
 await page.goto('/?bienvenida=no');
 await expect(page.locator('.vegas-toolbar')).toBeVisible();
 const project=await page.evaluate(async()=>{
  const load=(url:string):Promise<any>=>import(/* @vite-ignore */url);
  const {newProject,newEvent,ticks}=await load('/lib/editor/project.ts');
  const p=newProject();p.name='Regla de más de una hora';
  const e=newEvent(p.tracks.find((t:any)=>t.kind==='video').id,'color',0,ticks(4000));p.events.push(e);
  return JSON.stringify(p);
 });
 await page.locator('input[type=file][accept]').setInputFiles({name:'Regla.SNLPRO',mimeType:'application/json',buffer:Buffer.from(project)});
 await expect(page.locator('.timeline-event')).toHaveCount(1);
 await expect(page.locator('.ruler-tick').filter({hasText:/^01:00:00:00$/})).toHaveCount(1);
 await expect(page.locator('.ruler-tick').filter({hasText:/^01:02:42:00$/})).toHaveCount(1);
});
