import {test,expect} from '@playwright/test';
test('screen recorder exposes native cursor settings and handles launch errors',async({page})=>{
 await page.goto('/?bienvenida=no');
 await page.getByRole('button',{name:'Grabar pantalla',exact:true}).click();
 await expect(page.getByRole('region',{name:'Cursor del mouse'})).toBeVisible();
 await page.evaluate(()=>{const w=window as any;w.cursorCalls=0;w.__TAURI__={core:{invoke:async(cmd:string)=>{if(cmd==='open_cursor_settings')w.cursorCalls++;}}};});
 await page.getByRole('button',{name:'Tamaño y color del cursor…',exact:true}).click();
 expect(await page.evaluate(()=>(window as any).cursorCalls)).toBe(1);
 await expect(page.getByText(/Ajusta el tamaño y el color en Windows/)).toBeVisible();
 await page.evaluate(()=>{(window as any).__TAURI__.core.invoke=async()=>{throw new Error('Unavailable');};});
 await page.getByRole('button',{name:'Tamaño y color del cursor…',exact:true}).click();
 await expect(page.getByRole('alert')).toContainText('No se pudieron abrir los ajustes');
});
