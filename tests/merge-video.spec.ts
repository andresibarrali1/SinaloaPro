import {test,expect} from '@playwright/test';
test('merge retains the rendered appearance and audio, caches the file, and can be undone',async({page})=>{
 page.on('pageerror',error=>console.log('PAGEERROR',error.message));
 await page.route('**/merge-fixture',r=>r.fulfill({contentType:'text/html',body:'<html></html>'}));await page.goto('/merge-fixture');
 await page.evaluate(async()=>{
  const {newProject,newEvent,ticks}=await import('/lib/editor/project.ts' as string);
  const {MediaLibrary}=await import('/lib/editor/media.ts' as string);
  const storage=await import('/lib/editor/storage.ts' as string);
  const p=newProject();p.name='Prueba unión';p.width=320;p.height=180;p.fps={num:24,den:1};
  const red=newEvent(p.tracks[1].id,'color',ticks(1),ticks(1.5));red.color='#ff0000';red.effects=[(await import('/lib/editor/effects.ts' as string)).defaultEffect('invert','invert')];
  const blue=newEvent(p.tracks[1].id,'color',ticks(2),ticks(1));blue.color='#0000ff';blue.fadeIn=ticks(.5);
  const blob=await (await fetch('/tests/fixtures/Audio.wav')).blob();const file=new File([blob],'Audio.wav',{type:'audio/wav'});
  const library=new MediaLibrary();const media=await library.import(file);await storage.storeFile(media.id,file);
  const audio=newEvent(p.tracks[2].id,'audio',ticks(1),ticks(2));audio.mediaId=media.id;audio.gain=.5;
  p.events=[red,blue,audio];p.media=[media];storage.saveLocal(p);storage.marcarPendiente(true);library.dispose();
 });
 await page.goto('/?bienvenida=no');await expect(page.locator('.timeline-event')).toHaveCount(3);
 await expect(page.getByText(/Revincula los medios faltantes/)).not.toBeVisible();
 const before=await page.evaluate(async()=>{
  const p=JSON.parse(localStorage.getItem('corte15-autosave-v1')!);(window as any).originalMerge=p;
  const {MediaLibrary}=await import('/lib/editor/media.ts' as string);const {compose}=await import('/lib/editor/compositor.ts' as string);const {ticks}=await import('/lib/editor/project.ts' as string);
  const lib=new MediaLibrary(),canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;const samples=[];
  for(const t of [1.25,2.25,2.75]){await compose(canvas,p,lib,ticks(t));samples.push(Array.from(canvas.getContext('2d')!.getImageData(160,90,1,1).data));}lib.dispose();return samples;
 });
 await page.locator('.timeline-event').first().click();await page.keyboard.press('Control+a');
 await page.locator('.timeline-event').first().click({button:'right'});
 await page.getByRole('menuitem',{name:'Unir en un solo vídeo…',exact:true}).click();
 await page.getByLabel('Nombre del vídeo unido').fill('Secuencia unida');
 await page.getByRole('button',{name:'Crear vídeo unido',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Unir en un solo vídeo',exact:true})).not.toBeVisible({timeout:15000});
 await expect(page.locator('.timeline-event.video')).toHaveCount(1);await expect(page.locator('.timeline-event.audio')).toHaveCount(1);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('corte15-autosave-v1')!).events.length)).toBe(2);
 const result=await page.evaluate(async()=>{
  const p=JSON.parse(localStorage.getItem('corte15-autosave-v1')!);const v=p.events.find((e:any)=>e.kind==='video');
  const {MediaLibrary}=await import('/lib/editor/media.ts' as string);const {readFile}=await import('/lib/editor/storage.ts' as string);const {compose}=await import('/lib/editor/compositor.ts' as string);const {ticks}=await import('/lib/editor/project.ts' as string);const {listSavedProjects}=await import('/lib/editor/project-library.ts' as string);
  const lib=new MediaLibrary();const file=await readFile(v.mediaId);await lib.import(file,v.mediaId);
  const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;const samples=[];
  for(const t of [1.25,2.25,2.75]){await compose(canvas,p,lib,ticks(t));samples.push(Array.from(canvas.getContext('2d')!.getImageData(160,90,1,1).data));}
  const runtime=lib.items.get(v.mediaId);const hasAudio=!!runtime?.pcm;lib.dispose();
  return {samples,hasAudio,start:v.start,duration:v.duration,original:(window as any).originalMerge,backups:(await listSavedProjects()).filter((m:any)=>m.name.includes('Antes de unir')).length};
 });
 expect(result.hasAudio).toBe(true);expect(result.backups).toBe(0); // Only an explicit Save creates a library entry.
 for(let i=0;i<3;i++)for(let ch=0;ch<3;ch++)expect(Math.abs(result.samples[i][ch]-before[i][ch])).toBeLessThan(8);
 await page.keyboard.press('Control+z');await expect(page.locator('.timeline-event')).toHaveCount(3);
 await page.keyboard.press('Control+Shift+z');await expect(page.locator('.timeline-event.video')).toHaveCount(1);
 await page.reload();await expect(page.locator('.timeline-event.video')).toHaveCount(1);await expect(page.locator('.media-item.missing')).toHaveCount(0);
});
