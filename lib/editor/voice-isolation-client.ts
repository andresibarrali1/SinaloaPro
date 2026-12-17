/** Aplica el aislador de voz (solo voz, sin fondo) a una toma ya preparada. Devuelve un WAV. */
export async function isolateVoiceFile(file: File, signal: AbortSignal, progress: (p: number) => void, thresholdDb: number): Promise<File> {
  if (file.size > 512 * 1024 * 1024) throw new Error('Divide esta grabación antes de aislar la voz: el archivo supera 512 MB.');
  const context = new OfflineAudioContext(2, 1, 48000);
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('No se pudo decodificar la toma para aislar la voz.');
  }
  if (signal.aborted) throw new DOMException('Cancelado', 'AbortError');
  if (decoded.numberOfChannels > 2 || decoded.length * decoded.numberOfChannels * 4 > 384 * 1024 * 1024) {
    throw new Error('El aislador admite mono o estéreo de hasta 384 MB decodificados.');
  }
  const channels = Array.from({length: decoded.numberOfChannels}, (_, index) => decoded.getChannelData(index).slice());
  return await new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./voice-isolation.worker.ts', import.meta.url), {type: 'module'});
    const cleanup = () => {
      worker.terminate();
      signal.removeEventListener('abort', cancel);
    };
    const cancel = () => {
      cleanup();
      reject(new DOMException('Cancelado', 'AbortError'));
    };
    signal.addEventListener('abort', cancel, {once: true});
    worker.onerror = () => {
      cleanup();
      reject(new Error('No se pudo aislar la voz de la toma.'));
    };
    worker.onmessage = ({data}) => {
      if (data.error) {
        cleanup();
        reject(new Error(data.error));
      } else if (data.wav) {
        cleanup();
        resolve(new File([data.wav], file.name.replace(/\.[^.]+$/, '') + ' — solo voz.wav', {type: 'audio/wav'}));
      } else {
        progress(data.progress);
      }
    };
    try {
      worker.postMessage({channels, rate: decoded.sampleRate, thresholdDb}, channels.map(channel => channel.buffer));
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}
