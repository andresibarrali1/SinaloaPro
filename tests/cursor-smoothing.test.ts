import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCursorFollower} from '../lib/editor/cursor-follow';
const monitor={name:'test',x:0,y:0,width:1920,height:1080};
test('small pointer motions leave the framing completely stationary',()=>{
 const advance=createCursorFollower(1920,1080,monitor,{x:960,y:540},2);
 for(let i=0;i<120;i++)assert.deepEqual(advance({x:960+Math.sin(i)*100,y:540+Math.cos(i)*60},2,1/60),{x:480,y:270,w:960,h:540});
});
test('fast movement is bounded, remains inside the image and settles without oscillating',()=>{
 const advance=createCursorFollower(1920,1080,monitor,{x:960,y:540},2);let previous=480;
 for(let i=0;i<600;i++){const r=advance({x:1920,y:540},2,1/60);assert.ok(r.x>=previous-1e-8);assert.ok(r.x-previous<=960*.65/60+1e-8);assert.ok(r.x+r.w<=1920+1e-8);previous=r.x;}
 assert.ok(previous>950);
});
test('zoom interpolates and frame rate does not substantially change the movement',()=>{
 const run=(fps:number)=>{const advance=createCursorFollower(1920,1080,monitor,{x:960,y:540},2);let r;for(let i=0;i<fps*2;i++)r=advance({x:1600,y:540},2,1/fps);return r!;};
 assert.ok(Math.abs(run(30).x-run(60).x)<5);
 const advance=createCursorFollower(1920,1080,monitor,{x:960,y:540},1);const r=advance({x:960,y:540},4,1/60);assert.ok(r.w>1600&&r.w<1920);
});
