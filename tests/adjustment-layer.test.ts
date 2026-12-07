import {test} from 'node:test';
import type {Media as ProjectMedia} from '../lib/editor/project';
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {compose} from '../lib/editor/compositor';
import {MediaLibrary} from '../lib/editor/media';
import {newProject,newEvent,newTrack,ticks} from '../lib/editor/project';
import {defaultEffect} from '../lib/editor/effects';
import {defaultCropFrame} from '../lib/editor/crop-frame';
import {validateProject} from '../lib/editor/validation';
const factory=(w:number,h:number)=>createCanvas(w,h) as unknown as HTMLCanvasElement;
function fixture(){const p=newProject();p.width=64;p.height=64;const base=newEvent(p.tracks[1].id,'color');base.color='#ff0000';const layer=newEvent(p.tracks[0].id,'color');layer.adjustmentLayer=true;layer.duration=ticks(2);p.events=[base,layer];return {p,base,layer};}
async function render(p:ReturnType<typeof newProject>,time=ticks(1)){const c=factory(64,64),lib=new MediaLibrary();try{await compose(c,p,lib,time,{createCanvas:factory});return c.getContext('2d')!;}finally{lib.dispose();}}
const pixel=(c:CanvasRenderingContext2D,x=32,y=32)=>Array.from(c.getImageData(x,y,1,1).data).slice(0,3);

test('adjustment aspect fitting uses underlying media; toggle, mute, opacity and roundtrip',async()=>{
 const {p,base,layer}=fixture();base.kind='image';base.mediaId='portrait';
 p.media=[{id:'portrait',name:'Portrait',kind:'image',size:0,modified:0,mime:'image/png',width:16,height:64,duration:ticks(5),hasAudio:false} as ProjectMedia];
 const image=createCanvas(16,64);image.getContext('2d').fillStyle='#ff0000';image.getContext('2d').fillRect(0,0,16,64);
 const lib=new MediaLibrary();lib.items.set('portrait',{file:{} as File,firstVideo:0,image:image as unknown as ImageBitmap});
 const draw=async(project=p,time=ticks(1))=>{const canvas=factory(64,64);await compose(canvas,project,lib,time,{createCanvas:factory});return canvas.getContext('2d')!;};
 assert.deepEqual(pixel(await draw(),2,32),[0,0,0]);
 layer.maintainAspect=false;const before=JSON.stringify(p);
 assert.deepEqual(pixel(await draw(),2,32),[255,0,0]);assert.equal(JSON.stringify(p),before,'source properties are not mutated');
 assert.deepEqual(pixel(await draw(validateProject(JSON.parse(before))),2,32),[255,0,0]);
 base.maintainAspect=false;layer.maintainAspect=true;assert.deepEqual(pixel(await draw(),2,32),[0,0,0]);
 delete base.maintainAspect;
 layer.stretchFill=true;assert.deepEqual(pixel(await draw(),2,32),[255,0,0]);
 layer.muted=true;assert.deepEqual(pixel(await draw(),2,32),[0,0,0]);layer.muted=false;
 layer.videoOpacity=0;assert.deepEqual(pixel(await draw(),2,32),[0,0,0]);layer.videoOpacity=.5;
 const blended=pixel(await draw(),2,32);assert.ok(blended[0]>=127&&blended[0]<=128);
 layer.videoOpacity=1;assert.deepEqual(pixel(await draw(p,ticks(2.1)),2,32),[0,0,0]);
 const above=newTrack('video');p.tracks.unshift(above);p.events.push({...newEvent(above.id,'image'),mediaId:'portrait'});
 // An upper blue portrait stays narrow; lower red image is filled by the adjustment.
 const blue=createCanvas(16,64);blue.getContext('2d').fillStyle='#0000ff';blue.getContext('2d').fillRect(0,0,16,64);
 p.media.push({...p.media[0],id:'blue'});p.events.at(-1)!.mediaId='blue';lib.items.set('blue',{file:{} as File,firstVideo:0,image:blue as unknown as ImageBitmap});
 const final=await draw();assert.deepEqual(pixel(final,2,32),[255,0,0]);assert.deepEqual(pixel(final),[0,0,255]);
 const upper=newTrack('video');p.tracks.unshift(upper);const fit=newEvent(upper.id,'color');fit.adjustmentLayer=true;fit.maintainAspect=true;fit.stretchFill=false;p.events.push(fit);
 assert.deepEqual(pixel(await draw(),2,32),[0,0,0],'upper fitting overrides a lower fill layer');
});
test('neutral adjustment preserves lower composite and roundtrips',async()=>{const {p}=fixture();const saved=validateProject(JSON.parse(JSON.stringify(p)));assert.equal(saved.events[1].adjustmentLayer,true);assert.deepEqual(pixel(await render(saved)),[255,0,0]);});

test('disabling aspect on adjustment also stretches a non-proportional camera crop',async()=>{
 const {p,layer}=fixture();
 layer.transform.cropFrame={...defaultCropFrame(),width:1,height:.8,aspect:true};
 assert.deepEqual(pixel(await render(p),32,2),[0,0,0],'camera fit originally leaves horizontal bars');
 layer.maintainAspect=false;
 assert.deepEqual(pixel(await render(p),32,2),[255,0,0],'event switch must also control camera aspect');
 layer.keys=[{...layer.transform,time:0},{...layer.transform,time:ticks(1),cropFrame:{...defaultCropFrame(),width:.8,height:1,aspect:true}}];
 assert.deepEqual(pixel(await render(p),2,32),[255,0,0],'saved keyframes cannot silently re-enable aspect');
 assert.deepEqual(pixel(await render(validateProject(JSON.parse(JSON.stringify(p)))) ,2,32),[255,0,0]);
 layer.maintainAspect=true;assert.deepEqual(pixel(await render(p),2,32),[0,0,0]);
});

test('Pan/Crop aspect switch reframes lower media even without an event-level flag',async()=>{
 const {p,base,layer}=fixture();base.kind='image';base.mediaId='wide';
 p.media=[{id:'wide',name:'Wide',kind:'image',size:0,modified:0,mime:'image/png',width:64,height:40,duration:ticks(5),hasAudio:false}];
 const image=createCanvas(64,40);image.getContext('2d').fillStyle='#ff0000';image.getContext('2d').fillRect(0,0,64,40);
 const lib=new MediaLibrary();lib.items.set('wide',{file:{} as File,firstVideo:0,image:image as unknown as ImageBitmap});
 layer.transform.cropFrame={...defaultCropFrame(),aspect:false};
 const canvas=factory(64,64);await compose(canvas,p,lib,ticks(1),{createCanvas:factory});
 assert.deepEqual(pixel(canvas.getContext('2d')!,32,2),[255,0,0]);
});
test('effect applies below, never above',async()=>{const {p,layer}=fixture();layer.effects=[defaultEffect('invert','i')];assert.deepEqual(pixel(await render(p)),[0,255,255]);const top=newTrack('video');p.tracks.unshift(top);const e=newEvent(top.id,'color');e.color='#00ff00';p.events.push(e);assert.deepEqual(pixel(await render(p)),[0,255,0]);});
test('mute, zero opacity and duration bypass layer',async()=>{const {p,layer}=fixture();layer.effects=[defaultEffect('invert','i')];layer.muted=true;assert.deepEqual(pixel(await render(p)),[255,0,0]);layer.muted=false;layer.videoOpacity=0;assert.deepEqual(pixel(await render(p)),[255,0,0]);layer.videoOpacity=1;assert.deepEqual(pixel(await render(p,ticks(2.1))),[255,0,0]);p.tracks[0].mute=true;assert.deepEqual(pixel(await render(p)),[255,0,0]);});
test('Pan/Crop zoom out reframes the lower composite',async()=>{const {p,layer}=fixture();layer.transform.cropFrame={...defaultCropFrame(),width:2,height:2};const c=await render(p);assert.deepEqual(pixel(c),[255,0,0]);assert.deepEqual(pixel(c,2,2),[0,0,0]);});
test('stacked adjustments compose in order',async()=>{const {p,layer}=fixture();layer.effects=[defaultEffect('invert','i')];const top=newTrack('video');p.tracks.unshift(top);const e=newEvent(top.id,'color');e.adjustmentLayer=true;e.effects=[defaultEffect('invert','j')];p.events.push(e);assert.deepEqual(pixel(await render(p)),[255,0,0]);});
test('partial opacity blends with the original image',async()=>{const {p,layer}=fixture();layer.effects=[defaultEffect('invert','i')];layer.videoOpacity=.5;const rgb=pixel(await render(p));assert.ok(rgb.every(n=>n>=127&&n<=128));});

test('animated crop changes lower pixels and preserves event data',async()=>{const {p,layer}=fixture();const before=JSON.stringify(p);layer.keys=[{...layer.transform,time:0,cropFrame:defaultCropFrame()},{...layer.transform,time:ticks(1),cropFrame:{...defaultCropFrame(),width:2,height:2}}];const saved=validateProject(JSON.parse(JSON.stringify(p)));assert.deepEqual(pixel(await render(saved,0),2,2),[255,0,0]);assert.deepEqual(pixel(await render(saved,ticks(1)),2,2),[0,0,0]);assert.equal(p.events.length,2);assert.notEqual(JSON.stringify(p),before);});
test('cancelled adjustment stops before publishing its result',async()=>{const {p}=fixture();let calls=0;const c=factory(64,64);await compose(c,p,new MediaLibrary(),ticks(1),{createCanvas:factory,cancelled:()=>++calls>=2});assert.ok(calls>=2);});

test('Pan/Crop keeps lower composite when adjustment track also has effects',async()=>{
 const {p,layer}=fixture();p.tracks[0].effects=[defaultEffect('invert','track-invert')];
 layer.transform.cropFrame={...defaultCropFrame(),width:2,height:2};
 const c=await render(p);assert.deepEqual(pixel(c),[0,255,255]);assert.deepEqual(pixel(c,2,2),[0,0,0]);
});
test('animated adjustment Pan/Crop and track FX survive project reopening',async()=>{
 const {p,layer}=fixture();p.tracks[0].effects=[defaultEffect('invert','track-invert')];
 layer.keys=[{...layer.transform,time:0,cropFrame:defaultCropFrame()},{...layer.transform,time:ticks(1),cropFrame:{...defaultCropFrame(),width:2,height:2}}];
 const saved=validateProject(JSON.parse(JSON.stringify(p)));
 assert.deepEqual(pixel(await render(saved,0),2,2),[0,255,255]);
 assert.deepEqual(pixel(await render(saved,ticks(1)),2,2),[0,0,0]);
});


test('tracking on adjustment centers lower composition, survives save and trim, and excludes upper tracks',async()=>{
 const {p,base,layer}=fixture();base.color='#000000';
 base.kind='image';base.mediaId='subject';layer.start=ticks(1);layer.duration=ticks(2);
 const image=createCanvas(64,64),ic=image.getContext('2d');ic.fillStyle='#000';ic.fillRect(0,0,64,64);ic.fillStyle='#fff';ic.fillRect(12,24,8,8);
 const lib=new MediaLibrary();lib.items.set('subject',{file:{} as File,firstVideo:0,image:image as unknown as ImageBitmap});
 p.media=[{id:'subject',name:'Subject',kind:'image',size:0,modified:0,mime:'image/png',width:64,height:64,duration:ticks(5),hasAudio:false}];
 layer.effects=[{...defaultEffect('tracking','track'),trackingMode:'camera',trackingZoom:2,trackingData:{fps:30,width:64,height:64,points:[{frame:0,time:0,x:12,y:24,w:8,h:8,ok:true},{frame:59,time:59/30,x:12,y:24,w:8,h:8,ok:true}]}}];
 const draw=async()=>{const c=factory(64,64);await compose(c,p,lib,ticks(1.5),{createCanvas:factory});return c.getContext('2d')!;};
 assert.deepEqual(pixel(await draw()),[255,255,255]);
 p.events=validateProject(JSON.parse(JSON.stringify(p))).events;
 assert.deepEqual(pixel(await draw()),[255,255,255],'persisted tracking still centers the lower image');
 const saved=p.events.find(e=>e.id===layer.id)!;saved.start+=ticks(.4);saved.offset+=ticks(.4);saved.duration-=ticks(.4);
 assert.deepEqual(pixel(await draw()),[255,255,255],'trim retains source tracking time');
 const {adjustmentTrackingProject}=await import('../lib/editor/adjustment-tracking');
 const upper=newTrack('video');p.tracks.unshift(upper);const top=newEvent(upper.id,'color');top.color='#ff0000';p.events.push(top);
 const input=adjustmentTrackingProject(p,saved);assert.deepEqual(input.events.map(e=>e.id),[base.id]);
 assert.deepEqual(pixel(await draw()),[255,0,0],'upper layer is not moved by the camera');
 lib.items.delete('subject');lib.dispose();
});
