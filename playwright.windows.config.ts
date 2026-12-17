import {defineConfig} from '@playwright/test';
import {existsSync} from 'node:fs';
const targets = [
  {name:'web', folder:'dist', port:52944},
  {name:'tauri', folder:'sinaloa-tauri/dist', port:52945},
].filter(target=>target.name==='web'||existsSync(target.folder+'/index.html'));
export default defineConfig({
  testDir:'tests',
  testMatch:['recording-indicator.spec.ts','preview-speed.spec.ts','render-library.spec.ts','modern-windows.spec.ts','marker-name.spec.ts','workspace-ui.spec.ts','track-insert-order.spec.ts','floating-panels.spec.ts','chroma-picker.spec.ts','event-effects-opening.spec.ts'],
  workers:1,
  timeout:20000,
  use:{channel:'msedge', actionTimeout:5000},
  projects:targets.map(({name,port}) => ({name, use:{baseURL:'http://127.0.0.1:'+port}})),
  webServer:targets.map(({folder,port}) => ({
    command:'node node_modules/vite/bin/vite.js preview --config vite.client.config.ts --outDir '+folder+' --port '+port+' --strictPort --host 127.0.0.1',
    url:'http://127.0.0.1:'+port,
  })),
});
