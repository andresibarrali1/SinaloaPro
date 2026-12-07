import {test,expect} from '@playwright/test';
import {newProject} from '../lib/editor/project';
for(const welcome of ['si','no'])test(`file launch bypasses project hub with welcome ${welcome}`,async({page})=>{
 await page.addInitScript(({project,welcome})=>{
  localStorage.setItem('corte15-bienvenida-v1',welcome);
  const w=window as any;w.saved=0;
  w.__TAURI__={core:{invoke:async()=>{}},event:{listen:async()=>()=>{}}};
  w.sinaloaLaunchProject={contents:JSON.stringify(project),handle:{name:'Desde explorador.SNLPRO',requestPermission:async()=> 'granted',createWritable:async()=>({write:async()=>{w.saved++;},close:async()=>{},abort:async()=>{}})}};
 },{project:newProject(),welcome});
 await page.goto('/');
 await expect(page.locator('.titlebar')).toContainText('Desde explorador.SNLPRO');
 await expect(page.getByRole('heading',{name:'Tus proyectos',exact:true})).not.toBeVisible();
 await page.keyboard.press('Control+s');await expect.poll(()=>page.evaluate(()=>(window as any).saved)).toBe(1);
 // The welcome timer must not open the hub later either.
 await page.waitForTimeout(7500);
 await expect(page.getByRole('heading',{name:'Tus proyectos',exact:true})).not.toBeVisible();
});
test('ordinary app launch still opens the project hub',async({page})=>{
 await page.addInitScript(()=>{localStorage.setItem('corte15-bienvenida-v1','no');(window as any).__TAURI__={core:{invoke:async()=>{}},event:{listen:async()=>()=>{}}};});
 await page.goto('/');await expect(page.getByRole('heading',{name:'Tus proyectos',exact:true})).toBeVisible();
});
