import {nativeMediaConverter} from './compatible-media';
import { Input, ALL_FORMATS, BlobSource, CanvasSink, AudioBufferSink } from 'mediabunny';
import { Media, ticks, uid } from './project';
import { looksLikeSrt, srtDuration } from './subtitles';
import { peakBuckets } from './waveform';
import { PcmPlan, PCM_MAX_DECIMATION, PCM_PER_FILE_BUDGET, PCM_TOTAL_BUDGET, effectiveSampleRate, pcmBytes, planPcmDecoding } from './pcm-budget';
export type PCM = { channels: Float32Array[]; sampleRate: number };
export type RuntimeMedia = { file: File; input?: Input; canvas?: CanvasSink; image?: ImageBitmap; pcm?: PCM; firstVideo: number; pcmPlan?: PcmPlan };
type AudioTrack = NonNullable<Awaited<ReturnType<Input['getPrimaryAudioTrack']>>>;
/** `withAudio:false` abre el archivo sin decodificar su audio: los picos viajan en el proyecto y el audio se decodifica
 * cuando de verdad hace falta (al reproducir, exportar o transcribir). Sirve para abrir proyectos largos sin agotar la
 * memoria en medios que quizá ni se usan.
 * `requireAudio:true` convierte la falta de memoria en un error en vez de importar el medio en silencio (lo usan el
 * preset de voz y la revinculación, donde un audio que falta cambiaría el resultado sin avisar). */
export type ImportOptions = { withAudio?: boolean; requireAudio?: boolean; onStatus?:(message:string)=>void; converted?:boolean };

/** La memoria del proyecto no da para decodificar el audio de este archivo. */
export class AudioMemoryError extends Error {}

const pcmSize = (pcm?: PCM) => pcm?.channels.reduce((total, channel) => total + channel.byteLength, 0) ?? 0;
const megabytes = (bytes: number) => Math.max(0, Math.round(bytes / 1048576));

export class MediaLibrary {
  items = new Map<string, RuntimeMedia>();
  pcmBytes = 0;
  /** Medios que la línea de tiempo usa: su audio no se libera para hacer sitio. */
  private pinned = new Set<string>();
  /** Medios que siguen en el proyecto. Los que ya no están solo se conservan para poder deshacer. */
  private present = new Set<string>();
  private decoding = new Map<string, Promise<boolean>>();
  /** Serializa las decodificaciones bajo demanda: dos a la vez podrían pasarse del presupuesto antes de sumar bytes. */
  private queue: Promise<unknown> = Promise.resolve();

  dispose() {
    for (const runtime of this.items.values()) {
      runtime.input?.dispose();
      runtime.image?.close();
    }
    this.items.clear();
    this.pcmBytes = 0;
    this.pinned.clear();
    this.present.clear();
    this.decoding.clear();
  }

  /** Declara qué medios están en la línea de tiempo (`pinned`) y cuáles siguen en el proyecto (`present`). */
  setUsage(pinned: Iterable<string>, present: Iterable<string>) {
    this.pinned = new Set(pinned);
    this.present = new Set(present);
  }

  /** Bytes que ocupa el audio ya decodificado de un medio. */
  pcmSizeOf(id: string) {
    return pcmSize(this.items.get(id)?.pcm);
  }

  /** Suelta el audio decodificado de un medio. El archivo se conserva y se puede volver a decodificar con `ensurePcm`. */
  releasePcm(id: string) {
    const runtime = this.items.get(id);
    if (!runtime?.pcm) return 0;
    const bytes = pcmSize(runtime.pcm);
    runtime.pcm = undefined;
    this.pcmBytes = Math.max(0, this.pcmBytes - bytes);
    return bytes;
  }

  /**
   * Hace sitio liberando el audio de los medios que la línea de tiempo no está usando: primero los que ya salieron del
   * proyecto (solo se guardaban para deshacer) y después los que siguen en la biblioteca pero no tienen ningún evento.
   * No toca los medios en uso, así que la reproducción y la exportación siguen sonando igual.
   */
  releaseUnusedPcm() {
    let freed = 0;
    for (const [id, runtime] of this.items) {
      if (runtime.pcm && !this.pinned.has(id) && !this.present.has(id)) freed += this.releasePcm(id);
    }
    for (const [id, runtime] of this.items) {
      if (runtime.pcm && !this.pinned.has(id)) freed += this.releasePcm(id);
    }
    return freed;
  }

  async import(file: File, id = uid(), preserveAudioRate = false, options?: ImportOptions): Promise<Media> {
    if (!file.size) throw new Error(`${file.name}: archivo vacío.`);
    const meta: Media = { id, name: file.name, size: file.size, modified: file.lastModified, kind: 'video', duration: 0, width: 0, height: 0, hasAudio: false, mime: file.type };
    let image: ImageBitmap | undefined;
    // Los subtítulos no son un contenedor de audio/vídeo: se leen como texto y se guardan como medio de
    // subtítulos, para poder insertarlos en la línea de tiempo con doble clic.
    if (/\.(srt|vtt)$/i.test(file.name) || file.type === 'text/plain') {
      const text = await file.text();
      if (!looksLikeSrt(file.name, text)) throw new Error(`${file.name}: no parece un archivo de subtítulos (.srt).`);
      meta.kind = 'subtitle';
      meta.mime = file.type || 'text/plain';
      meta.text = text;
      meta.duration = ticks(Math.max(1, srtDuration(text)));
      return meta;
    }
    if (file.type.startsWith('image/')) {
      try {
        image = await createImageBitmap(file);
      } catch {
        throw new Error(`${file.name}: imagen dañada o formato no compatible.`);
      }
      meta.kind = 'image';
      meta.duration = ticks(5);
      meta.width = image.width;
      meta.height = image.height;
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 90;
      c.getContext('2d')!.drawImage(image, 0, 0, 160, 90);
      meta.thumbnail = c.toDataURL('image/jpeg', .65);
      this.replace(id, { file, image, firstVideo: 0 });
      return meta;
    }
    const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
    try {
      if (!await input.canRead()) throw new Error('Contenedor desconocido');
      const video = await input.getPrimaryVideoTrack(), audio = await input.getPrimaryAudioTrack();
      if (!video && !audio) throw new Error('No hay pistas de audio o video');
      meta.mime = await input.getMimeType();
      meta.duration = ticks(await input.computeDuration());
      if (!Number.isFinite(meta.duration) || meta.duration <= 0) throw new Error('Duración inválida');
      const runtime: RuntimeMedia = { file, input, firstVideo: 0 };
      if (video) {
        if (!await video.canDecode()) throw new Error(`El navegador no puede decodificar el video (${await video.getCodec()})`);
        runtime.canvas = new CanvasSink(video, { poolSize: 3 });
        runtime.firstVideo = await video.getFirstTimestamp();
        const frame = await runtime.canvas.getCanvas(runtime.firstVideo);
        if (!frame) throw new Error('No se pudo decodificar el primer fotograma');
        meta.width = video.displayWidth;
        meta.height = video.displayHeight;
        const c = document.createElement('canvas');
        c.width = 160;
        c.height = 90;
        c.getContext('2d')!.drawImage(frame.canvas, 0, 0, 160, 90);
        meta.thumbnail = c.toDataURL('image/jpeg', .7);
      } else meta.kind = 'audio';
      if (audio) {
        meta.hasAudio = true;
        if (options?.withAudio !== false) {
          if (!await audio.canDecode()) throw new Error(`El navegador no puede decodificar el audio (${await audio.getCodec()})`);
          try {
            const decoded = await this.decodePcm(audio, await input.computeDuration(), preserveAudioRate, file.name);
            const pcm = decoded.pcm;
            runtime.pcm = pcm;
            runtime.pcmPlan = decoded.plan;
            meta.channelPeaks = pcm.channels.map(canal => peakBuckets(canal));
            meta.peaks = meta.channelPeaks[0];
          } catch (error) {
            // Sin memoria el archivo se importa igual, sin audio y con aviso: bloquear la importación no arregla la
            // memoria y deja al usuario sin poder montar. Quien necesita el audio para trabajar (preset de voz, una
            // revinculación) pide `requireAudio` y recibe el error.
            if (!(error instanceof AudioMemoryError) || options?.requireAudio) throw error;
          }
        }
      }
      this.replace(id, runtime);
      return meta;
    } catch (error) {
      input.dispose();
      const message = error instanceof Error ? error.message : 'no se pudo leer';
      const convert=nativeMediaConverter();
      if(!options?.converted&&convert&&message.includes('no puede decodificar')){
        const compatible=await convert(file,options?.onStatus);
        return this.import(compatible,id,preserveAudioRate,{...options,converted:true});
      }
      // El aviso de memoria ya dice qué hacer; no tiene sentido añadirle el consejo de convertir el archivo.
      if (message.includes('No hay memoria para el audio')) throw error;
      throw new Error(`${file.name}: ${message}. Prueba convertirlo a MP4 H.264/AAC o WebM VP9/Opus.`);
    }
  }

  /** Decodifica el audio de un medio que se abrió sin él (o cuyo audio se liberó para hacer sitio). */
  async ensurePcm(id: string): Promise<boolean> {
    const runtime = this.items.get(id);
    if (!runtime) return false;
    if (runtime.pcm) return true;
    const running = this.decoding.get(id);
    if (running) return running;
    const job = this.enqueue(async () => {
      try {
        const input = runtime.input;
        if (!input) return false;
        const audio = await input.getPrimaryAudioTrack();
        if (!audio || !await audio.canDecode()) return false;
        const { pcm } = await this.decodePcm(audio, await input.computeDuration(), false, runtime.file.name, runtime.pcmPlan);
        runtime.pcm = pcm;
        this.pcmBytes += pcmSize(pcm);
        return true;
      } catch {
        return false;
      }
    }).finally(() => this.decoding.delete(id));
    this.decoding.set(id, job);
    return job;
  }

  /** Prepara el audio de esos medios; devuelve los identificadores que no cupieron en el presupuesto. */
  async ensureAudio(ids: Iterable<string>): Promise<string[]> {
    const failed: string[] = [];
    for (const id of new Set(ids)) {
      if (!this.items.has(id) || this.items.get(id)?.pcm) continue;
      try {
        if (!await this.ensurePcm(id)) failed.push(id);
      } catch {
        failed.push(id);
      }
    }
    return failed;
  }

  replace(id: string, value: RuntimeMedia) {
    const old = this.items.get(id);
    if (old) {
      old.input?.dispose();
      old.image?.close();
      this.pcmBytes = Math.max(0, this.pcmBytes - pcmSize(old.pcm));
    }
    this.items.set(id, value);
    this.pcmBytes += pcmSize(value.pcm);
  }

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job, job);
    this.queue = run.then(() => undefined, () => undefined);
    return run;
  }

  /**
   * Elige cómo decodificar para que quepa: primero respeta el plan con el que ya se había decodificado (o la frecuencia
   * completa si se pidió conservarla) y, si no cabe, libera el audio que no está en uso y reduce lo justo. Si ni siquiera
   * cabe en mono a la frecuencia mínima, se dice con cifras en vez de intentarlo y quedarse sin memoria.
   */
  private async decodePcm(audio: AudioTrack, duration: number, preserveAudioRate: boolean, name: string, preferred?: PcmPlan): Promise<{ pcm: PCM; plan: PcmPlan }> {
    const rate = audio.sampleRate;
    const channels = Math.max(1, Math.min(2, audio.numberOfChannels));
    const wanted = preferred ? pcmBytes(duration, rate, preferred.channels, preferred.step) : pcmBytes(duration, rate, channels, 1);
    const fit = (candidate?: PcmPlan | null) => candidate && candidate.bytes + this.pcmBytes <= PCM_TOTAL_BUDGET && candidate.bytes <= PCM_PER_FILE_BUDGET ? candidate : undefined;
    // Un archivo importado conserva su plan si cabe; si no, se libera primero el audio que la línea de tiempo no usa.
    let plan = fit(preferred);
    if (!plan && PCM_TOTAL_BUDGET - this.pcmBytes < Math.min(PCM_PER_FILE_BUDGET, wanted)) this.releaseUnusedPcm();
    plan = fit(preferred) ?? fit(this.computePlan(duration, rate, channels, preserveAudioRate));
    if (!plan) {
      this.releaseUnusedPcm();
      plan = fit(this.computePlan(duration, rate, channels, preserveAudioRate));
    }
    if (!plan) throw this.budgetError(name, rate);
    return { pcm: await decodePcmAudio(audio, duration, plan), plan };
  }

  private computePlan(duration: number, rate: number, channels: number, preserveAudioRate: boolean): PcmPlan | null {
    const budget = Math.min(PCM_PER_FILE_BUDGET, Math.max(0, PCM_TOTAL_BUDGET - this.pcmBytes));
    const complete = pcmBytes(duration, rate, channels, 1);
    if (preserveAudioRate && complete <= budget) return { step: 1, channels, bytes: complete };
    return planPcmDecoding(duration, rate, channels, budget);
  }

  private budgetError(name: string, rate: number) {
    const minimal = Math.round(effectiveSampleRate(rate, PCM_MAX_DECIMATION));
    return new AudioMemoryError(
      `No hay memoria para el audio de «${name}»: el proyecto ya usa ${megabytes(this.pcmBytes)} MB de ${megabytes(PCM_TOTAL_BUDGET)} MB y ni siquiera cabe en la calidad mínima (${minimal} Hz mono). ` +
      'Elimina del proyecto los medios que no uses o divide el vídeo en partes.',
    );
  }
}

/**
 * Decodifica el audio entero en memoria para que el mezclador pueda leer cualquier instante. El plan decide si se reduce
 * la frecuencia (promediando muestras, factor potencia de 2) y si se mezcla a mono para que el archivo quepa; antes, un
 * vídeo de más de ~11 minutos en estéreo 48 kHz no se podía importar.
 */
export async function decodePcmAudio(
  audio: AudioTrack,
  duration: number,
  plan: Pick<PcmPlan, 'step' | 'channels'>,
): Promise<PCM> {
  const rate = audio.sampleRate;
  const count = Math.max(1, Math.min(2, Math.floor(plan.channels) || 1));
  const step = Math.max(1, Math.floor(plan.step) || 1);
  const outRate = effectiveSampleRate(rate, step);
  const length = Math.max(1, Math.ceil(duration * outRate));
  const channels = Array.from({ length: count }, () => new Float32Array(length));
  const acc = new Float64Array(count);
  let bucket = -1;
  let muestras = 0;
  let decoded = false;
  const volcar = () => {
    if (bucket >= 0 && muestras > 0 && bucket < length) {
      for (let ch = 0; ch < count; ch++) channels[ch][bucket] = acc[ch] / muestras;
    }
  };
  for await (const { buffer, timestamp } of new AudioBufferSink(audio).buffers()) {
    decoded = true;
    const base = Math.round(timestamp * rate);
    const fuente = Array.from({ length: count }, (_, ch) => {
      // A mono: se promedian los canales, que es como se oye el material centrado y no pierde nada.
      if (count === 1 && buffer.numberOfChannels > 1) {
        const left = buffer.getChannelData(0), right = buffer.getChannelData(1), mono = new Float32Array(buffer.length);
        for (let i = 0; i < buffer.length; i++) mono[i] = (left[i] + right[i]) / 2;
        return mono;
      }
      return buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1));
    });
    for (let i = 0; i < buffer.length; i++) {
      const destino = Math.floor((base + i) / step);
      if (destino >= length) break;
      if (destino !== bucket) {
        volcar();
        bucket = destino;
        acc.fill(0);
        muestras = 0;
      }
      for (let ch = 0; ch < count; ch++) acc[ch] += fuente[ch][i];
      muestras++;
    }
    if (bucket >= length) break;
  }
  volcar();
  if (!decoded) throw new Error('No se pudo decodificar el audio');
  return { channels, sampleRate: outRate };
}
