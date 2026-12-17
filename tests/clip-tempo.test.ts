import {ClipTempoState} from '../lib/editor/clip-tempo';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mix} from '../lib/editor/audio';
import {MediaLibrary,PCM_INT16_SCALE} from '../lib/editor/media';
import {newProject,newEvent,ticks} from '../lib/editor/project';
const RATE=48000;
function fixture(speed:number){
 const p=newProject(),lib=new MediaLibrary();
 const channels=[220,330].map(hz=>Int16Array.from({length:RATE*8},(_,i)=>Math.round(.25*PCM_INT16_SCALE*Math.sin(2*Math.PI*hz*i/RATE))));
 lib.items.set('voice',{file:{} as File,firstVideo:0,pcm:{channels,sampleRate:RATE}});
 p.media.push({id:'voice',name:'voice.wav',kind:'audio',size:0,modified:0,width:0,height:0,duration:ticks(8),hasAudio:true,mime:'audio/wav'});
 const e=newEvent(p.tracks.find(t=>t.kind==='audio')!.id,'audio',0,ticks(8/speed));e.mediaId='voice';e.speed=speed;p.events.push(e);
 return {p,lib,e};
}
function amplitude(data:Float32Array,hz:number,rate=RATE){let a=0,b=0;for(let i=0;i<data.length;i++){a+=data[i]*Math.cos(2*Math.PI*hz*i/rate);b+=data[i]*Math.sin(2*Math.PI*hz*i/rate);}return 2*Math.hypot(a,b)/data.length;}
for(const speed of [.25,.5,1.5,2,4])test(`clip ${speed}x changes duration without raising or lowering pitch`,()=>{
 const {p,lib}=fixture(speed),data=mix(p,lib,.3,RATE/2);
 for(let ch=0;ch<2;ch++){
  const hz=ch?330:220;
  assert.ok(amplitude(data[ch],hz)>.15,`voice lost its original ${hz} Hz pitch at ${speed}x`);
  assert.ok(amplitude(data[ch],hz*speed)<.035,'resampled/chipmunk tone must be absent');
 }
});

test('streaming blocks produce the same audio as one continuous mix',()=>{
 const {p,lib}=fixture(1.75),count=RATE*2;
 const whole=mix(p,lib,0,count,RATE,{tempo:new ClipTempoState()});
 const tempo=new ClipTempoState(),pieces=[new Float32Array(count),new Float32Array(count)];
 for(let at=0;at<count;){const size=Math.min(4093,count-at),block=mix(p,lib,at/RATE,size,RATE,{tempo});for(let ch=0;ch<2;ch++)pieces[ch].set(block[ch],at);at+=size;}
 assert.deepEqual(pieces,whole,'no processing restart or seams at preview/export block boundaries');
});
test('seeking and editing speed/offset rebuild only the affected stream',()=>{
 const {p,lib,e}=fixture(2),tempo=new ClipTempoState();
 mix(p,lib,0,12000,RATE,{tempo});
 assert.deepEqual(mix(p,lib,1,12000,RATE,{tempo}),mix(p,lib,1,12000,RATE));
 e.speed=.5;e.duration=ticks(12);e.offset=ticks(1);
 assert.deepEqual(mix(p,lib,1.25,12000,RATE,{tempo}),mix(p,lib,1.25,12000,RATE));
 // The same source after an hour of timeline time retains the correct local position.
 e.start=ticks(3700);
 assert.deepEqual(mix(p,lib,3701.25,12000,RATE,{tempo}),mix(p,lib,3701.25,12000,RATE));
});
test('tempo keeps source changes aligned, respects trim and ends at the event boundary',()=>{
 const {p,lib,e}=fixture(2);
 const pcm=lib.items.get('voice')!.pcm!;
 pcm.channels=[Float32Array.from({length:RATE*8},(_,i)=>.25*Math.sin(2*Math.PI*(i<RATE*4?220:440)*i/RATE))];
 const tempo=new ClipTempoState();
 assert.ok(amplitude(mix(p,lib,1.5,12000,RATE,{tempo})[0],220)>.15);
 assert.ok(amplitude(mix(p,lib,2.5,12000,RATE,{tempo})[0],440)>.15);
 assert.ok(mix(p,lib,4,12000,RATE,{tempo})[0].every(x=>x===0));
 e.offset=ticks(4);e.duration=ticks(2);
 assert.ok(amplitude(mix(p,lib,.25,12000,RATE,{tempo})[0],440)>.15);
});
test('loop, reverse and reduced PCM sample rates keep voice pitch',()=>{
 for(const reversed of [false,true])for(const sourceRate of [12000,44100]){
  const {p,lib,e}=fixture(.5);e.loop=true;e.reversed=reversed;e.offset=ticks(7);
  lib.items.get('voice')!.pcm={sampleRate:sourceRate,channels:[Float32Array.from({length:sourceRate*8},(_,i)=>.25*Math.sin(2*Math.PI*220*i/sourceRate))]};
  const out=mix(p,lib,2.2,12000);
  assert.ok(amplitude(out[0],220)>.15);assert.deepEqual(out[0],out[1]);
 }
});
