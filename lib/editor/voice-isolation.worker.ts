import {isolateVoice} from './voice-isolation';
import {voiceWav} from './voice-preset';

// El aislador corre en un worker: una toma de varios minutos no debe congelar el editor.
self.onmessage = ({data}: {data: {channels: Float32Array[]; rate: number; thresholdDb: number}}) => {
  try {
    const result = isolateVoice(data.channels, data.rate, data.thresholdDb, p => self.postMessage({progress: p}));
    const wav = voiceWav(result.channels, data.rate);
    self.postMessage({wav, gain: result.gain}, {transfer: [wav]});
  } catch (error) {
    self.postMessage({error: error instanceof Error ? error.message : String(error)});
  }
};
