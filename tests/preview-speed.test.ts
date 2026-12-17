import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PlaybackAudio} from '../lib/editor/audio';
import {newProject} from '../lib/editor/project';
import {MediaLibrary} from '../lib/editor/media';
test('preview rates keep clock and audio scheduling synchronized',()=>{
 for(const rate of [1,1.25,1.5,1.75,2]){
  const audio=new PlaybackAudio();const nodes:any[]=[];
  audio.ctx={currentTime:0,sampleRate:48000,createBuffer:()=>({copyToChannel(){}}),createBufferSource:()=>{const node={playbackRate:{value:1},connect(){},disconnect(){},stop(){},start(at:number){this.at=at;},at:0};nodes.push(node);return node;}} as any;
  audio.analyser={} as any;audio.setRate(rate);assert.equal(audio.rate,rate);audio.position=10;audio.scheduled=10;audio.origin=0;
  audio.schedule(newProject(),new MediaLibrary(),12);
  assert.ok(nodes.length>=3);assert.equal(nodes[0].playbackRate.value,1);assert.ok(Math.abs(nodes[1].at-.25/rate)<1/48000);
  (audio.ctx as any).currentTime=1;assert.equal(audio.clock(),10+rate);
  const before=audio.clock();audio.setRate(rate===2?1:2);assert.equal(audio.clock(),before);assert.equal(audio.nodes.size,0);
  (audio.ctx as any).currentTime+=1.015;assert.ok(Math.abs(audio.clock()-(before+audio.rate))<1e-8);
 }
});

