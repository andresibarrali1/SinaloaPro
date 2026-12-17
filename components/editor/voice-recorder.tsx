'use client';
import {restoreWorkspaceWindow} from './workspace-windows';
import {useRecordingIndicator} from './recording-indicator';
import {RecorderDock} from './recorder-dock';
import {Minus} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {Mic,Square,AudioLines,Pause,Play} from 'lucide-react';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {DEFAULT_VOICE_FILTERS,microphoneError,prepareVoiceRecording,type VoiceFilters} from '@/lib/editor/voice-recording';
import {isolateVoiceFile} from '@/lib/editor/voice-isolation-client';
import {download} from '@/lib/editor/storage';

type Phase='idle'|'requesting'|'recording'|'decoding'|'review'|'saving';
export function VoiceRecorder({onClose,onInsert,restoreKey=0}:{onClose:()=>void;onInsert:(file:File)=>Promise<void>;restoreKey?:number}){
 const [minimized,setMinimized]=useState(false);
 useEffect(()=>setMinimized(false),[restoreKey]);
 const [phase,setPhase]=useState<Phase>('idle'),[devices,setDevices]=useState<MediaDeviceInfo[]>([]),[device,setDevice]=useState('');
 const [name,setName]=useState('Grabación de voz'),[filters,setFilters]=useState<VoiceFilters>(DEFAULT_VOICE_FILTERS);
 const [error,setError]=useState(''),[note,setNote]=useState(''),[elapsed,setElapsed]=useState(0),[level,setLevel]=useState(0);
 const [raw,setRaw]=useState<AudioBuffer|null>(null),[result,setResult]=useState<Blob|null>(null),[url,setUrl]=useState(''),[processing,setProcessing]=useState(false),[discard,setDiscard]=useState(false),[cleanup,setCleanup]=useState<number|null>(null),[paused,setPaused]=useState(false);
 const alive=useRef(true),stream=useRef<MediaStream|null>(null),recorder=useRef<MediaRecorder|null>(null),context=useRef<AudioContext|null>(null),timer=useRef<ReturnType<typeof setInterval>|null>(null);
 const startedAt=useRef(0),accumulated=useRef(0),updateRef=useRef<()=>void>(()=>{});
 const stopDevices=()=>{stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;if(timer.current)clearInterval(timer.current);timer.current=null;void context.current?.close();context.current=null;};
 useEffect(()=>{alive.current=true;const refresh=()=>{void navigator.mediaDevices?.enumerateDevices().then(items=>{if(alive.current)setDevices(items.filter(item=>item.kind==='audioinput'));}).catch(()=>{});};refresh();navigator.mediaDevices?.addEventListener('devicechange',refresh);return()=>{alive.current=false;if(recorder.current){recorder.current.onstop=null;if(recorder.current.state!=='inactive')recorder.current.stop();}stopDevices();navigator.mediaDevices?.removeEventListener('devicechange',refresh);};},[]);
 useEffect(()=>{const warn=(e:BeforeUnloadEvent)=>{if(phase!=='idle'){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[phase]);
 useEffect(()=>{
  if(!raw)return;
  let cancelled=false;
  const controller=new AbortController();
  const delay=setTimeout(()=>{
   if(cancelled)return;
   setProcessing(true);setResult(null);setError('');setCleanup(null);
   void prepareVoiceRecording(raw,filters).then(async blob=>{
    if(cancelled)return;
    if(!filters.gate){setResult(blob);return;}
    // Segunda pasada, mucho más potente: aísla la voz y deja las pausas en silencio (worker de aislamiento).
    // El resultado se guarda tal cual en la toma, así que ningún preset posterior se lleva por delante la limpieza.
    setCleanup(0);
    try{
     const cleaned=await isolateVoiceFile(new File([blob],'toma.wav',{type:'audio/wav'}),controller.signal,p=>{if(!cancelled)setCleanup(p);},filters.threshold);
     if(!cancelled)setResult(cleaned);
    }catch{
     if(cancelled||controller.signal.aborted)return;
     setNote('No se pudo aislar la voz en esta toma; se queda la limpieza de pausas. Vuelve a grabarla si quieres el aislamiento fuerte.');
     setResult(blob);
    }
   }).catch(e=>{if(!cancelled)setError(microphoneError(e));}).finally(()=>{if(!cancelled){setProcessing(false);setCleanup(null);}});
  },120);
  return()=>{cancelled=true;controller.abort();clearTimeout(delay);};
 },[raw,filters]);
 useEffect(()=>{if(!result){setUrl('');return;}const next=URL.createObjectURL(result);setUrl(next);return()=>URL.revokeObjectURL(next);},[result]);
 async function start(){
  setError('');setNote('');setPhase('requesting');setRaw(null);setResult(null);setElapsed(0);
  try{
   if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined')throw new Error('La grabación requiere una versión actual del navegador y HTTPS o localhost. En escritorio, actualiza Sinaloa Pro.');
   const input=await navigator.mediaDevices.getUserMedia({audio:{deviceId:device?{exact:device}:undefined,channelCount:1,noiseSuppression:filters.gate,echoCancellation:filters.gate,autoGainControl:false},video:false});
   if(!alive.current){input.getTracks().forEach(track=>track.stop());return;}stream.current=input;
   const settings=input.getAudioTracks()[0].getSettings();setNote(filters.gate?(settings.noiseSuppression?'Aislamiento activo: el sistema ya atenúa el fondo y al terminar se remata en este equipo.':'El sistema no confirmó su reducción de ruido; el aislamiento se aplicará al terminar la toma.'):'Sin aislamiento: la toma guarda todo lo que capte el micrófono.');
   const inputs=await navigator.mediaDevices.enumerateDevices();if(!alive.current){stopDevices();return;}setDevices(inputs.filter(item=>item.kind==='audioinput'));
   const ctx=new AudioContext();context.current=ctx;await ctx.resume();if(!alive.current){stopDevices();return;}
   const meter=ctx.createAnalyser();meter.fftSize=1024;ctx.createMediaStreamSource(input).connect(meter);const values=new Float32Array(meter.fftSize);
   const mime=['audio/webm;codecs=opus','audio/mp4','audio/webm','audio/ogg;codecs=opus'].find(type=>MediaRecorder.isTypeSupported(type));
   const capture=new MediaRecorder(input,mime?{mimeType:mime}:undefined);recorder.current=capture;const chunks:Blob[]=[];let failed=false;
   capture.ondataavailable=e=>{if(e.data.size){chunks.push(e.data);}};
   capture.onerror=()=>{failed=true;stopDevices();if(alive.current){setPaused(false);setError('La captura se interrumpió. Comprueba tu micrófono y vuelve a grabar.');setPhase('idle');}};
   capture.onstop=async()=>{stopDevices();if(!alive.current||failed)return;setPaused(false);setPhase('decoding');setLevel(0);try{const blob=new Blob(chunks,{type:capture.mimeType});if(!blob.size)throw new Error('La grabación está vacía. Graba durante al menos un segundo.');const decoder=new OfflineAudioContext(1,1,48000);const decoded=await decoder.decodeAudioData(await blob.arrayBuffer());if(alive.current){setRaw(decoded);setElapsed(decoded.duration);setPhase('review');}}catch(e){if(alive.current){setError(microphoneError(e));setPhase('idle');}}};
   capture.start(1000);setPhase('recording');setPaused(false);accumulated.current=0;startedAt.current=performance.now();
   input.getAudioTracks()[0].onended=()=>{if(capture.state!=='inactive')capture.stop();};
   updateRef.current=()=>{if(!alive.current)return;meter.getFloatTimeDomainData(values);let peak=0;for(const value of values)peak=Math.max(peak,Math.abs(value));setLevel(peak);const duration=accumulated.current+(performance.now()-startedAt.current)/1000;setElapsed(duration);};
   timer.current=setInterval(updateRef.current,100);
  }catch(e){stopDevices();if(alive.current){setError(microphoneError(e));setPhase('idle');}}
 }
 function pauseRecording(){
  const capture=recorder.current;
  if(!capture||capture.state!=='recording')return;
  capture.pause();
  accumulated.current+=(performance.now()-startedAt.current)/1000;
  setElapsed(accumulated.current);
  if(timer.current){clearInterval(timer.current);timer.current=null;}
  setPaused(true);
  setNote('Grabación en pausa: lo que digas ahora no se graba. Pulsa Reanudar para seguir.');
 }
 function resumeRecording(){
  const capture=recorder.current;
  if(!capture||capture.state!=='paused')return;
  capture.resume();startedAt.current=performance.now();setPaused(false);setNote('');
  if(!timer.current)timer.current=setInterval(updateRef.current,100);
 }
 function deleteRecording(){
  recorder.current=null;setRaw(null);setResult(null);setUrl('');setProcessing(false);setCleanup(null);
  setElapsed(0);accumulated.current=0;setLevel(0);setPaused(false);setError('');setNote('Grabación eliminada. Puedes empezar otra toma.');setDiscard(false);setPhase('idle');
 }
 function close(){if(phase==='idle'){onClose();return;}setDiscard(true);}
 async function insert(){if(!result)return;setPhase('saving');setError('');try{await onInsert(new File([result],`${name.trim()||'Grabación de voz'}.wav`,{type:'audio/wav'}));onClose();}catch(e){setError(microphoneError(e));setPhase('review');}}
 useRecordingIndicator(phase==='recording',paused,'voice',pauseRecording,resumeRecording,()=>{const take=recorder.current;if(take&&take.state!=='inactive')take.stop();});
 const active=phase==='recording',working=phase==='requesting'||phase==='decoding'||phase==='saving';
 const check=(key:keyof Omit<VoiceFilters,'threshold'>,label:string,description:string)=><label className="voice-filter"><input type="checkbox" checked={filters[key]} disabled={phase==='saving'} onChange={e=>setFilters(previous=>({...previous,[key]:e.target.checked}))}/><span><strong>{label}</strong><small>{description}</small></span></label>;
 return <><Dialog modal={false} open={!minimized} onOpenChange={open=>{if(!open&&!minimized&&!working)close();}}><DialogContent ref={restoreWorkspaceWindow} data-window="voice-recorder" className="editor-dialog voice-recorder" showCloseButton={!working} aria-describedby="voice-description"><DialogTitle><Mic size={20}/> Estudio de voz<button type="button" className="recorder-minimize" aria-label="Minimizar grabador" title="Minimizar grabador" onClick={()=>setMinimized(true)}><Minus size={18}/></button></DialogTitle><DialogDescription id="voice-description">Graba tu narración, aísla tu voz para que no se oiga nada de fondo y añádela en la posición de la aguja. Procesamiento local.</DialogDescription>
  <div className="voice-recorder-grid"><section className="voice-capture"><label>Nombre de la grabación<input value={name} maxLength={100} disabled={phase==='saving'} onChange={e=>setName(e.target.value)}/></label><label>Micrófono<select value={device} disabled={phase!=='idle'} onChange={e=>setDevice(e.target.value)}><option value="">Predeterminado del sistema</option>{devices.filter(d=>d.deviceId&&d.deviceId!=='default').map((d,i)=><option key={d.deviceId} value={d.deviceId}>{d.label||`Micrófono ${i+1}`}</option>)}</select></label>
  <div className={`voice-meter-card ${active?'is-recording':''}`}><AudioLines size={32}/><output aria-label="Duración de la grabación">{Math.floor(elapsed/60).toString().padStart(2,'0')}:{Math.floor(elapsed%60).toString().padStart(2,'0')}</output><meter aria-label="Nivel del micrófono" min={0} max={1} value={level}/><small>{active?(paused?'En pausa · el tiempo no cuenta':level>.95?'Nivel muy alto: aléjate del micrófono.':'Grabando · sin límite de duración'):phase==='review'?(processing?'Procesando la toma…':'Toma lista para escuchar'):'Tu micrófono se activa al pulsar Grabar'}</small></div>
  {phase==='idle'&&<button className="voice-primary" onClick={()=>void start()}><Mic size={16}/> Grabar voz</button>}{active&&<div className="voice-record-actions"><button type="button" className="voice-pause" onClick={paused?resumeRecording:pauseRecording}>{paused?<Play size={16}/>:<Pause size={16}/>} {paused?'Reanudar':'Pausar'}</button><button type="button" className="voice-stop" onClick={()=>recorder.current?.stop()}><Square size={16}/> Detener grabación</button></div>}{working&&<p role="status">{phase==='requesting'?'Esperando permiso del micrófono…':phase==='decoding'?'Preparando grabación…':'Añadiendo al proyecto…'}</p>}
  {note&&<p className="voice-note">{note}</p>}</section><section className="voice-cleanup"><h3>Filtros de voz</h3><p>Puedes ajustarlos después de grabar y escuchar el resultado antes de insertarlo.</p>
  <label className="voice-filter voice-isolate"><input type="checkbox" checked={filters.gate} disabled={working||phase==='recording'} onChange={e=>setFilters(f=>({...f,gate:e.target.checked}))}/><span><strong>Solo mi voz — eliminar todo el ruido de fondo</strong><small>Aísla tu voz y silencia ventilador, aire, teclado y ruido constante; la música y las voces de fondo se atenúan mucho. En las pausas queda silencio de verdad. Se aplica al grabar y al terminar la toma.</small></span></label>
  {filters.gate&&<label>Umbral de voz: {filters.threshold} dB<span className="voice-hint">Lo que suene por debajo de este nivel se considera fondo. Bájalo si hablas suave; súbelo si el fondo aún se cuela.</span><input aria-label="Umbral de voz" type="range" min={-60} max={-25} value={filters.threshold} disabled={phase==='saving'} onChange={e=>setFilters(f=>({...f,threshold:Number(e.target.value)}))}/></label>}
  {check('clarity','Claridad de voz','Reduce graves retumbantes y agudos excesivos.')}{check('compress','Voz uniforme','Suaviza diferencias entre palabras fuertes y suaves.')}{check('normalize','Ajustar volumen','Pico objetivo de −3 dB, con ganancia limitada para evitar amplificar ruido.')}
  {phase==='review'&&<div className="voice-listen"><strong>Escucha con los filtros aplicados</strong>{processing?<p role="status">{cleanup!==null?`Aislando tu voz… ${Math.round(cleanup*100)} %`:'Aplicando filtros…'}</p>:url&&<audio key={url} controls src={url}/>}</div>}</section></div>
  {error&&<p className="voice-error" role="alert">{error}</p>}
  {discard?<div className="voice-discard" role="alert"><strong>¿Descartar esta grabación y cerrar?</strong><button onClick={()=>setDiscard(false)}>Seguir editando</button><button onClick={onClose}>Descartar grabación</button></div>:<footer><button disabled={working} onClick={close}>Cerrar</button>{phase==='review'&&<><button type="button" onClick={deleteRecording}>Eliminar grabación</button><button disabled={!result||processing} onClick={()=>{if(result)download(result,`${name.trim()||'Grabación de voz'}.wav`);}}>Guardar WAV</button><button className="voice-primary" disabled={!result||processing} onClick={()=>void insert()}>Añadir a la línea del tiempo</button></>}</footer>}
 </DialogContent></Dialog>{minimized&&<RecorderDock kind="voice" elapsed={elapsed} recording={active} paused={paused} status={error?'Revisa el grabador':active?(paused?'En pausa':'Grabando'):phase==='review'?'Toma lista':working?'Procesando…':'Listo para grabar'} onRestore={()=>setMinimized(false)} onPause={paused?resumeRecording:pauseRecording} onStop={()=>{recorder.current?.stop();setMinimized(false);}}/>}</>;
}
