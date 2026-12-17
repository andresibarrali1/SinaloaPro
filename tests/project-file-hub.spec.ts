import {test,expect} from '@playwright/test';
test('opening from the hub keeps the native file for Ctrl+S',async({page})=>{
 await page.goto('/?bienvenida=no');
 await page.evaluate(async()=>{
  const load=(url:string):Promise<any>=>import(/* @vite-ignore */url);const {newProject}=await load('/lib/editor/project.ts');const p=newProject();p.name='Archivo original';
  const w=window as any;w.writes=[];w.__TAURI__={core:{invoke:async(cmd:string,args:any)=>{if(cmd==='open_project')return {token:'original',name:'Original.SNLPRO',contents:JSON.stringify(p)};if(cmd==='write_project')w.writes.push(args);}}};
  await load('/sinaloa-tauri/src/native.ts');
 });
 await page.getByRole('button',{name:'Archivo',exact:true}).click();await page.getByRole('menuitem',{name:'Inicio · proyectos guardados',exact:true}).click();
 await page.locator('.hub-action').filter({hasText:'Abrir proyecto'}).click();await expect(page.locator('.titlebar')).toContainText('Original.SNLPRO');
 await page.keyboard.press('Control+s');await expect.poll(()=>page.evaluate(()=>(window as any).writes.length)).toBe(1);
 expect(await page.evaluate(()=>(window as any).writes[0].token)).toBe('original');
 expect(await page.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('sinaloa-project-file-links')||'{}')))).toContain('original');
});


test('Ctrl+S updates a library card without exporting or creating another project',async({page})=>{
 let downloads=0;page.on('download',()=>downloads++);
 await page.goto('/?bienvenida=no');
 await page.evaluate(async()=>{
  const load=(url:string):Promise<any>=>import(/* @vite-ignore */url);
  const {newProject,newEvent}=await load('/lib/editor/project.ts'),{saveProject}=await load('/lib/editor/project-library.ts');
  const p=newProject();p.name='Proyecto de biblioteca';p.events.push(newEvent(p.tracks[0].id,'text'));await saveProject('library-card',p);
 });
 const openHub=async()=>{await page.getByRole('button',{name:'Archivo',exact:true}).click();await page.getByRole('menuitem',{name:'Inicio · proyectos guardados',exact:true}).click();};
 await openHub();await page.getByRole('button',{name:'Abrir Proyecto de biblioteca',exact:true}).click();
 await expect(page.getByText('Proyecto abierto: Proyecto de biblioteca.',{exact:true})).toBeVisible();const lane=page.locator('.track-lane').first();await lane.evaluate(el=>{const r=el.getBoundingClientRect(),dataTransfer=new DataTransfer();dataTransfer.setData('application/sinaloapro-generator','solid');el.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer,clientX:r.left+30,clientY:r.top+10}));});
 await expect(page.locator('.timeline-event')).toHaveCount(2);await page.keyboard.press('Control+s');
 await expect(page.getByText('Proyecto guardado en Tus proyectos. Se actualizó la misma entrada.',{exact:true})).toBeVisible();
 const saved=await page.evaluate(async()=>{const {loadSavedProject,listSavedProjects}=await import('/lib/editor/project-library.ts' as string);return {count:(await loadSavedProject('library-card')).events.length,cards:(await listSavedProjects()).filter((p:any)=>p.name==='Proyecto de biblioteca').length,pending:localStorage.getItem('corte15-pendiente-v1')};});
 expect(saved).toEqual({count:2,cards:1,pending:'0'});expect(downloads).toBe(0);
 await page.reload();await openHub();await page.getByRole('button',{name:'Abrir Proyecto de biblioteca',exact:true}).click();await expect(page.locator('.timeline-event')).toHaveCount(2);
 await page.keyboard.press('Control+s');await expect(page.getByText('Proyecto guardado en Tus proyectos. Se actualizó la misma entrada.',{exact:true})).toBeVisible();expect(downloads).toBe(0);
});
