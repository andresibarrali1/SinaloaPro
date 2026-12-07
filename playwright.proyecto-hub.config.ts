import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'tests',testMatch:'proyecto-hub.spec.ts',timeout:180000,expect:{timeout:20000},workers:1,use:{baseURL:'http://127.0.0.1:5173',viewport:{width:1440,height:900}},webServer:{command:'npm run dev',url:'http://127.0.0.1:5173',reuseExistingServer:true},projects:[{name:'edge',use:{channel:'msedge'}}]});
