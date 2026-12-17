'use client';
import {restoreWorkspaceWindow} from './workspace-windows';
import {useRecordingIndicator} from './recording-indicator';
// Grabadora de pantalla de Sinaloa Pro: comparte una ventana o la pantalla completa, mezcla el micrófono con el sonido
// del escritorio (cada uno con su volumen y su silencio) y deja guardar el vídeo o añadirlo a la línea de tiempo en la
// posición de la aguja. La captura es local: nada sale de este equipo salvo que el usuario lo pida.
import {RecorderDock} from './recorder-dock';
import {Minus} from 'lucide-react';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Mic,Monitor,MousePointer2,Pause,Play,ScreenShare,SlidersHorizontal,Square,Volume2,VolumeX} from 'lucide-react';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {download} from '@/lib/editor/storage';
import {microphoneError} from '@/lib/editor/voice-recording';
import {
 SCREEN_AUDIO_BITS,SCREEN_FPS,SCREEN_RESOLUTIONS,SCREEN_RESOLUTION_LABEL,
 clampVolume,micGateSettings,mixGain,pickScreenMime,screenCaptureError,screenExtension,screenFileType,screenQualityLabel,
 screenRecordingName,screenVideoBitrate,screenVideoConstraints,type MicFilters,type ScreenFps,type ScreenResolution,type ScreenSurface,
} from '@/lib/editor/screen-recording';
import {
 defaultScreenSettings,loadScreenSettings,saveScreenSettings,type ScreenRecorderSettings,
} from '@/lib/editor/screen-recording-preference';

import {trackingNative} from '@/lib/editor/tracking-native';
import {followCursor,type CaptureMonitor} from '@/lib/editor/cursor-follow';

type Phase='idle'|'requesting'|'ready'|'recording'|'review'|'saving';

const SURFACES:[ScreenSurface,string][]=[['any','Pantalla o ventana'],['monitor','Pantalla completa'],['window','Una ventana']];
const clock=(total:number)=>{const seconds=Math.max(0,Math.floor(total));return `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;};
const megabytes=(bytes:number)=>`${(bytes/1048576).toFixed(1)} MB`;

/** Reloj de la toma: avisa cada 200 ms con los segundos grabados (sin contar las pausas) y devuelve cómo pararlo. */
function startElapsedClock(tick:(seconds:number)=>void,offset=0){
 const started=performance.now();
 const timer=setInterval(()=>tick(offset+(performance.now()-started)/1000),200);
 return ()=>{clearInterval(timer);};
}

/** Guarda el vídeo donde el usuario diga: diálogo del sistema en el navegador, diálogo nativo en la app de escritorio. */
async function saveToDisk(blob:Blob,fileName:string,extension:'webm'|'mp4'){
 const tauri='__TAURI__' in window;
 type Picker=(options:{suggestedName?:string;types?:{description:string;accept:Record<string,string[]>}[]})=>Promise<{createWritable:()=>Promise<{write:(data:Blob)=>Promise<void>;close:()=>Promise<void>}>}>;
 const picker=tauri?undefined:(window as unknown as {showSaveFilePicker?:Picker}).showSaveFilePicker;
 if(picker){
  try{
   const handle=await picker({suggestedName:fileName,types:[{description:'Vídeo grabado',accept:{[screenFileType(blob.type||'video/webm')]:[`.${extension}`]}}]});
   const writable=await handle.createWritable();
   await writable.write(blob);await writable.close();
   return 'guardado';
  }catch(error){
   if((error as {name?:string}|null)?.name==='AbortError')return 'cancelado';
   throw error;
  }
 }
 download(blob,fileName);
 return 'descargado';
}

export function ScreenRecorder({onClose,onInsert,restoreKey=0}:{onClose:()=>void;onInsert:(file:File)=>Promise<void>;restoreKey?:number}){
 const [minimized,setMinimized]=useState(false);
 useEffect(()=>setMinimized(false),[restoreKey]);
 const [phase,setPhase]=useState<Phase>('idle');
 const [paused,setPaused]=useState(false);
 const [name,setName]=useState('Grabación de pantalla');
 // La calidad, el micrófono, los volúmenes, los silencios y los filtros se recuerdan entre grabaciones.
 const [settings,setSettings]=useState<ScreenRecorderSettings>(loadScreenSettings);
 const settingsRef=useRef(settings);
 const {surface,resolution,fps,device,micVolume,desktopVolume,micMuted,desktopMuted,filters}=settings;
 const [capture,setCapture]=useState<{width:number;height:number}|null>(null);
 const [filtersOpen,setFiltersOpen]=useState(false);
 const [monitors,setMonitors]=useState<CaptureMonitor[]>([]),[monitorIndex,setMonitorIndex]=useState(0);
 const followed=useRef<Awaited<ReturnType<typeof followCursor>>|null>(null);
 const canFollow=!!trackingNative();
 useEffect(()=>{let active=true;void trackingNative()?.core.invoke<CaptureMonitor[]>('recording_monitors').then(items=>{if(active)setMonitors(items);}).catch(()=>{});return()=>{active=false;};},[]);
 const [devices,setDevices]=useState<MediaDeviceInfo[]>([]);
 const [micLevel,setMicLevel]=useState(0),[desktopLevel,setDesktopLevel]=useState(0);
 const [micReady,setMicReady]=useState(false),[hasDesktopAudio,setHasDesktopAudio]=useState(false);
 const [elapsed,setElapsed]=useState(0),[size,setSize]=useState(0);
 const [error,setError]=useState(''),[note,setNote]=useState(''),[micNote,setMicNote]=useState('');
 const [result,setResult]=useState<Blob|null>(null),[url,setUrl]=useState('');
 const [discard,setDiscard]=useState(false),[sourceReady,setSourceReady]=useState(false);
 const alive=useRef(true),closing=useRef(false),chunks=useRef<Blob[]>([]);
 const display=useRef<MediaStream|null>(null),mic=useRef<MediaStream|null>(null);
 const context=useRef<AudioContext|null>(null),destination=useRef<MediaStreamAudioDestinationNode|null>(null);
 const micNodes=useRef<AudioNode[]>([]),micDenoise=useRef<AudioWorkletNode|null>(null),micGate=useRef<AudioWorkletNode|null>(null),micGain=useRef<GainNode|null>(null),micAnalyser=useRef<AnalyserNode|null>(null);
 const desktopSource=useRef<MediaStreamAudioSourceNode|null>(null),desktopGain=useRef<GainNode|null>(null),desktopAnalyser=useRef<AnalyserNode|null>(null);
 const recorder=useRef<MediaRecorder|null>(null),clockTimer=useRef<(()=>void)|null>(null),meterTimer=useRef<ReturnType<typeof setInterval>|null>(null);
 const live=useRef<HTMLVideoElement|null>(null),urlRef=useRef(''),elapsedRef=useRef(0),tickRef=useRef<(seconds:number)=>void>(()=>{});

 /** Deja la toma en la vista previa (o la quita), liberando la URL anterior. */
 const attachLive=useCallback((element:HTMLVideoElement|null)=>{
  live.current=element;if(!element)return;
  element.srcObject=followed.current?.stream??display.current;element.muted=true;
  if(element.srcObject)void element.play().catch(()=>{});
 },[]);
 function showResult(blob:Blob|null){
  if(urlRef.current)URL.revokeObjectURL(urlRef.current);
  const next=blob?URL.createObjectURL(blob):'';
  urlRef.current=next;setUrl(next);setResult(blob);
 }

 /** Guarda en el acto lo que se elige, para que la próxima grabación empiece ya configurada. */
 function updateSettings(patch:Partial<ScreenRecorderSettings>){
  const next={...settingsRef.current,...patch};
  settingsRef.current=next;
  setSettings(next);
  saveScreenSettings(next);
 }

 /** Vuelve a los ajustes de fábrica y los guarda. */
 function resetSettings(){
  const next=defaultScreenSettings();
  settingsRef.current=next;setSettings(next);
  saveScreenSettings(next);
  if((phase==='ready'||phase==='review')&&mic.current)void rebuildMic(next.filters);
 }

 /** Suelta el micrófono y el audio del escritorio (las fuentes y sus controles de ganancia). */
 function releaseAudio(){
  if(meterTimer.current){clearInterval(meterTimer.current);meterTimer.current=null;}
  disconnectMic();
  for(const node of [desktopSource.current,desktopGain.current,desktopAnalyser.current])node?.disconnect();
  desktopSource.current=null;desktopGain.current=null;desktopAnalyser.current=null;
  mic.current?.getTracks().forEach(track=>track.stop());mic.current=null;
  void context.current?.close().catch(()=>{});context.current=null;destination.current=null;
  setMicLevel(0);setDesktopLevel(0);setMicReady(false);setHasDesktopAudio(false);
 }

 /** Desconecta la cadena del micrófono (puerta, EQ, compresor, medidor y ganancia), sin parar su pista. */
 function disconnectMic(){
  for(const node of micNodes.current)node.disconnect();
  micNodes.current=[];micDenoise.current=null;micGate.current=null;micGain.current=null;micAnalyser.current=null;
 }

 /**
  * Cadena del micrófono: aislador de voz (AudioWorklet, «Solo mi voz») → compuerta fina de respiraciones → claridad
  * (paso alto, presencia y paso bajo) → voz uniforme (compresor) → medidor → volumen. Los filtros se aplican en vivo
  * y solo a la voz; el audio del escritorio no pasa por ellos.
  */
 async function connectMicChain(input:MediaStream,audio:AudioContext,out:MediaStreamAudioDestinationNode,settings:MicFilters){
  const nodes:AudioNode[]=[];
  const source=audio.createMediaStreamSource(input);
  nodes.push(source);
  let tail:AudioNode=source;
  if(settings.noise){
   if(!audio.audioWorklet){setMicNote('Este navegador no permite aislar la voz en vivo; la toma se graba sin filtros.');}
   else{
    try{
     await audio.audioWorklet.addModule('/worklets/mic-denoise.js');
     if(!alive.current||context.current!==audio){source.disconnect();return;}
     const node=new AudioWorkletNode(audio,'mic-denoise',{channelCount:1,channelCountMode:'explicit'});
     node.parameters.get('threshold')!.value=settings.threshold;
     tail.connect(node);tail=node;nodes.push(node);micDenoise.current=node;
    }catch{setMicNote('No se pudo cargar el aislador de voz en vivo; la toma se graba sin ese filtro.');}
   }
  }
  const gate=micGateSettings(settings);
  if(gate){
   if(!audio.audioWorklet){setMicNote('Este navegador no permite filtrar el micrófono en vivo; la toma se graba sin filtros.');}
   else{
    try{
     await audio.audioWorklet.addModule('/worklets/mic-gate.js');
     if(!alive.current||context.current!==audio){source.disconnect();return;}
     const node=new AudioWorkletNode(audio,'mic-gate',{channelCount:1,channelCountMode:'explicit'});
     node.parameters.get('threshold')!.value=gate.threshold;
     node.parameters.get('release')!.value=gate.release;
     tail.connect(node);tail=node;nodes.push(node);micGate.current=node;
    }catch{setMicNote('No se pudo cargar la puerta de ruido del micrófono; la toma se graba sin ese filtro.');}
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
  const analyser=audio.createAnalyser(),gain=audio.createGain();
  analyser.fftSize=1024;gain.gain.value=mixGain(settingsRef.current.micVolume,settingsRef.current.micMuted);
  tail.connect(analyser);analyser.connect(gain);gain.connect(out);
  nodes.push(analyser,gain);
  micNodes.current=nodes;micGain.current=gain;micAnalyser.current=analyser;
 }

 /** Rearma la cadena al cambiar un filtro, sin volver a pedir permiso ni cortar la compartición. */
 async function rebuildMic(next:MicFilters){
  const input=mic.current,audio=context.current,out=destination.current;
  if(!alive.current||!input||!audio||!out)return;
  disconnectMic();
  await connectMicChain(input,audio,out,next);
 }

 function toggleFilter(key:'noise'|'breaths'|'clarity'|'even',value:boolean){
  const next={...filters,[key]:value};
  updateSettings({filters:next});
  if(phase==='ready'||phase==='review')void rebuildMic(next);
 }

 function changeThreshold(value:number){
  const next={...filters,threshold:value};
  updateSettings({filters:next});
  const gate=micGateSettings(next);
  if(gate&&micGate.current){
   micGate.current.parameters.get('threshold')!.value=gate.threshold;
   micGate.current.parameters.get('release')!.value=gate.release;
  }
  if(micDenoise.current)micDenoise.current.parameters.get('threshold')!.value=next.threshold;
 }

 /** Suelta la compartición de pantalla y todo el audio, sin tocar la grabación ya terminada. */
 function releaseSource(){
  clockTimer.current?.();clockTimer.current=null;
  followed.current?.stop();followed.current=null;
  display.current?.getTracks().forEach(track=>track.stop());display.current=null;setSourceReady(false);setCapture(null);
  if(live.current)live.current.srcObject=null;
  releaseAudio();
 }

 useEffect(()=>{
  alive.current=true;
  const refresh=()=>{void navigator.mediaDevices?.enumerateDevices().then(items=>{
   if(!alive.current)return;
   const inputs=items.filter(item=>item.kind==='audioinput');
   setDevices(inputs);
   // Si el micrófono guardado ya no está conectado, se vuelve al predeterminado en vez de fallar al grabar.
   const saved=settingsRef.current.device;
   if(saved&&saved!=='none'&&inputs.some(item=>item.deviceId)&&!inputs.some(item=>item.deviceId===saved))updateSettings({device:''});
  }).catch(()=>{});};
  refresh();
  navigator.mediaDevices?.addEventListener('devicechange',refresh);
  return()=>{
   alive.current=false;closing.current=true;
   if(recorder.current){recorder.current.onstop=null;recorder.current.ondataavailable=null;if(recorder.current.state!=='inactive')recorder.current.stop();recorder.current=null;}
   if(urlRef.current)URL.revokeObjectURL(urlRef.current);
   releaseSource();
   navigator.mediaDevices?.removeEventListener('devicechange',refresh);
  };
 },[]);
 // El aviso del navegador al cerrar la pestaña también cubre una captura en curso.
 useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(phase!=='idle'){event.preventDefault();event.returnValue='';}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[phase]);
 // Los deslizadores y los silencios se aplican en vivo sobre los nodos de ganancia.
 useEffect(()=>{if(micGain.current)micGain.current.gain.value=mixGain(micVolume,micMuted);},[micVolume,micMuted]);
 useEffect(()=>{if(desktopGain.current)desktopGain.current.gain.value=mixGain(desktopVolume,desktopMuted);},[desktopVolume,desktopMuted]);
 // La vista previa en vivo solo existe al entrar en «lista»; se conecta aquí para no reasignar el stream en cada repintado.
 useEffect(()=>{const element=live.current;if(!element)return;element.srcObject=followed.current?.stream??display.current;element.muted=true;if(display.current)void element.play().catch(()=>{});},[phase,minimized]);

 async function connectMicrophone(id:string){
  disconnectMic();
  mic.current?.getTracks().forEach(track=>track.stop());mic.current=null;setMicReady(false);setMicLevel(0);setMicNote('');
  const audio=context.current,out=destination.current;
  if(!audio||!out||id==='none'||!navigator.mediaDevices?.getUserMedia)return;
  try{
   const input=await navigator.mediaDevices.getUserMedia({audio:{deviceId:id?{exact:id}:undefined,channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
   if(!alive.current||context.current!==audio||destination.current!==out){input.getTracks().forEach(track=>track.stop());return;}
   mic.current=input;
   await connectMicChain(input,audio,out,filters);
   if(alive.current)setMicReady(true);
  }catch(error){if(alive.current)setMicNote(`Sin micrófono: ${microphoneError(error)}`);}
 }

 function changeCursorFollow(enabled:boolean){
  if(phase!=='idle'&&phase!=='ready'&&phase!=='recording')return;
  if(phase==='recording'&&!followed.current)return;
  setError('');
  updateSettings({followCursor:enabled,surface:enabled?'monitor':surface});
  if(phase==='ready'&&!followed.current&&enabled){
   releaseSource();setPhase('idle');setNote('Seguimiento activado. Elige una pantalla completa para continuar.');return;
  }
  if(phase!=='idle')setNote(enabled?(phase==='ready'?'Seguimiento activado. Ajusta el zoom y pulsa Grabar.':'Seguimiento del cursor activado.'):'Se graba la pantalla completa sin zoom.');
 }

 async function configureCursor(){
  setError('');
  try{
   const native=trackingNative();
   if(native)await native.core.invoke('open_cursor_settings');
   else window.location.href='ms-settings:easeofaccess-mousepointer';
   setNote('Ajusta el tamaño y el color en Windows; después vuelve aquí y revisa el puntero en una toma corta.');
  }catch{setError('No se pudieron abrir los ajustes. En Windows, ve a Configuración → Accesibilidad → Puntero del mouse.');}
 }

 async function chooseSource(){
  if(phase==='recording'||phase==='saving')return;
  setError('');setNote('');setMicNote('');showResult(null);setSize(0);setElapsed(0);
  if(!navigator.mediaDevices?.getDisplayMedia||typeof MediaRecorder==='undefined'){
   setError(screenCaptureError(new DOMException('sin soporte','NotSupportedError')));
   return;
  }
  releaseSource();
  setPhase('requesting');
  try{
   // `systemAudio` no está en los tipos del DOM todavía; el navegador lo entiende como «incluye el audio del sistema».
   const options={
    video:{...screenVideoConstraints(settings.followCursor?'monitor':surface,{fps,resolution}),cursor:'always'},
    audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,suppressLocalAudioPlayback:false},
    systemAudio:'include',preferCurrentTab:false,selfBrowserSurface:'exclude',surfaceSwitching:settings.followCursor?'exclude':'include',
   } as DisplayMediaStreamOptions;
   const stream=await navigator.mediaDevices.getDisplayMedia(options);
   if(!alive.current||closing.current){stream.getTracks().forEach(track=>track.stop());return;}
   display.current=stream;setSourceReady(true);
   const videoTrack=stream.getVideoTracks()[0];
   if(videoTrack){
    // «detail» le dice al codificador que hay texto y bordes finos: gasta los bits donde se nota.
    try{videoTrack.contentHint='detail';}catch{/* no todos los navegadores lo aceptan */}
    const settings=videoTrack.getSettings();
    setCapture({width:settings.width??0,height:settings.height??0});
   }
   const fullMonitor=videoTrack?.getSettings().displaySurface==='monitor';
   if(settings.followCursor||(canFollow&&fullMonitor&&monitors[monitorIndex])){
    if(!canFollow)throw new Error('Abre Sinaloa Pro de escritorio para seguir el cursor fuera del editor.');
    if(videoTrack?.getSettings().displaySurface!=='monitor')throw new Error('Para seguir el cursor, comparte una pantalla completa, no una ventana ni una pestaña.');
    const monitor=monitors[monitorIndex];
    if(!monitor)throw new Error('No se pudo identificar el monitor. Cierra y vuelve a abrir Grabar pantalla.');
    const result=await followCursor(stream,monitor,fps,()=>settingsRef.current.cursorZoom,message=>{
     if(!alive.current)return;setError(message);
     const take=recorder.current;if(take&&take.state!=='inactive'){take.stop();releaseSource();}
     else {releaseSource();setPhase('idle');}
    },()=>settingsRef.current.followCursor);
    if(!alive.current||closing.current){result.stop();return;}
    followed.current=result;
   }
   const audio=new AudioContext();context.current=audio;await audio.resume();
   const out=audio.createMediaStreamDestination();destination.current=out;
   const systemTracks=stream.getAudioTracks();
   if(systemTracks.length){
    const source=audio.createMediaStreamSource(new MediaStream(systemTracks)),analyser=audio.createAnalyser(),gain=audio.createGain();
    analyser.fftSize=1024;gain.gain.value=mixGain(desktopVolume,desktopMuted);
    source.connect(analyser);analyser.connect(gain);gain.connect(out);
    desktopSource.current=source;desktopAnalyser.current=analyser;desktopGain.current=gain;setHasDesktopAudio(true);
   }
   await connectMicrophone(device);
   stream.getVideoTracks()[0]?.addEventListener('ended',()=>{
    const capture=recorder.current;
    if(capture&&capture.state!=='inactive'){capture.stop();return;}
    if(!alive.current)return;
    releaseSource();setPhase('idle');setNote('La compartición de pantalla terminó. Vuelve a elegirla para grabar otra toma.');
   });
   if(meterTimer.current)clearInterval(meterTimer.current);
   meterTimer.current=setInterval(()=>{
    const peak=(analyser:AnalyserNode|null)=>{if(!analyser)return 0;const values=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(values);let top=0;for(const value of values)top=Math.max(top,Math.abs(value));return top;};
    if(!alive.current)return;
    setMicLevel(peak(micAnalyser.current));setDesktopLevel(peak(desktopAnalyser.current));
   },120);
   setNote(systemTracks.length?'Audio del escritorio incluido. Ajusta los dos volúmenes antes de grabar.':'No se compartió el audio del escritorio: esta toma se grabará con el micrófono (o sin audio). En el selector marca «Compartir audio del sistema» o el audio de la pestaña.');
   setPhase('ready');
  }catch(error){
   releaseSource();if(!alive.current)return;
   setError(screenCaptureError(error));setPhase('idle');
  }
 }

 function changeMicrophone(value:string){
  updateSettings({device:value});
  if(phase==='ready')void connectMicrophone(value);
 }

 function startRecording(){
  if(phase!=='ready'||!display.current)return;
  const videoTrack=(followed.current?.stream??display.current).getVideoTracks()[0];
  const audioTracks=destination.current?.stream.getAudioTracks()??[];
  if(!videoTrack){setError('La compartición de pantalla ya no está activa. Vuelve a elegir la fuente.');return;}
  const mime=pickScreenMime(type=>typeof MediaRecorder!=='undefined'&&MediaRecorder.isTypeSupported(type),audioTracks.length>0);
  if(!mime){setError('Este navegador no puede grabar vídeo con MediaRecorder.');return;}
  const settings=videoTrack.getSettings();
  const bits=screenVideoBitrate(settings.width??capture?.width??0,settings.height??capture?.height??0,fps);
  setError('');setNote('');showResult(null);setSize(0);setElapsed(0);chunks.current=[];
  let bytes=0;
  const take=new MediaRecorder(new MediaStream([videoTrack,...audioTracks]),{mimeType:mime,videoBitsPerSecond:bits,audioBitsPerSecond:SCREEN_AUDIO_BITS});
  recorder.current=take;
  take.ondataavailable=event=>{
   if(!event.data.size)return;
   chunks.current.push(event.data);bytes+=event.data.size;if(alive.current)setSize(bytes);
  };
  take.onerror=()=>{if(alive.current){setError('La captura se interrumpió. Vuelve a elegir la fuente y graba otra vez.');setPhase('ready');}};
  take.onstop=()=>{
   clockTimer.current?.();clockTimer.current=null;
   if(!alive.current||closing.current)return;
   setPaused(false);
   const blob=new Blob(chunks.current,{type:mime});chunks.current=[];
   if(!blob.size){setError('La grabación está vacía. Graba durante al menos un segundo.');setPhase('ready');return;}
   showResult(blob);setSize(blob.size);setPhase('review');
  };
  take.start(1000);setPhase('recording');
  elapsedRef.current=0;setPaused(false);
  tickRef.current=seconds=>{
   if(!alive.current)return;
   elapsedRef.current=seconds;
   setElapsed(seconds);
  };
  clockTimer.current=startElapsedClock(tickRef.current);
 }

 function pauseRecording(){
  const take=recorder.current;
  if(!take||take.state!=='recording')return;
  take.pause();
  clockTimer.current?.();clockTimer.current=null;
  setPaused(true);
  setNote('Grabación en pausa: lo que pase ahora no se graba. Pulsa Reanudar para seguir.');
 }

 function resumeRecording(){
  const take=recorder.current;
  if(!take||take.state!=='paused')return;
  take.resume();
  setPaused(false);setNote('');
  clockTimer.current=startElapsedClock(tickRef.current,elapsedRef.current);
 }

 function stopRecording(){const capture=recorder.current;if(capture&&capture.state!=='inactive')capture.stop();}

 async function saveVideo(){
  if(!result)return;
  const extension=screenExtension(result.type||'video/webm'),fileName=screenRecordingName(name,extension);
  setPhase('saving');setError('');
  try{
   const outcome=await saveToDisk(result,fileName,extension);
   if(outcome==='cancelado'){setPhase('review');return;}
   setNote(outcome==='guardado'?`Guardado como «${fileName}». También puedes añadirlo a la línea del tiempo.`:`Descargado como «${fileName}». También puedes añadirlo a la línea del tiempo.`);
   setPhase('review');
  }catch(error){setError(screenCaptureError(error));setPhase('review');}
 }

 async function insertIntoTimeline(){
  if(!result)return;
  const extension=screenExtension(result.type||'video/webm'),fileName=screenRecordingName(name,extension);
  setPhase('saving');setError('');
  try{await onInsert(new File([result],fileName,{type:screenFileType(result.type||'video/webm')}));onClose();}
  catch(error){setError(error instanceof Error?error.message:'No se pudo añadir la grabación a la línea del tiempo.');setPhase('review');}
 }

 function deleteRecording(){
  showResult(null);chunks.current=[];recorder.current=null;setSize(0);setElapsed(0);elapsedRef.current=0;
  setPaused(false);setError('');setNote('Grabación eliminada. Puedes empezar otra toma.');setDiscard(false);setPhase(sourceReady?'ready':'idle');
 }
 function requestClose(){if(phase==='idle'){onClose();return;}setDiscard(true);}
 function discardAndClose(){closing.current=true;releaseSource();if(recorder.current&&recorder.current.state!=='inactive'){recorder.current.onstop=null;recorder.current.stop();}onClose();}

 const cursorAvailable=!!followed.current&&(phase==='ready'||phase==='recording');
 const cursorControl=cursorAvailable?<button type="button" className="live-cursor-toggle"
   aria-pressed={settings.followCursor} title={settings.followCursor?'Desactivar y mostrar la pantalla completa':'Activar seguimiento del cursor'}
   onClick={()=>changeCursorFollow(!settingsRef.current.followCursor)}>
   <MousePointer2 size={15}/>{settings.followCursor?'Desactivar seguimiento':'Activar seguimiento'}
 </button>:null;
 useRecordingIndicator(phase==='recording',paused,'screen',pauseRecording,resumeRecording,()=>{const take=recorder.current;if(take&&take.state!=='inactive')take.stop();},cursorAvailable?settings.followCursor:undefined,changeCursorFollow);
 const active=phase==='recording',working=phase==='requesting'||phase==='saving';
 const activeFilters=[filters.noise,filters.breaths,filters.clarity,filters.even].filter(Boolean).length;
 const filterRow=(key:'breaths'|'clarity'|'even',label:string,description:string)=><label className="screen-filter"><input type="checkbox" checked={filters[key]} disabled={active||working} onChange={event=>toggleFilter(key,event.target.checked)}/><span><strong>{label}</strong><small>{description}</small></span></label>;
 const muteRow=(kind:'mic'|'desktop')=>{
  const isMic=kind==='mic',muted=isMic?micMuted:desktopMuted;
  const volume=isMic?micVolume:desktopVolume;
  const ready=isMic?micReady:hasDesktopAudio,level=isMic?micLevel:desktopLevel,label=isMic?'Micrófono':'Escritorio';
  return <div className="screen-audio-block">
   <div className={`screen-audio-row ${muted?'is-muted':''}`}>
    <span className="screen-audio-name">{isMic?<Mic size={15}/>:<Monitor size={15}/>}{label}</span>
    <input type="range" aria-label={`Volumen del ${label.toLowerCase()}`} min={0} max={2} step={.05} value={volume} disabled={!ready||muted} onChange={event=>updateSettings(isMic?{micVolume:clampVolume(Number(event.target.value))}:{desktopVolume:clampVolume(Number(event.target.value))})}/>
    <output aria-label={`Volumen del ${label.toLowerCase()} en porcentaje`}>{Math.round(volume*100)} %</output>
    <button type="button" className="screen-mute" aria-pressed={muted} disabled={!ready} aria-label={muted?`Activar el ${label.toLowerCase()}`:`Silenciar el ${label.toLowerCase()}`} title={muted?'Quitar el silencio':'Silenciar solo en la grabación'} onClick={()=>updateSettings(isMic?{micMuted:!micMuted}:{desktopMuted:!desktopMuted})}>{muted?<VolumeX size={16}/>:<Volume2 size={16}/>}</button>
   </div>
   <div className="screen-meter" role="meter" aria-label={`Nivel del ${label.toLowerCase()}`} aria-valuemin={0} aria-valuemax={1} aria-valuenow={Number(level.toFixed(2))} aria-hidden={!ready}><span style={{width:`${Math.round(Math.min(1,level)*100)}%`}}/></div>
  </div>;
 };

 return <><Dialog modal={false} open={!minimized} onOpenChange={open=>{if(!open&&!minimized&&!working)requestClose();}}><DialogContent ref={restoreWorkspaceWindow} data-window="screen-recorder" className="editor-dialog voice-recorder screen-recorder" showCloseButton={!working} aria-describedby="screen-description">
  <DialogTitle><ScreenShare size={20}/> Grabar pantalla<button type="button" className="recorder-minimize" aria-label="Minimizar grabador" title="Minimizar grabador" onClick={()=>setMinimized(true)}><Minus size={18}/></button></DialogTitle>
  <DialogDescription id="screen-description">Comparte una ventana o la pantalla completa, aísla tu voz para que no se oiga el fondo y guarda el vídeo o llévalo a la línea de tiempo. Todo se procesa en este equipo.</DialogDescription>
  <div className="screen-recorder-grid">
   <section className="screen-capture">
    <div className="screen-fields">
     <label>Nombre de la grabación<input value={name} maxLength={100} disabled={working} onChange={event=>setName(event.target.value)}/></label>
    </div>
    <div className="screen-fields quality">
     <label>Qué compartir<select value={surface} disabled={phase!=='idle'||settings.followCursor} onChange={event=>updateSettings({surface:event.target.value as ScreenSurface})}>{SURFACES.map(([value,text])=><option key={value} value={value}>{text}</option>)}</select></label>
     <label>Resolución<select value={resolution} disabled={phase!=='idle'} onChange={event=>updateSettings({resolution:event.target.value as ScreenResolution})}>{SCREEN_RESOLUTIONS.map(value=><option key={value} value={value}>{SCREEN_RESOLUTION_LABEL[value]}</option>)}</select></label>
     <label>Fotogramas<select aria-label="Fotogramas por segundo" value={String(fps)} disabled={phase!=='idle'} onChange={event=>updateSettings({fps:Number(event.target.value) as ScreenFps})}>{SCREEN_FPS.map(value=><option key={value} value={value}>{value} fps</option>)}</select></label>
    </div>
    <section className="screen-cursor-settings" aria-label="Cursor del mouse">
     <h3><MousePointer2 size={17}/> Cursor del mouse</h3>
     <label className="screen-follow-check"><input type="checkbox" checked={settings.followCursor} disabled={!canFollow||(!cursorAvailable&&phase!=='idle'&&phase!=='ready')} onChange={e=>void changeCursorFollow(e.target.checked)}/> Seguimiento del cursor</label>
     {!canFollow&&<small>El seguimiento fuera del navegador está disponible en la aplicación de escritorio.</small>}
     {canFollow&&!settings.followCursor&&monitors.length>1&&phase==='idle'&&<label>Monitor para seguimiento<select value={monitorIndex} onChange={e=>setMonitorIndex(Number(e.target.value))}>{monitors.map((m,i)=><option key={i} value={i}>{m.name} · {m.width} × {m.height}</option>)}</select></label>}
     {settings.followCursor&&<>
      <label>Zoom de la grabación: <strong>{settings.cursorZoom.toFixed(1)}×</strong><input aria-label="Zoom del seguimiento" type="range" min={1} max={4} step={.1} value={settings.cursorZoom} disabled={working||phase==='review'} onChange={e=>updateSettings({cursorZoom:Number(e.target.value)})}/></label>
      <small>1× muestra toda la pantalla. Con más zoom, el encuadre se desplaza suavemente cuando el cursor sale de la zona central. Los cambios de zoom también son graduales.</small>
      <label>Pantalla que vas a compartir<select aria-label="Monitor del seguimiento" value={monitorIndex} disabled={phase!=='idle'} onChange={e=>setMonitorIndex(Number(e.target.value))}>{monitors.map((m,i)=><option key={i} value={i}>{m.name||`Pantalla ${i+1}`} · {m.width} × {m.height} · ({m.x}, {m.y})</option>)}</select></label>
      <small>Elige esta misma pantalla en el selector de captura. Si el cursor pasa a otro monitor, el encuadre permanece en el borde de la pantalla grabada.</small>
     </>}
     <p>Aumenta el tamaño, elige un color personalizado o usa el estilo blanco, negro o invertido.</p>
     {/Windows/i.test(navigator.userAgent)?<button type="button" onClick={()=>void configureCursor()} disabled={working||active}>
      <SlidersHorizontal size={15}/> Tamaño y color del cursor…
     </button>:<p>Configura el puntero desde los ajustes de accesibilidad de tu sistema.</p>}
     <small>Abre los ajustes del sistema y cambia el puntero en todo el equipo. El grabador solicita incluirlo; comprueba el resultado en una toma corta, ya que depende de la fuente y del sistema de captura.</small>
    </section>
    <div className="screen-source">
     <button type="button" className="voice-primary" onClick={()=>void chooseSource()} disabled={working||active}><ScreenShare size={15}/> {sourceReady?'Cambiar pantalla o ventana':'Elegir pantalla o ventana'}</button>
     <small>{sourceReady?'Compartición activa.':'El navegador te deja elegir una pantalla completa o una ventana.'}</small>
    </div>
    <div className={`screen-preview ${phase==='review'&&!url?'empty':''}`}>
     {phase==='review'
      ? (url?<video key="revision" src={url} controls playsInline preload="auto" aria-label="Vista previa de la grabación"/>:<span>Preparando la vista previa…</span>)
      : (sourceReady?<video key="vivo" ref={attachLive} playsInline muted aria-label="Vista previa de lo que se comparte"/>:<span className="screen-preview-empty"><Monitor size={30}/>Elige qué compartir para ver la vista previa</span>)}
    </div>
    <div className="screen-status">
     <output className="screen-clock" aria-label="Duración de la grabación">{clock(elapsed)}</output>
     {active&&<span className={`screen-rec ${paused?'is-paused':''}`} role="status">{paused?'Pausado':'Grabando'}</span>}
     {capture&&<small className="screen-quality">{screenQualityLabel(capture.width,capture.height,fps,screenVideoBitrate(capture.width,capture.height,fps))}</small>}
     {size>0&&<small>{megabytes(size)}</small>}
     {working&&<small role="status">{phase==='requesting'?'Esperando a que elijas la pantalla…':'Procesando…'}</small>}
    </div>
    <p className="screen-hint">{note||(phase==='review'?'Revisa la toma y el nombre; después guárdala o llévala a la línea del tiempo.':'Se recuerdan tus ajustes; el navegador siempre te pide elegir la pantalla o ventana. Nada se sube a ningún servidor.')}</p>
   </section>
   <section className="screen-audio">
    <h3>Audio de la grabación</h3>
    <p className="screen-audio-note">Los volúmenes y los silencios solo afectan a lo que se graba; el sonido de tu equipo no cambia.</p>
    <label className={`screen-isolate ${filters.noise?'is-on':''}`}><input type="checkbox" checked={filters.noise} disabled={active||working} onChange={event=>toggleFilter('noise',event.target.checked)}/><span><strong>Solo mi voz — eliminar todo el ruido de fondo</strong><small>Aísla tu voz en vivo: ventilador, aire, teclado y ruido constante quedan fuera, y en las pausas no se oye nada. La música o las voces de fondo se reducen mucho. Actúa solo sobre el micrófono; si el escritorio suena, bájalo o siléncialo abajo.</small></span></label>
    {filters.noise&&<label className="screen-threshold">Umbral de voz: {filters.threshold} dB<input aria-label="Umbral de voz del micrófono" type="range" min={-60} max={-25} step={1} value={filters.threshold} disabled={active||working} onChange={event=>changeThreshold(Number(event.target.value))}/></label>}
    <label>Micrófono<select value={device} disabled={active||working} onChange={event=>changeMicrophone(event.target.value)}><option value="">Predeterminado del sistema</option><option value="none">Sin micrófono</option>{devices.filter(item=>item.deviceId&&item.deviceId!=='default').map((item,index)=><option key={item.deviceId} value={item.deviceId}>{item.label||`Micrófono ${index+1}`}</option>)}</select></label>
    {muteRow('mic')}
    {micNote&&<p className="screen-mic-note" role="status">{micNote}</p>}
    <button type="button" className="screen-filters-toggle" aria-expanded={filtersOpen} disabled={working} onClick={()=>setFiltersOpen(value=>!value)}><SlidersHorizontal size={14}/> Filtros de micrófono <span className="screen-filter-count">{activeFilters}</span></button>
    {filtersOpen&&<div className="screen-filters">
     {filterRow('breaths','Quitar respiraciones','Cierra la compuerta entre frases para cortar el aire.')}
     {filterRow('clarity','Claridad de voz','Quita retumbe y realza la voz.')}
     {filterRow('even','Voz uniforme','Suaviza las diferencias de volumen.')}
     <p className="screen-audio-note">Los filtros se aplican en vivo solo al micrófono; el audio del escritorio no pasa por ellos.</p>
    </div>}
    {muteRow('desktop')}
    <p className="screen-audio-note">{hasDesktopAudio?'Sonido del escritorio compartido.':'El sonido del escritorio se activa al marcar «Compartir audio del sistema» (o el audio de la pestaña) en el selector del navegador.'}</p>
   </section>
  </div>
  {error&&<p className="voice-error" role="alert">{error}</p>}
  {discard?<div className="voice-discard" role="alert"><strong>¿Descartar esta grabación y cerrar?</strong><button onClick={()=>setDiscard(false)}>Seguir aquí</button><button onClick={discardAndClose}>Descartar grabación</button></div>
   :<footer>
    {phase!=='recording'&&<button type="button" className="screen-reset" onClick={resetSettings} disabled={working}>Restablecer ajustes</button>}
    <button disabled={working} onClick={requestClose}>Cerrar</button>
    {cursorControl}
    {phase==='ready'&&<button type="button" className="voice-primary" onClick={startRecording}><ScreenShare size={15}/> Grabar</button>}
    {active&&<>
     <button type="button" className="voice-pause" onClick={paused?resumeRecording:pauseRecording}>{paused?<Play size={15}/>:<Pause size={15}/>} {paused?'Reanudar':'Pausar'}</button>
     <button type="button" className="voice-stop" onClick={stopRecording}><Square size={15}/> Detener grabación</button>
    </>}
    {phase==='review'&&<>
     <button type="button" onClick={deleteRecording}>Eliminar grabación</button>
     {sourceReady&&<button type="button" disabled={working} onClick={()=>{showResult(null);setSize(0);setElapsed(0);setPhase('ready');}}>Grabar otra vez</button>}
     <button type="button" disabled={!result||working} onClick={()=>void saveVideo()}>Guardar vídeo…</button>
     <button type="button" className="voice-primary" disabled={!result||working} onClick={()=>void insertIntoTimeline()}>Añadir a la línea del tiempo</button>
    </>}
   </footer>}
 </DialogContent></Dialog>{minimized&&<RecorderDock cursorControl={cursorControl} kind="screen" elapsed={elapsed} recording={active} paused={paused} status={error?'Revisa el grabador':active?(paused?'En pausa':'Grabando'):phase==='review'?'Toma lista':working?'Procesando…':'Listo para grabar'} onRestore={()=>setMinimized(false)} onPause={paused?resumeRecording:pauseRecording} onStop={()=>{stopRecording();setMinimized(false);}}/>}</>;
}
