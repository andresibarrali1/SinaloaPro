import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reduceQuietNoise,microphoneError} from '../lib/editor/voice-recording';
test('noise expander attenuates quiet passages and preserves sustained speech levels',()=>{
 const rate=48000,quiet=new Float32Array(rate).fill(.0005),voice=new Float32Array(rate).fill(.2);
 reduceQuietNoise(quiet,rate,-48);reduceQuietNoise(voice,rate,-48);
 // El suelo es 0,02: las pausas quedan a −34 dB, bastante más limpias que con el 0,06 anterior.
 assert.ok(Math.abs(quiet[rate-1])<.00002,`la pausa queda casi en silencio (${Math.abs(quiet[rate-1]).toExponential(2)})`);
 assert.ok(Math.abs(voice[rate-1]-.2)<.001);
});
test('denied or missing microphone errors provide actionable messages',()=>{
 assert.match(microphoneError(new DOMException('denied','NotAllowedError')),/permiso/);
 assert.match(microphoneError(new DOMException('missing','NotFoundError')),/Conecta/);
});
