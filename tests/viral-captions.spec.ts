import {test,expect} from '@playwright/test';
test('local fonts and viral caption composition match preview/export with one highlighted word',async({page})=>{
 await page.goto('/?bienvenida=no');
 const result=await page.evaluate(async()=>{
  const load=(url:string):Promise<any>=>import(/* @vite-ignore */url);
  const {newProject,newEvent,ticks}=await load('/lib/editor/project.ts'),{applyTextPreset}=await load('/lib/editor/text-presets.ts'),{compose}=await load('/lib/editor/compositor.ts'),{MediaLibrary}=await load('/lib/editor/media.ts'),{ensureTextFont}=await load('/lib/editor/text-fonts.ts');
  await ensureTextFont('Montserrat ExtraBold');await ensureTextFont('Poppins ExtraBold');
  const fonts=await Promise.all(['Montserrat ExtraBold','Poppins ExtraBold'].map(name=>document.fonts.load(`800 32px "${name}"`).then(f=>f.length)));
  const p=newProject();p.width=1080;p.height=1920;
  const bg=newEvent(p.tracks[1].id,'color');bg.color='#1b3046';
  const e=applyTextPreset(newEvent(p.tracks[0].id,'text',0,ticks(3)),'viral-impacto');e.text='La forma MÁS FÁCIL\nde usar DEEPSEEK\nen tu MÓVIL';
  e.wordTimings=e.text.split(/\s+/).map((text:string,i:number)=>({text,start:ticks(i*.25),end:ticks((i+1)*.25)}));p.events=[bg,e];
  const canvas=document.createElement('canvas');canvas.id='viral-proof';canvas.width=1080;canvas.height=1920;canvas.style.cssText='position:fixed;left:30px;top:30px;width:360px;height:640px;z-index:99999';document.body.appendChild(canvas);
  const library=new MediaLibrary();const render=async(time:number)=>{await compose(canvas,p,library,ticks(time));const pixels=canvas.getContext('2d')!.getImageData(0,0,1080,1920).data;let yellow=0,white=0,ySum=0;for(let i=0;i<pixels.length;i+=4){if(pixels[i]>240&&pixels[i+1]>190&&pixels[i+1]<230&&pixels[i+2]<30){yellow++;ySum+=Math.floor(i/4/1080);}if(pixels[i]>245&&pixels[i+1]>245&&pixels[i+2]>245)white++;}return {yellow,white,y:yellow?ySum/yellow:0};};
  const first=await render(.625),last=await render(2.375);await render(.625);library.dispose();return {fonts,first,last,project:JSON.stringify(p)};
 });
 expect(result.fonts).toEqual([1,1]);expect(result.first.yellow).toBeGreaterThan(100);expect(result.first.white).toBeGreaterThan(result.first.yellow);expect(result.last.y).toBeGreaterThan(result.first.y+80);
 await page.locator('#viral-proof').screenshot({path:'sinaloa-tauri/evidence/viral-caption-vertical.png'});await page.locator('#viral-proof').evaluate(el=>el.remove());
 await page.locator('input[type=file][accept*=".sinaloapro"]').setInputFiles({name:'Viral.SNLPRO',mimeType:'application/json',buffer:Buffer.from(result.project)});
 await expect(page.locator('.timeline-event')).toHaveCount(2);
 await page.locator('.timeline-event').filter({hasText:'Texto'}).click();await page.getByRole('button',{name:'Herramientas',exact:true}).click();await page.getByRole('menuitem',{name:'Títulos y texto→',exact:true}).click();
 await page.getByRole('tab',{name:'Plantillas',exact:true}).click();await expect(page.getByRole('button',{name:/^Plantilla (Impacto amarillo|Cápsulas de enfoque|Gancho cómic|Panel tecnológico|Bandas editoriales|Etiquetas violeta)$/})).toHaveCount(6);
 await page.getByRole('button',{name:'Plantilla Etiquetas violeta',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('corte15-autosave-v1')||'{}').events?.find((e:any)=>e.kind==='text')?.font)).toBe('Poppins ExtraBold');
 await page.screenshot({path:'sinaloa-tauri/evidence/viral-caption-library.png'});
});

test('all six templates render visibly different designs and dropped text opens titles',async({page})=>{
 await page.goto('/?bienvenida=no');
 const designs=await page.evaluate(async()=>{
  const load=(url:string):Promise<any>=>import(/* @vite-ignore */url);
  const {presetPreviewProject}=await load('/lib/editor/preset-preview.ts'),{VIRAL_TEXT_PRESETS}=await load('/lib/editor/text-presets.ts'),{compose}=await load('/lib/editor/compositor.ts'),{MediaLibrary}=await load('/lib/editor/media.ts'),{ticks}=await load('/lib/editor/project.ts');
  const gallery=document.createElement('div');gallery.id='design-proof';gallery.style.cssText='position:fixed;inset:0;z-index:99999;background:#121820;display:flex;gap:8px;padding:12px;color:white';document.body.appendChild(gallery);
  const library=new MediaLibrary();const signatures=[];
  for(const preset of VIRAL_TEXT_PRESETS){const panel=document.createElement('div');panel.textContent=preset.name;const canvas=document.createElement('canvas');canvas.width=270;canvas.height=480;canvas.style.width='220px';panel.appendChild(canvas);gallery.appendChild(panel);await compose(canvas,presetPreviewProject('text',preset.id),library,ticks(.625));signatures.push(canvas.toDataURL());}
  library.dispose();return new Set(signatures).size;
 });
 expect(designs).toBe(6);await page.locator('#design-proof').screenshot({path:'sinaloa-tauri/evidence/viral-six-designs.png'});await page.locator('#design-proof').evaluate(el=>el.remove());
 const lane=page.locator('.track-lane').first();await expect(lane).toBeVisible();
 await lane.evaluate(el=>{const r=el.getBoundingClientRect(),dataTransfer=new DataTransfer();dataTransfer.setData('application/sinaloapro-generator','text');el.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer,clientX:r.left+30,clientY:r.top+10}));});
 await expect(page.getByRole('tab',{name:'Texto',exact:true})).toBeVisible();
 await expect(page.getByText('Escribe tu mensaje',{exact:true})).toBeVisible();
});
