import test from 'node:test';
import assert from 'node:assert/strict';
import { snapAxis } from '../lib/editor/preview-guides';

test('el centro tiene prioridad cuando otro borde toca los tercios',()=>{
  assert.equal(snapAxis(72,122,216,1)?.guide,.5);
});

test('la distancia de atracción y liberación permanece constante con zoom',()=>{
  for (const scale of [.5,1,3]) {
    const near = snapAxis(14*scale,100+14*scale,1920,scale);
    assert.equal(near?.offset,-14*scale);
    assert.equal(snapAxis(20*scale,100+20*scale,1920,scale),undefined);
    assert.equal(snapAxis(20*scale,100+20*scale,1920,scale,near)?.guide,0);
    assert.equal(snapAxis(22*scale,100+22*scale,1920,scale,near),undefined);
  }
});

test('atrae bordes y centros a los tercios y al extremo del cuadro',()=>{
  assert.equal(snapAxis(632,751,1920,1)?.offset,8);
  assert.equal(snapAxis(1235,1335,1920,1)?.offset,-5);
  assert.equal(snapAxis(1750,1924,1920,1)?.offset,-4);
});
