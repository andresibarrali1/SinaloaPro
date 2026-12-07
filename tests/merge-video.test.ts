import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newProject,newEvent,ticks,type Media} from '../lib/editor/project';
import {mergeVideoPlan,replaceWithMergedVideo} from '../lib/editor/merge-video';
test('merge preserves timing, linked audio and effects, without changing the source project',()=>{
 const p=newProject();const a=newEvent(p.tracks[1].id,'video',ticks(2),ticks(3));a.group='linked';a.fadeOut=ticks(.5);
 const b=newEvent(p.tracks[1].id,'color',ticks(4),ticks(2));b.fadeIn=ticks(1);b.transition='wipe-from-left';
 const audio=newEvent(p.tracks[2].id,'audio',ticks(2),ticks(3));audio.group='linked';
 const other=newEvent(p.tracks[0].id,'text',0,ticks(1));p.events=[a,b,audio,other];p.master={gain:.5,pan:.2};
 const plan=mergeVideoPlan(p,[a.id,b.id]);assert.equal(plan.start,ticks(2));assert.equal(plan.end,ticks(6));assert.equal(plan.snapshot.events.length,3);assert.deepEqual(plan.snapshot.events[1],b);assert.equal(plan.hasAudio,true);assert.deepEqual(plan.snapshot.master,{gain:1,pan:0});
 const media={id:'merged',kind:'video',name:'merged.mp4',duration:ticks(4),hasAudio:true} as Media;
 const result=replaceWithMergedVideo(p,plan,media);assert.equal(p.events.length,4);assert.equal(result.project.events.length,3);assert.ok(result.project.events.some(e=>e.id===other.id));
 const video=result.project.events.find(e=>e.id===result.videoId)!;assert.equal(video.start,ticks(2));assert.equal(video.duration,ticks(4));assert.equal(video.keys.length,0);assert.equal(video.fadeIn,0);assert.deepEqual(result.project.master,p.master);
});
test('invalid or locked selections never produce a merge plan',()=>{
 const p=newProject();const a=newEvent(p.tracks[0].id,'color');const b=newEvent(p.tracks[0].id,'color');b.locked=true;p.events=[a,b];
 assert.throws(()=>mergeVideoPlan(p,[a.id]));assert.throws(()=>mergeVideoPlan(p,[a.id,b.id]));
});
