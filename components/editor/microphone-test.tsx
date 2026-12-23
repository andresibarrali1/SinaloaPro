import {useLayoutEffect, useRef, useState} from 'react';
import {Mic, Play, RotateCcw, Square, X} from 'lucide-react';
import {connectScreenMicFilters, requestScreenMic} from '@/lib/editor/screen-microphone';
import type {MicFilters} from '@/lib/editor/screen-recording';
import {microphoneError, prepareVoiceRecording, type VoiceFilters} from '@/lib/editor/voice-recording';
import {isolateVoiceFile} from '@/lib/editor/voice-isolation-client';
import './microphone-test.css';

const seconds = 6;
type Phase = 'idle'|'requesting'|'recording'|'finishing'|'review';

function InputMeter({analyser}:{analyser:AnalyserNode}) {
  const [db,setDb]=useState(-60);
  useLayoutEffect(()=>{
    const samples=new Float32Array(analyser.fftSize);
    let displayed=-60;
    const timer=window.setInterval(()=>{
      analyser.getFloatTimeDomainData(samples);
      let peak=0;
      for(const sample of samples)peak=Math.max(peak,Math.abs(sample));
      // Ataque inmediato y caída de 40 dB por segundo para leer los picos breves.
      displayed=Math.max(-60,displayed-2,Math.min(0,20*Math.log10(peak)));
      setDb(Math.round(displayed));
    },50);
    return ()=>window.clearInterval(timer);
  },[analyser]);
  const label=db<=-60?'Sin señal':db>=-3?'Nivel muy alto':db<-36?'Nivel bajo':'Nivel de entrada';
  const value=db<=-60?'≤ −60 dBFS':db+' dBFS';
  return <div className="mic-test-level" data-hot={db>=-3}>
    <div><span>{label}</span><strong>{value}</strong></div>
    <div className="mic-test-bar" role="meter" aria-label="Nivel de entrada del micrófono"
      aria-valuemin={-60} aria-valuemax={0} aria-valuenow={db} aria-valuetext={label+', '+value}>
      <div style={{clipPath:'inset(0 '+(-db/60*100)+'% 0 0)'}}/>
    </div>
  </div>;
}

type TestProps = {device:string} & (
  | {voiceFilters:VoiceFilters}
  | {filters:MicFilters; getStream:()=>MediaStream|null; muted:boolean}
);

export function MicrophoneTest(props:TestProps) {
  const muted='muted' in props && props.muted;
  const [phase,setPhase]=useState<Phase>('idle');
  const [remaining,setRemaining]=useState(seconds);
  const [meter,setMeter]=useState<AnalyserNode|null>(null);
  const [playing,setPlaying]=useState<boolean|null>(null);
  const [error,setError]=useState('');
  const sample=useRef<Blob|null>(null);
  const recorder=useRef<MediaRecorder|null>(null);
  const operation=useRef<AbortController|null>(null);

  function cancel() {
    operation.current?.abort();
    operation.current=null;
    recorder.current=null;
  }
  useLayoutEffect(()=>cancel,[]);

  function clear() {
    cancel();
    setMeter(null);
    sample.current=null;
    setPlaying(null);
    setError('');
    setPhase('idle');
  }
  function stop() {
    if(recorder.current?.state==='recording'){
      setPhase('finishing');
      recorder.current.stop();
    }
  }

  async function record() {
    clear();
    const controller=new AbortController();
    operation.current=controller;
    const {signal}=controller;
    setPhase('requesting');
    try {
      if(!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder==='undefined')
        throw new Error('Este navegador no permite probar el micrófono.');
      // Si la pantalla ya está preparada, liberar solo el clon de la prueba.
      const live='getStream' in props ? props.getStream() : null;
      const stream=live?.active ? live.clone() : await requestScreenMic(props.device);
      const release=()=>stream.getTracks().forEach(track=>track.stop());
      if(signal.aborted){release();return;}
      signal.addEventListener('abort',release,{once:true});
      // Medir la entrada original sin enviarla a los altavoces ni alterar la toma.
      const context=new AudioContext();
      signal.addEventListener('abort',()=>{void context.close();},{once:true});
      await context.resume();
      if(signal.aborted)return;
      const analyser=context.createAnalyser();
      analyser.fftSize=context.sampleRate>48000?8192:4096;
      context.createMediaStreamSource(stream).connect(analyser);
      setMeter(analyser);
      const capture=new MediaRecorder(stream);
      recorder.current=capture;
      const chunks:Blob[]=[];
      capture.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      capture.onerror=()=>{
        if(signal.aborted)return;
        clear();
        setError('No se pudo grabar la prueba. Revisa el micrófono.');
      };
      capture.onstop=()=>{
        if(signal.aborted)return;
        cancel();
        setMeter(null);
        if(!chunks.length){setError('No se recibió audio. Vuelve a probar.');setPhase('idle');return;}
        sample.current=new Blob(chunks,{type:capture.mimeType});
        setPhase('review');
      };
      capture.start();
      setPhase('recording');
      setRemaining(seconds);
      const started=performance.now();
      const timer=window.setInterval(()=>{
        const left=seconds-Math.floor((performance.now()-started)/1000);
        if(left<=0)stop();
        else setRemaining(left);
      },200);
      signal.addEventListener('abort',()=>{
        window.clearInterval(timer);
        if(capture.state!=='inactive')capture.stop();
      },{once:true});
    } catch(reason) {
      if(signal.aborted)return;
      clear();
      setError(microphoneError(reason));
    }
  }

  async function listen(noise:boolean) {
    const blob=sample.current;
    if(!blob)return;
    cancel();
    setError('');
    setPlaying(null);
    if(playing===noise)return;
    const controller=new AbortController();
    operation.current=controller;
    const {signal}=controller;
    setPlaying(noise);
    try {
      const audio=new AudioContext();
      signal.addEventListener('abort',()=>{void audio.close();},{once:true});
      await audio.resume();
      if(signal.aborted)return;
      const source=audio.createBufferSource();
      let tail:AudioNode=source;
      if('voiceFilters' in props){
        // El estudio aplica la limpieza al WAV ya procesado, igual que al guardar la toma.
        const decoder=new OfflineAudioContext(1,1,48000);
        const raw=await decoder.decodeAudioData(await blob.arrayBuffer());
        if(signal.aborted)return;
        const settings=props.voiceFilters;
        let wav=await prepareVoiceRecording(raw,{...settings,gate:false});
        if(signal.aborted)return;
        if(noise)wav=await isolateVoiceFile(new File([wav],'prueba.wav',{type:'audio/wav'}),signal,()=>{},settings.threshold);
        if(signal.aborted)return;
        source.buffer=await audio.decodeAudioData(await wav.arrayBuffer());
      }else{
        source.buffer=await audio.decodeAudioData(await blob.arrayBuffer());
        if(signal.aborted)return;
        tail=(await connectScreenMicFilters(source,{...props.filters,noise})).tail;
      }
      if(signal.aborted)return;
      tail.connect(audio.destination);
      source.onended=()=>{
        if(signal.aborted)return;
        // Dejar salir la última ventana del procesador antes de cerrar la escucha.
        window.setTimeout(()=>{if(!signal.aborted){cancel();setPlaying(null);}},60);
      };
      source.start();
    } catch(reason) {
      if(signal.aborted)return;
      cancel();
      setPlaying(null);
      setError(reason instanceof Error ? reason.message : 'No se pudo reproducir la muestra.');
    }
  }

  return <div className="mic-test" role="group" aria-label="Prueba de micrófono">
    {phase==='idle' ? <button type="button" onClick={()=>void record()}><Mic size={15}/>Probar micrófono</button>
      : phase==='review' ? <>
        <div className="mic-test-row">
          <strong>Compara tu voz</strong>
          <button type="button" onClick={()=>void record()}><RotateCcw size={13}/>Repetir</button>
          <button type="button" onClick={clear} aria-label="Descartar prueba" title="Descartar prueba"><X size={15}/></button>
        </div>
        <div className="mic-test-row">
          {[false,true].map(noise=><button type="button" key={String(noise)} aria-pressed={playing===noise}
            onClick={()=>void listen(noise)}>
            {playing===noise?<Square size={13}/>:<Play size={13}/>}{noise?'Con «Solo mi voz»':'Sin «Solo mi voz»'}
          </button>)}
        </div>
        <small>Los demás filtros se mantienen en ambas versiones. La prueba no se guarda.</small>
      </> : <div className="mic-test-row">
        <strong role="status">{phase==='recording' ? 'Habla ahora · '+remaining+' s' : phase==='requesting'?'Solicitando micrófono…':'Preparando audio…'}</strong>
        {phase==='recording' ? <button type="button" onClick={stop}><Square size={13}/>Detener prueba</button>
          : <button type="button" onClick={clear}>Cancelar prueba</button>}
      </div>}
    {phase==='recording'&&meter&&<InputMeter analyser={meter}/>}
    {phase==='idle'&&<small>Graba hasta 6 segundos para comparar el sonido.</small>}
    {muted&&<small>El micrófono está silenciado para la grabación de pantalla. La prueba se escuchará igualmente.</small>}
    {error&&<small role="alert">{error}</small>}
  </div>;
}
