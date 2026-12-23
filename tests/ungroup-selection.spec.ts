import {test,expect} from '@playwright/test';
import {newProject,newEvent,ticks} from '../lib/editor/project';
for(const index of [0,1])test(`U conserva ambos clips y permite editarlos por separado desde el clip ${index}`,async({page})=>{
 const p=newProject(),track=p.tracks.find(t=>t.kind==='video')!;
 const a=newEvent(track.id,'color'),b=newEvent(track.id,'color',ticks(6));a.group=b.group='vinculados';p.events.push(a,b);
 await page.goto('/?bienvenida=no');
 await page.locator('input[type=file][accept*=".sinaloapro"]').setInputFiles({name:'Grupo.sinaloapro',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))});
 await expect(page.locator('.timeline-event')).toHaveCount(2);
 const chosen=page.locator(`[data-event-id="${p.events[index].id}"]`);
 await chosen.click({position:{x:30,y:35}});
 await expect(page.locator('.timeline-event.selected')).toHaveCount(2);
 await page.keyboard.press('u');
 await expect(page.locator('.timeline-event.selected')).toHaveCount(2);
 const other=page.locator(`[data-event-id="${p.events[1-index].id}"]`);
 await other.click({modifiers:['Control']});
 await expect(page.locator('.timeline-event.selected')).toHaveCount(1);
 await expect(chosen).toHaveClass(/selected/);
 await page.keyboard.press('Delete');
 await expect(chosen).toHaveCount(0);
 await expect(page.locator('.timeline-event')).toHaveCount(1);
 await expect(other).toBeVisible();
});

test('U mantiene la selección exacta de varios grupos y clips sueltos',async({page})=>{
 const p=newProject(),track=p.tracks.find(t=>t.kind==='video')!;
 const groups=['a','a','b','b',undefined,'c','c'];
 p.events=groups.map((group,i)=>({...newEvent(track.id,'color',ticks(i*3),ticks(2)),group}));
 await page.goto('/?bienvenida=no');
 await page.locator('input[type=file][accept*=".sinaloapro"]').setInputFiles({name:'Grupos.sinaloapro',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))});
 const clips=page.locator('.timeline-event');
 await expect(clips).toHaveCount(groups.length);
 await clips.nth(0).click();
 await clips.nth(4).click({modifiers:['Shift']});
 const selection=()=>page.locator('.timeline-event.selected').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-event-id')).sort());
 const ids=p.events.slice(0,5).map(e=>e.id).sort();
 expect(await selection()).toEqual(ids);
 await page.keyboard.press('u');
 await expect.poll(()=>page.evaluate(()=>{
  const saved=JSON.parse(localStorage.getItem('corte15-autosave-v1')||'{}');
  return saved.events?.map((e:{group?:string})=>e.group??null);
 })).toEqual([null,null,null,null,null,'c','c']);
 expect(await selection()).toEqual(ids);
});
