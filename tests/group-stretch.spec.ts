import {test,expect} from '@playwright/test';
import {newProject,newEvent,ticks} from '../lib/editor/project';
test('G y Ctrl-borde ralentizan y aceleran todos los clips y audios del grupo',async({page})=>{
 const p=newProject();
 p.media.push({id:'m',name:'video.mp4',kind:'video',duration:ticks(20),size:0,modified:0,hasAudio:true,mime:'video/mp4',width:320,height:180});
 for(let i=0;i<2;i++)for(const kind of ['video','audio'] as const){const e=newEvent(p.tracks[kind==='audio'?2:0].id,kind,ticks(i*4),ticks(4));e.mediaId='m';p.events.push(e);}
 await page.goto('/?bienvenida=no');await page.locator('input[type=file][accept*=".sinaloapro"]').setInputFiles({name:'Grupo.sinaloapro',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))});
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('corte15-autosave-v1')||'{}'));
 await expect(page.locator('.timeline-event')).toHaveCount(4);
 for(let i=0;i<p.events.length;i++)await page.locator(`[data-event-id="${p.events[i].id}"]`).click(i?{modifiers:['Control']}:{});
 await page.keyboard.press('g');
 await expect.poll(async()=>{const events=(await state()).events??[];return events.length===4&&!!events[0].group&&events.every((e:any)=>e.group===events[0].group);}).toBe(true);
 const clip=page.locator(`[data-event-id="${p.events[2].id}"]`);
 const first=page.locator(`[data-event-id="${p.events[0].id}"]`);
 const width=(await first.boundingBox())!.width;
 async function drag(dx:number){const edge=(await clip.locator('.trim-handle.right').boundingBox())!;await page.keyboard.down('Control');await page.mouse.move(edge.x+3,edge.y+35);await page.mouse.down();await page.mouse.move(edge.x+3+dx,edge.y+35,{steps:8});await page.mouse.up();await page.keyboard.up('Control');}
 await drag(width);
 await expect.poll(async()=>(await state()).events?.every((e:any)=>Math.abs(e.speed-2/3)<.02)).toBe(true);
 let events=(await state()).events;expect(events[0].start).toBe(0);expect(events[2].start).toBe(events[0].duration);expect(events[1].duration).toBe(events[0].duration);expect(events[3].start).toBe(events[2].start);
 await page.keyboard.press('Control+z');await expect.poll(async()=>(await state()).events?.every((e:any)=>e.speed===1)).toBe(true);
 await drag(-width);
 await expect.poll(async()=>(await state()).events?.every((e:any)=>Math.abs(e.speed-2)<.04)).toBe(true);
 events=(await state()).events;expect(events[2].start).toBe(events[0].duration);expect(events[3].duration).toBe(events[2].duration);await expect(page.locator('.timeline-event')).toHaveCount(4);
});
