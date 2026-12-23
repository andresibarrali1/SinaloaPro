import {test, expect} from '@playwright/test';

test('la limpieza en directo conserva voz suave y consonantes y reduce respiraciones largas', async ({page})=>{
  await page.goto('/?bienvenida=no');
  for(const rate of [44100,48000]){
    const levels=await page.evaluate(async rate=>{
      const ctx=new OfflineAudioContext(1,rate*4,rate);
      await ctx.audioWorklet.addModule('/worklets/mic-denoise.js');
      const buffer=ctx.createBuffer(1,rate*4,rate), input=buffer.getChannelData(0);
      let seed=23;
      for(let i=0;i<input.length;i++){
        const t=i/rate,phase=2*Math.PI*210*t;
        const gain=t<.5||(t>2.75&&t<3.4) ? .15 : t>1.4&&t<1.7 ? .004 : 0;
        const air=(t>2.08&&t<2.48)||(t>2.68&&t<2.75) ? .018 : 0;
        const random=((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**31)-1;
        input[i]=random*(.004+air)+gain*(Math.sin(phase)+.4*Math.sin(2*phase));
      }
      const source=ctx.createBufferSource();
      source.buffer=buffer;
      const filter=new AudioWorkletNode(ctx,'mic-denoise',{parameterData:{noise:1,breaths:1,threshold:-48}});
      source.connect(filter).connect(ctx.destination);
      source.start();
      const output=(await ctx.startRendering()).getChannelData(0);
      function ratio(a:number,b:number){
        let before=0,after=0;
        for(let i=Math.round(rate*a);i<Math.round(rate*b);i++){
          before+=input[i]**2;
          after+=output[i+1023]**2;
        }
        return Math.sqrt(after/before);
      }
      return {first:ratio(.03,.44),soft:ratio(1.43,1.67),air:ratio(2.31,2.45),consonant:ratio(2.70,2.74)};
    },rate);
    expect(levels.first).toBeGreaterThan(.8);
    expect(levels.soft).toBeGreaterThan(.6);
    expect(levels.air).toBeLessThan(.32);
    expect(levels.consonant).toBeGreaterThan(.65);
  }
});

test('el worklet de aislamiento reduce el fondo y conserva la voz', async ({page}) => {
  await page.goto('/?bienvenida=no');
  const result = await page.evaluate(async () => {
    const rate = 48000;
    const seconds = 4;
    const context = new OfflineAudioContext(1, rate * seconds, rate);
    await context.audioWorklet.addModule('/worklets/mic-denoise.js');
    const buffer = context.createBuffer(1, rate * seconds, rate);
    const input = buffer.getChannelData(0);
    let seed = 7;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed / 2 ** 32) * 2 - 1;
    };
    const speaking = (t: number) => (t > 1 && t < 1.85) || (t > 2.55 && t < 3.45);
    for (let i = 0; i < input.length; i++) {
      const t = i / rate;
      const background = random() * 0.02;
      if (!speaking(t)) {
        input[i] = background;
        continue;
      }
      const f0 = 185 + 9 * Math.sin(2 * Math.PI * 2.7 * t);
      const syllable = 0.55 + 0.45 * Math.abs(Math.sin(2 * Math.PI * 3.4 * t));
      input[i] = background + 0.2 * syllable * (Math.sin(2 * Math.PI * f0 * t) + 0.5 * Math.sin(4 * Math.PI * f0 * t) + 0.22 * Math.sin(6 * Math.PI * f0 * t));
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    const node = new AudioWorkletNode(context, 'mic-denoise', {channelCount: 1, channelCountMode: 'explicit'});
    node.parameters.get('threshold')!.value = -48;
    source.connect(node);
    node.connect(context.destination);
    source.start();
    const rendered = await context.startRendering();
    const output = rendered.getChannelData(0);
    const rms = (data: Float32Array, from: number, to: number) => {
      let sum = 0;
      for (let i = from; i < to; i++) sum += data[i] * data[i];
      return Math.sqrt(sum / (to - from));
    };
    return {
      noiseIn: rms(input, rate * 0.2, rate * 0.9),
      noiseOut: rms(output, rate * 0.2, rate * 0.9),
      voiceIn: rms(input, rate * 1.05, rate * 1.8),
      voiceOut: rms(output, rate * 1.05, rate * 1.8),
      pauseOut: rms(output, rate * 2.15, rate * 2.45),
    };
  });
  expect(result.noiseOut, 'el fondo baja al menos 20 dB').toBeLessThan(result.noiseIn * 0.1);
  expect(result.voiceOut, 'la voz se conserva').toBeGreaterThan(result.voiceIn * 0.4);
  expect(result.pauseOut, 'la pausa queda en silencio').toBeLessThan(0.001);
});
