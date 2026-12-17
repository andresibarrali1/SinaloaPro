// Presupuesto de memoria del audio: comprueba el factor de reducción que se aplica a los archivos largos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PCM_MAX_DECIMATION,
  PCM_SAMPLE_BYTES,
  PCM_TOTAL_BUDGET,
  PCM_PER_FILE_BUDGET,
  audioDecimationStep,
  effectiveSampleRate,
  pcmBytes,
  planPcmDecoding,
} from '../lib/editor/pcm-budget';

const RATE = 48000;

test('un archivo corto se decodifica tal cual', () => {
  assert.equal(audioDecimationStep(60, RATE, 2), 1, 'un minuto estéreo sobra de sobra');
  assert.equal(pcmBytes(60, RATE, 2), 60 * RATE * 2 * PCM_SAMPLE_BYTES);
});

test('un audio que excede el presupuesto por archivo se reduce', () => {
  // 20 min estéreo 48 kHz en Int16 exceden los 192 MiB por archivo.
  const segundos = 20 * 60;
  const completo = pcmBytes(segundos, RATE, 2);
  assert.ok(completo > PCM_PER_FILE_BUDGET, `el caso de antes: ${completo} bytes`);
  const paso = audioDecimationStep(segundos, RATE, 2);
  assert.ok(paso > 1, `hay que reducir: paso ${paso}`);
  assert.ok(pcmBytes(segundos, RATE, 2, paso) <= PCM_PER_FILE_BUDGET, 'y cabe en el presupuesto');
});

test('un audio de una hora se reduce lo necesario, sin pasarse del tope', () => {
  const paso = audioDecimationStep(3600, RATE, 2);
  assert.ok(paso >= 4 && paso <= PCM_MAX_DECIMATION, `paso razonable: ${paso}`);
  assert.ok(pcmBytes(3600, RATE, 2, paso) <= PCM_PER_FILE_BUDGET);
  assert.ok(effectiveSampleRate(RATE, paso) >= 24000 / 8, 'la frecuencia resultante sigue siendo audible');
});

test('archivos gigantes se quedan en la reducción máxima', () => {
  const paso = audioDecimationStep(8 * 3600, RATE, 2);
  assert.equal(paso, PCM_MAX_DECIMATION);
});

test('la reducción es potencia de dos y la frecuencia resultante es coherente', () => {
  for (const segundos of [60, 600, 1200, 3600, 7200]) {
    const paso = audioDecimationStep(segundos, RATE, 2);
    assert.equal(Math.log2(paso) % 1, 0, `potencia de dos: ${paso}`);
    assert.equal(effectiveSampleRate(RATE, paso), RATE / paso);
  }
});

test('plan: un archivo corto entra intacto, en estéreo', () => {
  const plan = planPcmDecoding(60, RATE, 2, PCM_PER_FILE_BUDGET);
  assert.deepEqual(plan, { step: 1, channels: 2, bytes: pcmBytes(60, RATE, 2) });
});

test('plan: un archivo largo reduce la frecuencia antes que los canales', () => {
  const plan = planPcmDecoding(3600, RATE, 2, PCM_PER_FILE_BUDGET);
  assert.ok(plan, 'una hora tiene que caber');
  assert.equal(plan!.channels, 2, 'mientras quepa en estéreo no se pierde el estéreo');
  assert.ok(plan!.step > 1 && plan!.step <= PCM_MAX_DECIMATION);
  assert.ok(plan!.bytes <= PCM_PER_FILE_BUDGET);
  assert.equal(plan!.bytes, pcmBytes(3600, RATE, 2, plan!.step));
});

test('plan: si en estéreo no cabe ni con la reducción máxima, se mezcla a mono', () => {
  // El presupuesto es justo lo que ocupa una hora en mono a 1/16: en estéreo ocupa el doble.
  const presupuesto = pcmBytes(3600, RATE, 1, PCM_MAX_DECIMATION);
  const plan = planPcmDecoding(3600, RATE, 2, presupuesto);
  assert.ok(plan, 'en mono sí cabe');
  assert.equal(plan!.channels, 1);
  assert.equal(plan!.step, PCM_MAX_DECIMATION);
  assert.ok(plan!.bytes <= presupuesto);
});

test('plan: sin sitio ni para mono a la frecuencia mínima no hay plan que ofrecer', () => {
  assert.equal(planPcmDecoding(3600, RATE, 2, 1024), null);
  assert.equal(planPcmDecoding(1, RATE, 2, -1), null);
});

test('varios recursos que suman 90 minutos caben sin reducir la frecuencia',()=>{
  const bytes=pcmBytes(10*60,RATE,2);
  assert.ok(bytes<=PCM_PER_FILE_BUDGET);
  assert.ok(bytes*9<=PCM_TOTAL_BUDGET);
  assert.equal(planPcmDecoding(10*60,RATE,2,PCM_TOTAL_BUDGET-bytes*8)?.step,1);
});
