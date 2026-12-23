import {micFilterParameters, type MicFilters} from './screen-recording';

export function requestScreenMic(id:string) {
  return navigator.mediaDevices.getUserMedia({audio:{deviceId:id?{exact:id}:undefined,channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
}

// La escucha y la captura usan el mismo procesamiento, con destinos de audio separados.
export async function connectScreenMicFilters(source: AudioNode, settings: MicFilters, onUnavailable?:()=>void) {
  const audio=source.context;
  const nodes:AudioNode[]=[source];
  let tail=source;
  let denoise:AudioWorkletNode|null=null;
  const parameterData=micFilterParameters(settings);
  if(parameterData){
    try {
      await audio.audioWorklet.addModule('/worklets/mic-denoise.js');
      denoise=new AudioWorkletNode(audio,'mic-denoise',{channelCount:1,channelCountMode:'explicit',parameterData});
      tail.connect(denoise);tail=denoise;nodes.push(denoise);
    } catch {
      if(!onUnavailable)throw new Error('No se pudo cargar el filtro de micrófono para la prueba.');
      onUnavailable();
    }
  }
  if(settings.clarity){
   const high=audio.createBiquadFilter();high.type='highpass';high.frequency.value=85;high.Q.value=.707;
   const presence=audio.createBiquadFilter();presence.type='peaking';presence.frequency.value=3000;presence.Q.value=1;presence.gain.value=3;
   const low=audio.createBiquadFilter();low.type='lowpass';low.frequency.value=12000;low.Q.value=.707;
   tail.connect(high);high.connect(presence);presence.connect(low);tail=low;nodes.push(high,presence,low);
  }
  if(settings.even){
   const compressor=audio.createDynamicsCompressor();
   compressor.threshold.value=-24;compressor.knee.value=12;compressor.ratio.value=3;compressor.attack.value=.008;compressor.release.value=.18;
   tail.connect(compressor);tail=compressor;nodes.push(compressor);
  }
  return {tail,nodes,denoise};
}
