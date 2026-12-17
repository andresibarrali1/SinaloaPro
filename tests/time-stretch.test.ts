import {test} from 'node:test';import assert from 'node:assert/strict';
import {newProject,newEvent,ticks,clone} from '../lib/editor/project';import {stretchEvent} from '../lib/editor/time-stretch';
for(const edge of ['left','right'] as const)test(`velocidad y audio vinculado ${edge}`,()=>{
 const p=newProject(),v=newEvent(p.tracks[0].id,'video',ticks(5),ticks(4)),a=newEvent(p.tracks[2].id,'audio',ticks(5),ticks(4));v.group=a.group='g';v.offset=a.offset=ticks(2);v.fadeIn=ticks(1);v.keys=[{...v.transform,time:ticks(2)}];p.events.push(v,a);const before=clone(p);
 stretchEvent(p,v.id,edge,edge==='right'?-ticks(2):ticks(2));assert.equal(v.speed,2);assert.equal(a.speed,2);assert.equal(v.duration,ticks(2));assert.equal(v.offset,ticks(2));assert.equal(v.duration*v.speed,before.events[0].duration);assert.equal(v.fadeIn,ticks(.5));assert.equal(v.keys[0].time,ticks(1));assert.equal(a.start,v.start);
 stretchEvent(p,v.id,edge,edge==='right'?ticks(2):-ticks(2));assert.equal(v.speed,1);assert.equal(v.start,ticks(5));assert.equal(v.duration,ticks(4));
});
test('bloqueo vinculado evita cambios y límite 4x',()=>{const p=newProject(),e=newEvent(p.tracks[0].id,'video');p.events.push(e);e.locked=true;stretchEvent(p,e.id,'right',-ticks(50));assert.equal(e.speed,1);e.locked=false;stretchEvent(p,e.id,'right',-ticks(50));assert.equal(e.speed,4);});

function sequence(start=0){
 const p=newProject();
 for(let i=0;i<2;i++)for(const kind of ['video','audio'] as const){const e=newEvent(p.tracks[kind==='audio'?2:0].id,kind,ticks(start+i*4),ticks(4));e.group='joined';e.offset=ticks(i);p.events.push(e);}
 return p;
}
test('un grupo que empieza en cero puede ralentizarse desde el último clip sin perder sincronización',()=>{
 const p=sequence(),before=clone(p),last=p.events[2];
 stretchEvent(p,last.id,'right',ticks(8));
 for(let i=0;i<4;i++){const e=p.events[i],old=before.events[i];assert.equal(e.speed,.5);assert.equal(e.start,old.start*2);assert.equal(e.duration,old.duration*2);assert.equal(e.offset,old.offset);assert.equal(e.duration*e.speed,old.duration*old.speed);}
 stretchEvent(p,last.id,'right',-ticks(12));
 for(let i=0;i<4;i++){assert.equal(p.events[i].speed,2);assert.equal(p.events[i].start,before.events[i].start/2);}
});
test('borde izquierdo conserva el final del grupo al acelerar y ralentizar',()=>{
 const p=sequence(8),first=p.events[0];stretchEvent(p,first.id,'left',ticks(4));
 assert.equal(first.start,ticks(12));assert.equal(first.speed,2);assert.equal(p.events[2].start,ticks(14));assert.equal(p.events[2].start+p.events[2].duration,ticks(16));
 stretchEvent(p,first.id,'left',-ticks(12));
 assert.equal(first.start,0);assert.equal(first.speed,.5);assert.equal(p.events[2].start,ticks(8));assert.equal(p.events[2].start+p.events[2].duration,ticks(16));
});
test('ripple usa el final del grupo completo al estirar un borde interior',()=>{
 const p=sequence(),inside=newEvent(p.tracks[0].id,'video',ticks(6),ticks(1)),after=newEvent(p.tracks[0].id,'video',ticks(8),ticks(2));p.events.push(inside,after);
 stretchEvent(p,p.events[0].id,'right',ticks(4),'track');
 assert.equal(p.events[0].speed,.5);assert.equal(p.events[2].start,ticks(8));assert.equal(inside.start,ticks(6));assert.equal(after.start,ticks(16));
});
test('un miembro bloqueado impide estirar parcialmente el grupo',()=>{
 const p=sequence();p.events[3].locked=true;const before=clone(p);stretchEvent(p,p.events[2].id,'right',ticks(8));assert.deepEqual(p,before);
});
