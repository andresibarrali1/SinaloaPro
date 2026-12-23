import {expect,test} from '@playwright/test';
import {newProject,newEvent,ticks} from '../lib/editor/project';
import {readFileSync} from 'node:fs';

test('apertura de siete medios con tres audios largos',async({page})=>{
  const project=newProject();
  const audio=readFileSync('tests/fixtures/audio-largo.m4a');
  const video=readFileSync('tests/fixtures/Video_A.mp4');
  for(let i=0;i<7;i++){
    const sound=i<3,id='clip-'+i,kind=sound?'audio':'video',name=id+(sound?'.m4a':'.mp4');
    project.media.push({id,name,kind,duration:ticks(sound?720:1),size:(sound?audio:video).length,modified:1,
      width:sound?0:320,height:sound?0:180,hasAudio:sound,mime:sound?'audio/mp4':'video/mp4',peaks:sound?[.4,.6,.3,.5]:undefined});
    project.events.push({...newEvent(project.tracks[sound?2:1].id,kind,ticks(sound?i*5:i-3),ticks(1)),mediaId:id,name});
  }
  // Tono audible en el segundo plano de audio, mientras se decodifica el AAC largo.
  const tone=Buffer.alloc(44+48000*2*8);
  tone.write('RIFF');tone.writeUInt32LE(tone.length-8,4);tone.write('WAVEfmt ',8);tone.writeUInt32LE(16,16);
  tone.writeUInt16LE(1,20);tone.writeUInt16LE(1,22);tone.writeUInt32LE(48000,24);tone.writeUInt32LE(96000,28);
  tone.writeUInt16LE(2,32);tone.writeUInt16LE(16,34);tone.write('data',36);tone.writeUInt32LE(tone.length-44,40);
  for(let i=0;i<48000*8;i++)tone.writeInt16LE(Math.round((i<48000*4?5000:10000)*Math.sin(i*Math.PI*440/24000)),44+2*i);
  project.media[6]={...project.media[6],name:'tono.wav',kind:'audio',hasAudio:true,mime:'audio/wav',size:tone.length,duration:ticks(8)};
  project.events[6]={...newEvent(project.tracks[2].id,'audio',0,ticks(7)),mediaId:'clip-6',name:'tono',offset:ticks(.7)};
  await page.goto('/?bienvenida=no');
  await page.locator('.vegas-toolbar').waitFor();
  await page.evaluate(async({project,a,v,w})=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const req=indexedDB.open('corte15-media',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('files');
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    const tx=db.transaction('files','readwrite');
    for(const m of project.media){
      const bytes=Uint8Array.from(atob(m.id==='clip-6'?w:m.hasAudio?a:v),c=>c.charCodeAt(0));
      tx.objectStore('files').put(new File([bytes],m.name,{type:m.mime}),m.id);
    }
    await new Promise<void>((ok,fail)=>{tx.oncomplete=()=>ok();tx.onerror=()=>fail(tx.error);});
    db.close();
  },{project,a:audio.toString('base64'),v:video.toString('base64'),w:tone.toString('base64')});
  await page.addInitScript(project=>{
    localStorage.setItem('corte15-autosave-v1',JSON.stringify(project));
    localStorage.setItem('corte15-pendiente-v1','1');
  },project);
  await page.reload();
  await page.waitForFunction(()=>document.querySelectorAll('.media-item').length===7&&!document.querySelector('.media-item em')&&!document.querySelector('.media-item.missing'),null,{timeout:90000});
  console.log('Medios disponibles (ms)',await page.evaluate(()=>Math.round(performance.now())));
  await expect(page.locator('.panel-toolbar [aria-label="Importar medios"]')).toBeEnabled();
  expect(await page.locator('.timeline-event.audio [data-waveform-source=pcm]').count()).toBeLessThan(3);
  await page.evaluate(()=>{
    const state=(window as any).testPlayback={click:0,sound:0,blocks:[] as number[]};
    document.querySelector('.vegas-toolbar [aria-label=Reproducir]')!.addEventListener('click',()=>{state.click=performance.now();});
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.context instanceof AudioContext&&this.buffer&&state.click){
        const peak=this.buffer.getChannelData(0).reduce((v,x)=>Math.max(v,Math.abs(x)),0);
        state.blocks.push(peak);
        if(!state.sound&&peak>.05)state.sound=performance.now()+Math.max(0,(args[0]??0)-this.context.currentTime)*1000;
      }
      return start.apply(this,args);
    };
  });
  await page.locator('.vegas-toolbar [aria-label=Reproducir]').click();
  await page.waitForFunction(()=>(window as any).testPlayback.blocks.length>=6,null,{timeout:7000});
  const result=await page.evaluate(()=>(window as any).testPlayback);
  console.log('Inicio de audio (ms)',Math.round(result.sound-result.click),result.blocks);
  expect(result.blocks.slice(0,6).every((v:number)=>v>.05)).toBe(true);
  expect(result.sound-result.click).toBeLessThan(2000);
  expect(await page.locator('.timeline-event.audio [data-waveform-source=pcm]').count()).toBeLessThan(4);
  await page.locator('.vegas-toolbar [aria-label=Detener]').click();
  const rule=page.locator('.ruler');
  await rule.click({position:{x:270,y:30}});
  await page.evaluate(()=>{(window as any).testPlayback.blocks=[];});
  await page.locator('.vegas-toolbar [aria-label=Reproducir]').click();
  await page.waitForFunction(()=>(window as any).testPlayback.blocks.length>=2,null,{timeout:7000});
  const afterSeek=await page.evaluate(()=>(window as any).testPlayback.blocks[0]);
  expect(afterSeek).toBeCloseTo(.305,2);
  await page.locator('.vegas-toolbar [aria-label=Detener]').click();
  const width=()=>rule.evaluate(el=>el.getBoundingClientRect().width);
  const before=await width();
  await page.locator('.timeline-scroll').hover();
  await page.mouse.wheel(0,-300);
  await expect.poll(width).toBeGreaterThan(before);
  await expect(page.locator('.timeline-event.audio [data-waveform-source=pcm]')).toHaveCount(4,{timeout:90000});
  console.log('Audio listo (ms)',await page.evaluate(()=>Math.round(performance.now())));
});
