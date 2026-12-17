import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MediaLibrary, downsamplePcm, PCM_INT16_SCALE, type PCM} from '../lib/editor/media';
import {mix} from '../lib/editor/audio';
import {newProject, newEvent, ticks} from '../lib/editor/project';

const RATE=48000;
function fixture(pcm:PCM){
 const p=newProject();
 const library=new MediaLibrary();
 const track=p.tracks.find(t=>t.kind==='audio')!;
 // Different resources, sequentially arranged: total timeline 90 minutes.
 for(let i=0;i<90;i++){
  const id=`m${i}`;
  p.media.push({id,name:id,kind:'audio',size:0,modified:0,width:0,height:0,duration:ticks(60),hasAudio:true,mime:'audio/wav'});
  const e=newEvent(track.id,'audio',ticks(i*60),ticks(60));e.mediaId=id;p.events.push(e);
  library.items.set(id,{file:{} as File,firstVideo:0,pcm});
 }
 return {p,library};
}
function signal(hz=440){return Float32Array.from({length:RATE*2},(_,i)=>.25*Math.sin(2*Math.PI*hz*i/RATE));}
function amplitude(data:Float32Array,hz:number){let a=0,b=0;for(let i=0;i<data.length;i++){a+=data[i]*Math.cos(2*Math.PI*hz*i/RATE);b+=data[i]*Math.sin(2*Math.PI*hz*i/RATE);}return 2*Math.hypot(a,b)/data.length;}
for(const minute of [0,49,50,51,89]){
 test(`PCM 16-bit has the same pitch and level as Float32 at minute ${minute}`,()=>{
  const left=signal(),right=signal(660);
  const floats=fixture({sampleRate:RATE,channels:[left,right]});
  const ints=fixture({sampleRate:RATE,channels:[left,right].map(c=>Int16Array.from(c,v=>Math.round(v*PCM_INT16_SCALE)))});
  const expected=mix(floats.p,floats.library,minute*60+.25,RATE/2);
  const actual=mix(ints.p,ints.library,minute*60+.25,RATE/2);
  for(let ch=0;ch<2;ch++){
   let maxError=0;for(let i=0;i<actual[ch].length;i++)maxError=Math.max(maxError,Math.abs(actual[ch][i]-expected[ch][i]));
   assert.ok(maxError<.00004,`sample error ${maxError}; integer PCM must be normalized before mixing`);
   assert.ok(Math.abs(amplitude(actual[ch],ch?660:440)-.25)<.002,'pitch and amplitude preserved');
  }
 });
}
test('rebalancing memory repeatedly preserves duration, pitch and headroom after minute 50',()=>{
 const pcm=downsamplePcm(downsamplePcm({sampleRate:RATE,channels:[signal()]}));
 assert.equal(pcm.sampleRate,12000);
 assert.equal(pcm.channels[0].length/pcm.sampleRate,2);
 const {p,library}=fixture(pcm);
 const out=mix(p,library,51*60+.25,RATE/2);
 assert.ok(Math.abs(amplitude(out[0],440)-.25)<.01,'downsampling must not lower pitch or clip the voice');
 assert.deepEqual(out[0],out[1],'mono is reproduced on both channels');
 assert.ok(out[0].every(v=>Math.abs(v)<.3));
});
