import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ticks,newProject,newEvent,split} from '../lib/editor/project';
import {activeCaptionWord,viralPopScale} from '../lib/editor/viral-captions';
import {wrapLines,buildFont} from '../lib/editor/titles';
import {VIRAL_TEXT_PRESETS,applyTextPreset} from '../lib/editor/text-presets';
import {subtitleEvents} from '../lib/editor/subtitles';
import {validateProject} from '../lib/editor/validation';

test('viral pop is exactly 80%, 120%, 100% and settles after 0.2 s',()=>{
 assert.equal(viralPopScale(0),.8);assert.ok(Math.abs(viralPopScale(ticks(.1))-1.2)<1e-9);assert.equal(viralPopScale(ticks(.2)),1);assert.equal(viralPopScale(ticks(1)),1);
 for(let i=0;i<=200;i++)assert.ok(viralPopScale(ticks(i/1000))>=.8&&viralPopScale(ticks(i/1000))<=1.201);
});
test('six viral presets have bounded lines, requested colors, typography and placement',()=>{
 assert.equal(VIRAL_TEXT_PRESETS.length,6);
 for(const preset of VIRAL_TEXT_PRESETS){const original=newEvent('text','text',ticks(2),ticks(4));original.text='La forma MÁS FÁCIL de usar DEEPSEEK en tu MÓVIL';original.transform.y=.34;
  const e=applyTextPreset(original,preset.id);assert.equal(e.transform.y,-.08);assert.equal(e.transform.x,0);assert.equal(e.start,original.start);assert.equal(e.text,original.text);assert.equal(e.color,'#ffffff');assert.equal(e.highlightColor,'#ffd600');assert.ok(e.outlineWidth!>=8&&e.outlineWidth!<=12);
  assert.ok(buildFont(e.font,100,true).startsWith('800 '));assert.ok(wrapLines(e.text,10000,t=>t.length,e.captionWords).every(line=>line.split(/\s+/).length<=4));
 }
});
test('actual word timings support uneven speech, gaps, splitting, saving and edited text',()=>{
 const p=newProject();p.width=1080;p.height=1920;
 const words=[{text:'Hola',start:5,end:5.2},{text:'DEEPSEEK',start:5.8,end:6.5},{text:'móvil',start:6.6,end:7}];
 const [e]=subtitleEvents(p,[{text:'Hola DEEPSEEK móvil',start:5,end:7}],undefined,'viral-impacto',words);p.events.push(e);
 assert.equal(activeCaptionWord(e,ticks(.1)).activeWord,0);assert.equal(activeCaptionWord(e,ticks(.5)).activeWord,-1);assert.equal(activeCaptionWord(e,ticks(.9)).activeWord,1);
 assert.equal(activeCaptionWord(e,ticks(1.8)).activeWord,2);assert.equal(activeCaptionWord(e,ticks(.9)).activeMix,1);
 const saved=validateProject(JSON.parse(JSON.stringify(p)));assert.deepEqual(saved.events[0].wordTimings,e.wordTimings);
 split(p,[e.id],ticks(6));const right=p.events.find(item=>item.start===ticks(6))!;assert.equal(activeCaptionWord(right,ticks(.1)).activeWord,1);
 const edited={...e,text:'Nuevo texto'};assert.equal(activeCaptionWord(edited,ticks(1.5)).activeWord,1);
});
