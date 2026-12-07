import {test} from 'node:test';
import assert from 'node:assert/strict';
import {processVoiceCleanup} from '../lib/editor/voice-cleanup';
import {newProject,newEvent} from '../lib/editor/project';
import {validateProject} from '../lib/editor/validation';
const rms=(data:Float32Array,start:number,end:number)=>Math.sqrt(data.subarray(start,end).reduce((sum,v)=>sum+v*v,0)/(end-start));
test('reduces stationary noise and soft breath-like noise, preserves speech, duration and stereo',()=>{
 const rate=48000;let seed=42;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32*2-1;};
 const input=Float32Array.from({length:rate*3},(_,i)=>{
  const t=i/rate;return random()*.008+(t>1&&t<1.5?random()*.045:0)+(t>1.8&&t<2.8?.3*Math.sin(i/rate*2*Math.PI*220):0);
 });const original=input.slice();const stereo=Float32Array.from(input,v=>v*.5);let progress=0;
 const output=processVoiceCleanup([input,stereo],rate,p=>{assert.ok(p>=progress);progress=p;}).channels;
 assert.equal(output[0].length,input.length);assert.deepEqual(input,original);
 assert.ok(rms(output[0],rate*.2,rate*.8)<rms(input,rate*.2,rate*.8)*.65,'background noise decreases');
 assert.ok(rms(output[0],rate*1.1,rate*1.4)<rms(input,rate*1.1,rate*1.4)*.65,'soft noise-like breath decreases');
 assert.ok(rms(output[0],rate*2,rate*2.5)>rms(input,rate*2,rate*2.5)*.85,'voiced signal remains');
 for(let i=0;i<input.length;i++){assert.ok(Number.isFinite(output[0][i]));assert.ok(Math.abs(output[1][i]-.5*output[0][i])<1e-6);}
});
test('silence and very short recordings remain finite and keep exact sample count',()=>{
 for(const rate of [8000,44100,48000])for(const length of [1,127,4096]){const out=processVoiceCleanup([new Float32Array(length)],rate).channels[0];assert.equal(out.length,length);assert.ok(out.every(v=>v===0));}
 const one=processVoiceCleanup([new Float32Array([.25])],48000).channels[0];assert.equal(one.length,1);assert.ok(Number.isFinite(one[0]));
});
test('cleaning preset survives project validation alongside original preset',()=>{
 const p=newProject();for(const id of ['voice-cleanup-v1','andres-audition-v1'] as const){const e=newEvent(p.tracks[2].id,'audio');e.mediaId='original';e.audioPreset={id,sourceMediaId:'original'};p.events.push(e);}
 p.media.push({id:'original',name:'Original.wav',kind:'audio',width:0,height:0,size:0,modified:0,mime:'audio/wav',duration:5000000,hasAudio:true});
 const saved=validateProject(JSON.parse(JSON.stringify(p)));assert.equal(saved.events[0].audioPreset?.id,'voice-cleanup-v1');assert.equal(saved.events[1].audioPreset?.id,'andres-audition-v1');
});
