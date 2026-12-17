import {test,expect} from '@playwright/test';
test('preview speed selector offers all requested rates without editing project',async({page})=>{
 await page.goto('/?bienvenida=no');
 const speed=page.getByRole('combobox',{name:'Velocidad de reproducción'});await expect(speed).toBeVisible();
 await expect(speed).toHaveValue('1');
 for(const rate of ['1.25','1.5','1.75','2','1']){await speed.selectOption(rate);await expect(speed).toHaveValue(rate);}
 expect(await page.evaluate(()=>localStorage.getItem('corte15-pendiente-v1'))).toBe('0');
});
