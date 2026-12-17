// Shared artwork for the tab/editor and native window; raw RGBA needs no new Rust decoder dependency.
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {writeFileSync} from 'node:fs';
for(const state of ['recording','paused']){
 const paused=state==='paused';
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
 <rect x="1" y="1" width="62" height="62" rx="9" fill="#49131b" stroke="#ff6470" stroke-width="2"/>
 <text x="${paused?27:32}" y="47" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="54" font-weight="900" fill="#ff4b55">S</text>
 ${paused?'<rect x="38" y="34" width="25" height="29" rx="4" fill="#d91b32"/><path d="M45 40v17M55 40v17" stroke="white" stroke-width="5"/>':'<text x="46" y="60" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="16" font-weight="700" fill="white">Pro</text>'}
 </svg>`;
 const canvas=createCanvas(64,64),ctx=canvas.getContext('2d');
 ctx.drawImage(await loadImage(Buffer.from(svg)),0,0);
 writeFileSync(new URL(`../public/icons/sinaloa-${state}.png`,import.meta.url),canvas.toBuffer('image/png'));
 writeFileSync(new URL(`../sinaloa-tauri/src-tauri/icons/${state}.rgba`,import.meta.url),ctx.getImageData(0,0,64,64).data);
}
