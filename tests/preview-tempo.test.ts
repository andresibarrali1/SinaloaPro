import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PreviewTempo} from '../lib/editor/preview-tempo';
for(const sampleRate of [44100,48000])for(const speed of [1.5,1.75,2]){
 test(`tempo ${speed} at ${sampleRate} preserves 220Hz pitch and stereo`,()=>{
  const tempo=new PreviewTempo(sampleRate,speed,(position,count)=>{
   const left=Float32Array.from({length:count},(_,i)=>.3*Math.sin(2*Math.PI*220*(position+i)/sampleRate));return [left,left.map(v=>v*.5)];
  });
  const output=new Float32Array(sampleRate);let pos=0;
  while(pos<output.length){const count=Math.min(4096,output.length-pos),data=tempo.take(count);output.set(data[0],pos);for(let i=0;i<count;i++)assert.ok(Math.abs(data[1][i]-.5*data[0][i])<1e-6);pos+=count;}
  let crossings=0;const start=Math.floor(sampleRate*.1);
  for(let i=start+1;i<output.length;i++)if(output[i-1]<=0&&output[i]>0)crossings++;
  const hz=crossings/(.9);assert.ok(Math.abs(hz-220)<3,`Expected 220Hz, got ${hz}`);
 });
}
