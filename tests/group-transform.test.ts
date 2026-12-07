import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newProject,newEvent,newTrack,ticks,pose} from '../lib/editor/project';
import {shiftEventPosition,shiftEventsPosition} from '../lib/editor/group-transform';

const near=(value:number,expected:number)=>Math.abs(value-expected)<1e-9;

test('mover la selección desplaza todos los eventos, con claves, sin tocar audio ni bloqueados',()=>{
 const project=newProject();
 const track=newTrack('video');
 const first=newEvent(track.id,'video',0);first.transform={...first.transform,x:.1,y:.2};
 const second=newEvent(track.id,'image',0);second.transform={...second.transform,x:.3,y:.4};
 const keyed=newEvent(track.id,'video',0);keyed.transform={...keyed.transform,x:.5,y:.5};
 keyed.keys=[{time:0,...keyed.transform},{time:ticks(5),...keyed.transform}];
 const audio=newEvent(track.id,'audio',0);
 const locked=newEvent(track.id,'video',0);locked.locked=true;
 const events=[first,second,keyed,audio,locked];
 const moved=shiftEventsPosition(events,[first.id,second.id,keyed.id,audio.id,locked.id],.05,.1,ticks(2.5));
 assert.equal(moved,3,'solo se mueven los tres visuales desbloqueados');
 assert.ok(near(first.transform.x,.15),'el primer evento suma dx');
 assert.ok(near(first.transform.y,.3),'y dy');
 assert.ok(near(second.transform.x,.35));
 assert.ok(near(second.transform.y,.5));
 const atCursor=pose(keyed,ticks(2.5));
 assert.ok(near(atCursor.x,.55),'el evento con claves recibe una clave nueva en el cursor');
 assert.ok(near(atCursor.y,.6));
 assert.ok(near(pose(keyed,0).x,.5)&&near(pose(keyed,ticks(5)).x,.5),'las claves existentes no se mueven');
 assert.ok(near(audio.transform.x,0)&&near(locked.transform.x,0),'audio y bloqueado se quedan igual');
});

test('un desplazamiento nulo no crea claves ni toca nada',()=>{
 const project=newProject();
 const track=newTrack('video');
 const event=newEvent(track.id,'video',0);
 event.keys=[{time:0,...event.transform}];
 const moved=shiftEventsPosition([event],['x'],0,0,ticks(2));
 assert.equal(moved,0);
 assert.equal(event.keys.length,1);
});

test('el desplazamiento se recorta al rango del evento cuando el cursor queda fuera',()=>{
 const project=newProject();
 const track=newTrack('video');
 const event=newEvent(track.id,'video',ticks(10));
 event.keys=[{time:0,...event.transform}];
 shiftEventPosition(event,.1,0,ticks(20));
 assert.equal(event.keys.length,2);
 assert.equal(event.keys[1].time,event.duration,'la clave cae al final del evento');
 assert.ok(near(event.keys[1].x,.1));
});
