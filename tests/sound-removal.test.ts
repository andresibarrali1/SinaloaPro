import {test} from 'node:test';
import assert from 'node:assert/strict';
import {learnSound,removeSound,type SoundRemoval} from '../lib/editor/sound-removal';
const rate=48000;
const input=Float32Array.from({length:rate*4},(_,i)=>{const t=i/rate;return (t>.3&&t<.8||t>2&&t<2.5)?.2*Math.sin(2*Math.PI*1500*t):(t>1&&t<1.8)?.2*Math.sin(2*Math.PI*300*t):0;});
const rms=(a:Float32Array,start:number,end:number)=>Math.sqrt(a.slice(start*rate,end*rate).reduce((s,v)=>s+v*v,0)/((end-start)*rate));
function settings(scope:'all'|'selection'):SoundRemoval{return {profile:learnSound([input],rate,.4,.7),start:.4,end:.7,from:0,to:4,scope,threshold:.86,reduction:40};}
test('eliminación global atenúa repeticiones y conserva sonidos diferentes y duración',()=>{
 const r=removeSound([input,input],rate,settings('all'));
 assert.equal(r.channels.length,2);assert.equal(r.channels[0].length,input.length);
 assert.ok(r.matches.some(m=>m.start<.5&&m.end>.6));assert.ok(r.matches.some(m=>m.start<2.2&&m.end>2.3));
 assert.ok(rms(r.channels[0],.4,.7)<rms(input,.4,.7)*.03);
 assert.ok(rms(r.channels[0],2.1,2.4)<rms(input,2.1,2.4)*.03);
 assert.ok(Math.abs(rms(r.channels[0],1.1,1.7)-rms(input,1.1,1.7))<.001);
});
test('eliminación local no altera la segunda repetición ni el exterior del recurso',()=>{
 const s=settings('selection'),r=removeSound([input],rate,s);
 assert.ok(rms(r.channels[0],.45,.65)<rms(input,.45,.65)*.03);
 assert.ok(Math.abs(rms(r.channels[0],2.1,2.4)-rms(input,2.1,2.4))<.001);
 const bounded=removeSound([input],rate,{...settings('all'),to:1});
 assert.deepEqual(bounded.channels[0].slice(rate),input.slice(rate));
});
test('rechaza muestras silenciosas y perfiles inválidos',()=>{
 assert.throws(()=>learnSound([new Float32Array(rate)],rate,.1,.5),/silencio/);
 assert.throws(()=>learnSound([input],rate,.5,.51),/0,05/);
 assert.throws(()=>removeSound([input],rate,{...settings('all'),profile:{power:[],rate}}),/válidos/);
});

test('60 dB elimina solo el sonido reconocido y conserva el resto del audio',()=>{
 const r=removeSound([input,input],rate,{...settings('all'),reduction:60});
 assert.ok(rms(r.channels[0],.4,.7)<.0001);
 assert.ok(rms(r.channels[0],2.1,2.4)<.0001);
 assert.ok(Math.abs(rms(r.channels[0],1.1,1.7)-rms(input,1.1,1.7))<.001);
 const noMatch=removeSound([input],rate,{...settings('all'),reduction:60,profile:{rate,power:new Array(513).fill(0)}});
 assert.deepEqual(noMatch.channels[0],input);
});
test('60 dB conserva una señal de voz en otra frecuencia incluso al coincidir con el ruido',()=>{
 const mixed=Float32Array.from(input,(v,i)=>v+.1*Math.sin(2*Math.PI*300*i/rate));
 const r=removeSound([mixed],rate,{...settings('all'),threshold:.7,reduction:60});
 const amplitude=(data:Float32Array,hz:number)=>{let sin=0,cos=0;for(let i=rate*.4;i<rate*.7;i++){sin+=data[i]*Math.sin(2*Math.PI*hz*i/rate);cos+=data[i]*Math.cos(2*Math.PI*hz*i/rate);}return 2*Math.hypot(sin,cos)/(.3*rate);};
 assert.ok(amplitude(r.channels[0],300)>.095);
 assert.ok(amplitude(r.channels[0],1500)<.001);
});
