'use client';
import {mergeVideoPlan,replaceWithMergedVideo} from '@/lib/editor/merge-video';
import {windowSessionKey} from '@/lib/editor/window-session';
import {RecordingLogo} from './recording-indicator';
import {VoiceRecorder} from './voice-recorder';
import {ScreenRecorder} from './screen-recorder';
import {TimelineScrollbar} from './timeline-scrollbar';
import {AUDIO_PRESETS,audioPresetChain,audioPresetId,isAudioPreset,type AudioPresetId,type AudioPresetStep} from '@/lib/editor/audio-presets';
import {SoundRemovalDialog} from './sound-removal';
import {renderSoundRemoval} from '@/lib/editor/sound-removal-client';
import {VOICE_DRAG,VOICE_PRESET_ID} from '@/lib/editor/voice-preset';
import {renderVoicePreset} from '@/lib/editor/voice-preset-client';
import {trackingNative} from '@/lib/editor/tracking-native';
import {shiftEventsPosition} from '@/lib/editor/group-transform';
import {AnimationsPanel} from './animations-panel';
import {applyMotionPreset,MOTION_DRAG,MOTION_PRESETS} from '@/lib/editor/motion-presets';
import {stretchEvent} from '@/lib/editor/time-stretch';
import {DEFAULT_TRACK_BUTTONS,TRACK_BUTTONS,makeChild,makePrimary,trackPose} from '@/lib/editor/track-controls';
import {TRACK_COLORS,resolveEventColor,resolveTrackColor} from '@/lib/editor/track-colors';
import {COMPOSITE_LABEL} from '@/lib/editor/compositor';
import { RENDER_PRESETS } from '@/lib/editor/render-presets';
import {PresetPreview} from './preset-preview';
import {duplicateForDrag} from '@/lib/editor/duplicate-drag';
import {applyTextPreset} from '@/lib/editor/text-presets';
import { resolveShortcut, shortcutLabel } from "../../lib/editor/shortcuts";
import { projectNameFromFile,ProjectFileWriter,type ProjectFileHandle,type ProjectPickerWindow } from '@/lib/editor/project-file';
import { WaveformDisplayContext } from './audio-waveform';
import { waveformSource } from '@/lib/editor/waveform-source';
import { LatestPreview } from '@/lib/editor/latest-preview';
import { useCallback,useEffect,useLayoutEffect,useRef,useState, type DragEvent as ReactDragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { Camera,FilePlus,FolderOpen,Save,Undo2,Redo2,Scissors,Copy,Clipboard,Trash2,Magnet,Repeat2,Play,Pause,Square,SkipBack,SkipForward,StepBack,StepForward,Film,Music,Type,Plus,Settings,Download,Link,ZoomIn,ZoomOut,HelpCircle,SlidersHorizontal,Folder,ImageIcon,Captions,FileQuestion,Import,Search,Palette,Flag,Mic,ScreenShare,Grid3x3 } from 'lucide-react';
import { TabsContent } from '@/components/ui/tabs';
import {DockWorkspace,type WorkspaceActions} from './dock-workspace';
import {WorkspacePresets} from './workspace-presets';
import { WindowHeading, ShortcutGuide } from './window-content';
import { Dialog,DialogContent,DialogTitle,DialogDescription } from '@/components/ui/dialog';
import { DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem,DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { registerProjectTool } from '@/lib/editor/webmcp';
import { WorkspaceMenu,WorkspaceMenuItem } from './workspace-menu';
import { EventProperties } from './event-properties';
import { Progress } from '@/components/ui/progress';
import { Tool,Choice,Range,Field,Check } from './controls';
import { Project,Event,Media,Track,TrackColor,Transform,CropMask,History,newProject,newTrack,newEvent,clone,ticks,seconds,frameTicks,quantize as snapToFrames,uid,endTime,pose,split,trim,removeEvents,linkedIds,autoCrossfade,crossfadePairs,parseProject,selectionRange,Ripple,slip,slide,rippleTrimToCursor,rippleMove,threePointEdit,generator as mediaGenerator,GeneratorKind,VideoEffectKind,TransitionKind,AudioBus,AudioPoint,MaskPath,newBus,normalizeRange,playbackSpan,RESAMPLE_LABEL,ResampleMode,syncEvents,toggleReverse,lockedIds } from '@/lib/editor/project';
import { MediaLibrary } from '@/lib/editor/media';
import { compose } from '@/lib/editor/compositor';
import { PlaybackAudio, PREVIEW_SPEEDS } from '@/lib/editor/audio';
import { TIMECODE_FORMATS, TIMECODE_LABEL, TIMECODE_NOTE, TimecodeFormat, driftSeconds, formatShortTimecode, formatTimecode, effectiveFormat, isDropFrameRate, parseTimecode } from '@/lib/editor/timecode';
import { capabilities,renderProject,EXPORT_MEMORY_WARN,plannedFrames,resolveRange,QUALITY_LABEL,ExportSettings,ExportProgress,ExportQuality,ExportFormat } from '@/lib/editor/export';
import { canSaveRenderToFile,canPickRenderFolder,chooseRenderFile,chooseRenderFolder,folderFile,type RenderFileHandle,type RenderFolderHandle } from '@/lib/editor/export-file';
import { BatchJob,BATCH_STATUS_LABEL,appendJobs,audioTrackJobs,fileNameFor,jobProject,settingsProblem,summarize,variantSettings } from '@/lib/editor/batch';
import { detectInterchange,parseInterchange,ImportReport } from '@/lib/editor/interchange';
import { PanCropWindow } from './pan-crop';
import { TimelineEventRow,type TimelineActions } from './timeline-event-row';
import { TransportToolbar } from './transport-toolbar';
import { WelcomeSplash } from './welcome-splash';
import { mostrarBienvenida } from '@/lib/editor/welcome-preference';
import {RenderWorkspace} from './render-workspace';
import {rememberRenderRate,renderFileName,estimatedRenderBytes} from '@/lib/editor/render-details';
import { RenderSuccess } from './render-success';
import { makeOutcome,type RenderOutcome } from '@/lib/editor/render-success';
import { DropFilesAnywhere } from './drop-files-anywhere';
import { TIMELINE_TOOLS,idsInBox,normalizeBox,TOOL_NOTE,zoomForRange,type TimelineTool } from '@/lib/editor/timeline-tools';
import { rangeIds } from '@/lib/editor/range-selection';
// El navegador no tipa `beforeinstallprompt` en el DOM estándar: se declara lo poco que se usa.
type EventoInstalacion = globalThis.Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }> };
 // El icono de instalar, con la forma que usa el navegador: una ventana con un «+».
 function IconoInstalar() {
  return (
   <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
    <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round">
     <rect x="1.6" y="5.2" width="9.2" height="9.2" rx="1.4" />
     <path d="M1.6 7.8h9.2" opacity="0.6" />
    </g>
    <path d="M12.6 1.4v5.4M9.9 4.1h5.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
   </svg>
  );
 }

import { PreviewOverlay } from './preview-overlay';
import { TitlesWindow } from './titles';
import {planTimelineZoom,minimumTimelineZoom,timelineTickStep} from '@/lib/editor/timeline-zoom';
// «Cuantizar a fotogramas» es un interruptor de la barra (Vegas Pro 15). Apagado, las posiciones se redondean a
// ticks —el paso más fino del proyecto— en lugar de caer siempre en el fotograma más cercano.
let cuantizarFotogramas = true;
const cuantizaA = (value: number, fps: { num: number; den: number }) => (cuantizarFotogramas ? snapToFrames(value, fps) : Math.round(value));
const quantize = cuantizaA;
import {frameThrottle} from '@/lib/editor/frame-throttle';
import {describeMediaDrop,planMediaDrop} from '@/lib/editor/drop-targets';
import {captureName,captureDesktopFrame,ScreenCaptureCrop} from './screen-capture';
import {GeneratorEditor} from './generator-editor';
import {GENERATOR_DRAG,isGenerator,insertGenerator} from '@/lib/editor/generator-drop';
import {transitionJunctions,describeTransitionDrop,planTransitionDrop} from '@/lib/editor/transition-drop';
import {setEventOpacity,setEventsOpacity} from '@/lib/editor/event-opacity';
import { Meters } from './meters';
import { createMeterStore, SILENT_READING } from '@/lib/editor/meter-store';
import { restoreWorkspaceWindow, useWorkspaceWindows } from './workspace-windows';
import { EffectsPanel } from './effects-panel';
import { EffectsWindow } from './effects';
import { Mixer } from './mixer';
import { EnvelopeLane,EnvelopeMode } from './envelope';
import { Trimmer } from './trimmer';
import { EFFECT_DESCRIPTION,EFFECT_KINDS,EFFECT_LABEL,defaultEffect } from '@/lib/editor/effects';
import { TRANSITION_GROUP,TRANSITION_KINDS,TRANSITION_GROUPS,TRANSITION_LABEL,TRANSITION_NOTE } from '@/lib/editor/transitions';
import { transcribe,buildSrt,parseSrt,renderSpeechAudio,keywords,searchableWord,wordCuesOf,planWordResources,groupWordCues,subtitleWordsLabel,speechSelection,shiftCues,Cue } from '@/lib/editor/speech';
import { STUDIO_CAPTIONS } from '@/lib/editor/text-presets';
import { addSubtitles, SUBTITLE_PRESETS, type SubtitlePresetId } from '@/lib/editor/subtitles';
import { searchVideos,pickFile,downloadFile,pexelsFileName,attribution } from '@/lib/editor/pexels';
import { PROJECT_CLEANUP_KEY, saveProject } from '@/lib/editor/project-library';
import { ProjectCleanup } from './project-cleanup';
import { ProjectHub } from './project-hub';
import { saveLocal,recover,downloadProject,download,storeFile,readFile,storageHeadroom,marcarPendiente,hayCambiosSinGuardar,estadoDeGuardado,olvidarProyecto,clearTemporaryMedia } from '@/lib/editor/storage';
import { applyProjectTemplate,describeFormat,detectTemplate,templateById,templateItems } from '@/lib/editor/templates';
import { AttributeGroupId,attributeCount,copyAttributes,describeAttributes,groupById,groupFits,groupsFor,pasteAttributes,pasteableGroups,CopiedAttributes } from '@/lib/editor/attributes';
import { upsertKey } from '@/lib/editor/pancrop';
import { barsToMask,describeBars,detectBars } from '@/lib/editor/letterbox';
import { MARKER_FORMATS,buildMarkerExport,markerFormatById,type MarkerExportFormat } from '@/lib/editor/chapters';
const fpsOptions:[string,string][]=[['24/1','24'],['25/1','25'],['30/1','30'],['30000/1001','29.970 (30000/1001)'],['24000/1001','23.976 (24000/1001)'],['50/1','50'],['60/1','60'],['60000/1001','59.940 (60000/1001)']];
// Franja de la regla, en píxeles desde su borde de arriba, que mueve la aguja al arrastrar. La regla mide 46 px
// y la aguja se dibuja en esa franja: por debajo de esta altura se agarra la aguja, por encima se marca el tramo.
const RULER_SCRUB_BAND = 24;
// Límites del zoom de la vista previa (rueda del ratón o los botones del panel).
const PREVIEW_MIN_ZOOM = .25, PREVIEW_MAX_ZOOM = 8;
// Radio, en píxeles, alrededor de la aguja en la regla que la agarra para moverla en vez de marcar el tramo.
const PLAYHEAD_GRAB_PIXELS = 7;
// Cada cuánto se sincroniza el estado de React con la reproducción. El bucle actualiza la aguja, el timecode y el
// monitor en cada fotograma (por referencia, sin re-renderizar); el estado se pone al día cuatro veces por
// segundo, que es de sobra para los diálogos, la barra de estado y cualquier otra vista que lea el cursor.
const CURSOR_SYNC_TICKS = 176400000;      // 0,25 s en la base de tiempo del proyecto
// Icono del complemento de texto, como el que VEGAS pone en la barra del evento: una pantalla con la página de
// texto delante (la primera chapa de la imagen de referencia). Es el botón que abre el editor de texto.
// Los dos tipos de dato que se pueden soltar sobre la línea de tiempo.
const EFFECT_DRAG='application/sinaloa-video-effect';
const MEDIA_DRAG='application/corte15-media',TRANSITION_DRAG='application/corte15-transition';
// Identificador local del proyecto abierto: la biblioteca guarda una copia por identificador y la recuperación conserva
// el mismo al recargar, para actualizar esa entrada y no crear una nueva cada vez.
const PROJECT_ID_KEY=windowSessionKey('corte15-project-id-v1');
function defaultProjectName(){
  const now=new Date(),two=(value:number)=>String(value).padStart(2,'0');
  return `Proyecto ${two(now.getDate())}/${two(now.getMonth()+1)} ${two(now.getHours())}:${two(now.getMinutes())}`;
}
// Un proyecto vacío no llena la biblioteca: solo se guarda cuando ya tiene medios o eventos.
const projectHasWork=(project:Project)=>project.events.length>0||project.media.length>0;
const fpsValue=(p:{fps:{num:number;den:number}})=>`${p.fps.num}/${p.fps.den}`;
const readFps=(v:string)=>{const [num,den]=v.split('/').map(Number);return {num,den};};
// Aviso del formato de timecode elegido: si no admite descarte, o si el descarte no vale para esta velocidad.
const effectiveNote=(project:{fps:{num:number;den:number};timecodeFormat?:TimecodeFormat})=>{
  const chosen=project.timecodeFormat??'non-drop';
  if(chosen==='drop-frame'&&!isDropFrameRate(project.fps))return ' Esta velocidad no admite descarte (solo 29,97 y 59,94 fps), así que se muestra sin descarte.';
  if(effectiveFormat(chosen,project.fps)==='non-drop'&&isDropFrameRate(project.fps)){
    const drift=Math.abs(driftSeconds(ticks(3600),project.fps,'non-drop'));
    return ` A una hora de proyecto, este formato va ${drift.toFixed(2)} s por detrás del reloj real: el descarte existe para eso.`;
  }
  return '';
};
// Lectura de medidores en reposo: vive en `meter-store`, junto al almacén, porque la comparten el editor y el
// panel de medidores.
// Pose neutra, para cuando no hay nada seleccionado que redimensionar en la vista previa.
const NEUTRAL_POSE:Transform={x:0,y:0,scale:1,rotation:0,opacity:1,crop:0};
// Qué audio se transcribe: todo el proyecto o solo lo que está seleccionado en la línea de tiempo (una pista de
// audio entera, si se elige su cabecera, o los clips elegidos dentro de ella).
type SubtitleScope='project'|'selection';
export default function Editor(){
 useWorkspaceWindows();
 const projectFile=useRef<ProjectFileHandle|null>(null),projectWriter=useRef(new ProjectFileWriter());
 const librarySaveRef=useRef(false);
 const [project,setProject]=useState<Project|null>(null),pRef=useRef<Project|null>(null),history=useRef(new History()),library=useRef(new MediaLibrary()),audio=useRef(new PlaybackAudio());
 const [waveGain,setWaveGain]=useState(4);
 const [previewSpeed,setPreviewSpeed]=useState(1);
 const [closePrompt,setClosePrompt]=useState(false),[closing,setClosing]=useState(false);
 const closingRef=useRef(false);
 const discardRecoveryRef=useRef(false);
 const cleanedProject=useRef<Project|null>(null);
 const [recorderRestore,setRecorderRestore]=useState(0),[screenRestore,setScreenRestore]=useState(0);const screenRecordingAt=useRef(0);
 const [recordingOpen,setRecordingOpen]=useState(false);const recordingOpenRef=useRef(false);const recordingAt=useRef(0);
 // Grabadora de pantalla: comparte una ventana o la pantalla completa y deja el vídeo en el proyecto o en un archivo.
 const [screenOpen,setScreenOpen]=useState(false);const screenOpenRef=useRef(false);
 // Mientras se reimportan los medios de un proyecto recién abierto: la biblioteca aún no los tiene y no son «faltantes».
 const [restoringMedia,setRestoringMedia]=useState(false);
 const [soundTarget,setSoundTarget]=useState<{id:string;mediaId:string;file:File;name:string;from:number;to:number}|null>(null);
 const [voiceProgress,setVoiceProgress]=useState<number|null>(null);const voiceAbort=useRef<AbortController|null>(null);
 useEffect(()=>()=>voiceAbort.current?.abort(),[]);
 const [cursor,setCursor]=useState(0),cursorRef=useRef(0),[selected,setSelected]=useState<string[]>([]),[mediaSelected,setMediaSelected]=useState<string|null>(null),[playing,setPlaying]=useState(false),[draggingPlayhead,setDraggingPlayhead]=useState(false),[trackDropIndex,setTrackDropIndex]=useState<number|null>(null),playingRef=useRef(false),startPosition=useRef(0);
 const [status,setStatus]=useState('Listo'),[busy,setBusy]=useState(false),[tab,setTab]=useState('media'),[filter,setFilter]=useState('all'),[search,setSearch]=useState(''),[zoom,setZoom]=useState(65),[snap,setSnap]=useState(true),[loop,setLoop]=useState(false),[ripple,setRipple]=useState<Ripple>('off');
 const [desktopCaptureFrame,setDesktopCaptureFrame]=useState<File|null>(null);
 const capturePending=useRef(false);
 const [quality,setQuality]=useState('half'),[gotoText,setGotoText]=useState(''),[dialog,setDialog]=useState(''),[trackId,setTrackId]=useState<string|null>(null),[cap,setCap]=useState({mp4:false,webm:false,wav:false,mp3:false}),[exportSettings,setExportSettings]=useState<ExportSettings>({width:1280,height:720,fps:{num:30,den:1},format:'mp4',quality:'medium',scope:'full',start:0,end:0,includeVideo:true,includeAudio:true,bitrateMbps:null}),[preset,setPreset]=useState('mp4-720'),[progress,setProgress]=useState<ExportProgress|null>(null),[rendering,setRendering]=useState(false),[batch,setBatch]=useState<BatchJob[]>([]);
 const [cacheMedia,setCacheMedia]=useState(true),[relinkId,setRelinkId]=useState<string|null>(null),[storageInfo,setStorageInfo]=useState('');
 const [importReport,setImportReport]=useState<ImportReport|null>(null);
 const [zoomWidthFloor,setZoomWidthFloor]=useState(0),[timelineViewport,setTimelineViewport]=useState(900),[fitTimeline,setFitTimeline]=useState(false);
 // Instalación en el escritorio: el navegador avisa con `beforeinstallprompt` y la ventana instalada se reconoce por
 // `display-mode: standalone`. En esa ventana no hay barras del navegador, que es lo que se busca: los atajos del
 // editor (Alt+flecha, Ctrl+T, etc.) dejan de chocar con el historial y las pestañas.
 const [instalada,setInstalada]=useState(()=>typeof window!=='undefined'&&(window.matchMedia?.('(display-mode: standalone)').matches||(navigator as Navigator&{standalone?:boolean}).standalone===true));
 const [instalacion,setInstalacion]=useState<EventoInstalacion|null>(null);
 // Barra de transporte y edición: herramienta activa (normal, envolventes, selección o zoom), su menú, y los
 // interruptores de Vegas que el editor sí puede cumplir (fundidos automáticos, ignorar la agrupación, cuantizar a
 // fotogramas y bloqueo de envolventes). El modo de rizo ya existía y ahora también se cambia desde la barra.
 const [tool,setTool]=useState<TimelineTool>('normal'),[toolMenuOpen,setToolMenuOpen]=useState(false),[crossfades,setCrossfades]=useState(true),[ignoreGrouping,setIgnoreGrouping]=useState(false),[quantizeFrames,setQuantizeFrames]=useState(true),[lockEnvelopes,setLockEnvelopes]=useState(false);
 const [marquee,setMarquee]=useState<{left:number;top:number;width:number;height:number}|null>(null);
 // Ventana de bienvenida: se abre al arrancar y al abrir o crear un proyecto; se va sola a los 7 s o con la X.
 const [bienvenida,setBienvenida]=useState(false);
 // Ventana de proyectos (continuar, guardados, abrir o crear): sale al abrir la aplicación con bienvenida o sin
 // ella. Al abrir un archivo o crear un proyecto desde el editor no se abre: el usuario ya está trabajando.
 const [hub,setHub]=useState(false);
 const entraAlHub=useRef(true);
 const projectId=useRef('');
 const abrirDesdeHub=useRef(false);
 const cerrarBienvenida=useCallback(()=>{setBienvenida(false);if(entraAlHub.current)setHub(true);entraAlHub.current=false;},[]);
 // Confirmación del renderizado: el blob se guarda para poder volver a descargarlo desde el aviso.
 const [exportName,setExportName]=useState('');
 const [renderDone,setRenderDone]=useState<{outcome:RenderOutcome;blob:Blob|null}|null>(null);
 // Archivos que se están arrastrando sobre la ventana: se muestra el aviso de «suelta para importar».
 const [arrastrandoArchivos,setArrastrandoArchivos]=useState(false);
 // Hay cambios sin guardar (se ve en la barra de título y es lo que hace que al cerrar se pregunte).
 const [sinGuardar,setSinGuardar]=useState(false);
 const recordNote=rendering||busy?'Espera a que termine la operación actual.':null;
 const timelineSpan=Math.max(30,seconds(project?endTime(project):0)+10);
 const opacityStart=useRef<{project:Project;id:string;ids:string[]}|null>(null);
  // Ancla de la selección para Mayús+clic: el evento del último clic sin Mayús, desde el que se extiende el rango.
  const selectionAnchor=useRef<string|null>(null);
  // Ctrl cambia el ancla del rango, pero U sigue el primer clip de la selección.
  const selectionOrigin=useRef<string|null>(null);
  useEffect(()=>{
   if(selectionOrigin.current&&!selected.includes(selectionOrigin.current))selectionOrigin.current=null;
  },[selected]);
 const [envelopeMode,setEnvelopeMode]=useState<EnvelopeMode>('off'),envelopeStart=useRef<Project|null>(null),maskStart=useRef<Project|null>(null);
 // Ancho del panel de medidores del maestro: se ajusta arrastrando el divisor que lo separa de la vista previa
 // para poder leer sus notas. Empieza en 132 px y se queda donde lo dejes.
 const workspace=useRef<WorkspaceActions>(null);
 function resetWorkspace(){workspace.current?.reset();setStatus('Interfaz restablecida');}
 // Carril sobre el que se está arrastrando algo, para resaltarlo mientras se suelta.
 const [dropLane,setDropLane]=useState<string|null>(null);
 // Zoom de la vista previa: 1 es «ajustado al panel». Se cambia con la rueda del ratón sobre el monitor y con
 // los botones del panel; el monitor se desplaza cuando la vista es más grande que el hueco.
 const [capturingFrame,setCapturingFrame]=useState(false);
 const captureFrameLock=useRef(false);
 const [previewZoom,setPreviewZoom]=useState(1);
 const [previewGuides,setPreviewGuides]=useState(true);
 useEffect(()=>{
   try { setPreviewGuides(localStorage.getItem('sinaloa-preview-guides')!=='off'); } catch {}
 },[]);
 function togglePreviewGuides(){
   setPreviewGuides(!previewGuides);
   try { localStorage.setItem('sinaloa-preview-guides',previewGuides?'off':'on'); } catch {}
 }
 const [monitorSize,setMonitorSize]=useState({width:0,height:0});
 const monitorRef=useRef<HTMLDivElement|null>(null);
 const monitorObserver=useRef<ResizeObserver|null>(null);
 const previewZoomRef=useRef(1);
 const pendingZoomAnchor=useRef<{x:number;y:number;offsetX:number;offsetY:number}|null>(null);
 // La rueda acerca y aleja la vista previa; el oyente es nativo (enganchado al montar el monitor) para poder
 // cancelar el desplazamiento de la página: React registra los suyos como pasivos y no deja llamar a
 // preventDefault. El zoom se ancla en el punto que hay bajo el puntero, así que se acerca a lo que miras.
 const onMonitorWheel=(event:WheelEvent)=>{
  const node=monitorRef.current;
  if(!node||!event.deltaY)return;
  const frameNode=node.querySelector('.monitor-frame');
  const monitorBox=node.getBoundingClientRect();
  const frameBox=frameNode?.getBoundingClientRect();
  if(frameBox&&frameBox.width>0&&frameBox.height>0){
   pendingZoomAnchor.current={
    x:(event.clientX-frameBox.left)/frameBox.width,
    y:(event.clientY-frameBox.top)/frameBox.height,
    offsetX:event.clientX-monitorBox.left,
    offsetY:event.clientY-monitorBox.top,
   };
  }
  event.preventDefault();
  const factor=Math.exp(-event.deltaY*(event.deltaMode===0?.0015:.02));
  const next=Math.max(PREVIEW_MIN_ZOOM,Math.min(PREVIEW_MAX_ZOOM,Number((previewZoomRef.current*factor).toFixed(4))));
  previewZoomRef.current=next;
  setPreviewZoom(next);
 };
 // Observador del monitor y oyente de la rueda: se montan con el nodo, así que sobreviven a que el proyecto
 // llegue después del primer dibujo (al principio se ve «Abriendo Sinaloa Pro» y todavía no hay monitor).
 const attachMonitor=useCallback((node:HTMLDivElement|null)=>{
  monitorObserver.current?.disconnect();monitorObserver.current=null;
  const previous=monitorRef.current;
  if(previous&&previous!==node)previous.removeEventListener('wheel',onMonitorWheel);
  monitorRef.current=node;
  if(!node)return;
  const measure=()=>setMonitorSize(current=>current.width===node.clientWidth&&current.height===node.clientHeight?current:{width:node.clientWidth,height:node.clientHeight});
  measure();
  if(typeof ResizeObserver!=='undefined'){const observer=new ResizeObserver(measure);observer.observe(node);monitorObserver.current=observer;}
  else window.addEventListener('resize',measure);
  node.addEventListener('wheel',onMonitorWheel,{passive:false});
 },[]);
 const [draftKeys,setDraftKeys]=useState({groq:'',pexels:''});
 const [apiKeys,setApiKeys]=useState({groq:'',pexels:''});
 const [aiBusy,setAiBusy]=useState('');
 const previewUndo=useRef<Project|null>(null);
 const [junctionTarget,setJunctionTarget]=useState<string|null>(null);
 const [junctionSeconds,setJunctionSeconds]=useState(.5);
 const [transcript,setTranscript]=useState<{text:string;cues:Cue[]}|null>(null);
 // Las palabras de esta sesión con los tiempos que devolvió el servicio: los recursos de Pexels se colocan con
 // esta precisión, aunque el .srt se guarde agrupado en líneas de varias palabras.
 const [transcriptWords,setTranscriptWords]=useState<Cue[]>([]);
 // Palabras que lleva cada subtítulo (una línea de texto). 0 = una línea por frase de la transcripción.
 const [subtitleWords,setSubtitleWords]=useState(()=>{
  try{
   const raw=localStorage.getItem('corte15-subtitle-words');
   if(raw===null)return 4;
   const stored=Number(raw);
   return Number.isInteger(stored)&&stored>=0&&stored<=12?stored:4;
  }catch{return 4;}
 });
 // Plantilla premium de los subtítulos generados; «classic» mantiene el contorno de siempre.
 function chooseSubtitlePreset(id:SubtitlePresetId){
   setSubtitlePreset(id);
   if(id.startsWith('viral-'))setSubtitleWords(4);
   try{localStorage.setItem('corte15-subtitle-preset',id);}catch{}
 }
 const [subtitlePreset,setSubtitlePreset]=useState<SubtitlePresetId>(()=>{
  try{
   const raw=localStorage.getItem('corte15-subtitle-preset');
   return SUBTITLE_PRESETS.some(([id])=>id===raw)?raw as SubtitlePresetId:'classic';
  }catch{return 'classic';}
 });
 // Qué audio se transcribe al generar subtítulos. No se recuerda entre sesiones: depende de lo que haya
 // seleccionado ahora mismo, así que cada botón que abre el diálogo lo deja en el modo que le corresponde.
 const [subtitleScope,setSubtitleScope]=useState<SubtitleScope>('project');
 const [pexelsQuery,setPexelsQuery]=useState('');
 const [pexelsMode,setPexelsMode]=useState<'query'|'transcript'>('transcript');
 const [pexelsCount,setPexelsCount]=useState(4);
 const [pexelsOrientation,setPexelsOrientation]=useState<'landscape'|'portrait'|'any'>('landscape');
 // Capability probing by API presence, never by browser name.
 const [support,setSupport]=useState<{decode:boolean;encode:boolean;audio:boolean}|null>(null);
 const [markerEdit,setMarkerEdit]=useState<{id:string;name:string}|null>(null);
 const [mergeIds,setMergeIds]=useState<string[]|null>(null),[mergeName,setMergeName]=useState('Vídeo unido'),[mergeError,setMergeError]=useState('');
 const mergeBusy=useRef(false);
 const [contextMenu,setContextMenu]=useState<{x:number;y:number;title?:string;items:WorkspaceMenuItem[]}|null>(null);
 // Atributos copiados de un evento (efectos, plantilla, encuadre…) y el diálogo para elegir qué se pega.
 const [copiedAttributes,setCopiedAttributes]=useState<CopiedAttributes|null>(null);
 const [attributeTarget,setAttributeTarget]=useState<{id:string;groups:AttributeGroupId[]}|null>(null);
 // Formato elegido para exportar los marcadores (capítulos o subtítulos).
 const [markerFormat,setMarkerFormat]=useState<MarkerExportFormat>('txt');
 const canvas=useRef<HTMLCanvasElement>(null),fileInput=useRef<HTMLInputElement>(null),projectInput=useRef<HTMLInputElement>(null),relinkInput=useRef<HTMLInputElement>(null),timeline=useRef<HTMLDivElement>(null),clipboard=useRef<Event[]>([]),abort=useRef<AbortController|null>(null),previewQueue=useRef<LatestPreview|null>(null),previewBack=useRef<HTMLCanvasElement|null>(null),ready=useRef(false),arranque=useRef(true),zoomRef=useRef(zoom),trackIdRef=useRef<string|null>(null),trackDropRef=useRef<number|null>(null),pendingScroll=useRef<{time:number;pointerX:number}|null>(null),aiAbort=useRef<AbortController|null>(null);
 // La aguja y el timecode grande se actualizan por referencia durante la reproducción (ver el bucle de
 // reproducción); los medidores van por su propio almacén para que su lectura por fotograma no repinte el editor.
 const playbackPosition=useRef(0),playbackHeadRef=useRef<HTMLDivElement>(null);
 const playheadRef=useRef<HTMLDivElement>(null),timecodeRef=useRef<HTMLDivElement>(null),meterStore=useRef(createMeterStore()),syncedCursor=useRef(0),dialogRef=useRef('');
 const p=project;
 // Estado del evento al abrir su ventana de Propiedades: «Cancelar» devuelve el evento a como estaba. Se copia
 // el evento y los que van enlazados con él, porque los interruptores se aplican a todo el grupo.
 const eventSnapshot=useRef<{ids:string[];events:Event[]}|null>(null);
 zoomRef.current=zoom;trackIdRef.current=trackId;previewZoomRef.current=previewZoom;dialogRef.current=dialog;
 useEffect(()=>{if(junctionTarget&&!selected.includes(junctionTarget))setJunctionTarget(null);},[selected,junctionTarget]);
 useEffect(()=>registerProjectTool(()=>pRef.current),[]);
 // La rueda acerca y aleja la vista previa; el oyente es nativo (enganchado al montar el monitor) para poder
 // cancelar el desplazamiento de la página: React registra los suyos como pasivos y no deja llamar a
 // preventDefault. El zoom se ancla en el punto que hay bajo el puntero, así que se acerca a lo que miras.
 // Después de cambiar el zoom se coloca el desplazamiento para que el punto agarrado no se mueva de sitio.
 useLayoutEffect(()=>{
  const node=monitorRef.current;const anchor=pendingZoomAnchor.current;
  if(!node||!anchor)return;
  pendingZoomAnchor.current=null;
  const frameNode=node.querySelector('.monitor-frame') as HTMLElement|null;
  if(!frameNode)return;
  const frameBox=frameNode.getBoundingClientRect();
  node.scrollLeft=anchor.x*frameBox.width-anchor.offsetX;
  node.scrollTop=anchor.y*frameBox.height-anchor.offsetY;
 },[previewZoom,monitorSize]);
 // El cursor puede moverse sin que se pierda el destino de una ventana de edición.
 const fxOpen=dialog==='effects'||dialog==='trackeffects';
 const panelKind=['event','effects','titles','generator','pancrop'].includes(dialog)?'event'
   :['track','trackbuttons','trackmotion','trackeffects'].includes(dialog)?'track'
   :dialog==='trimmer'?'media':null;
 const [lastTarget,setLastTarget]=useState<{kind:string;id:string}|null>(null);
 const pickedEvent=panelKind==='event'?p?.events.find(e=>e.id===selected[0]):undefined;
 const compatible=dialog==='titles'?pickedEvent?.kind==='text'
   :dialog==='generator'?pickedEvent?.kind==='color'&&!pickedEvent.adjustmentLayer
   :dialog==='pancrop'?pickedEvent?.kind!=='audio':true;
 const selectionId=panelKind==='track'?trackId:panelKind==='media'?mediaSelected:compatible?pickedEvent?.id:null;
 const panelId=selectionId??(lastTarget?.kind===panelKind?lastTarget?.id:undefined);
 const panelEvent=panelKind==='event'?p?.events.find(e=>e.id===panelId):undefined;
 const panelTrack=panelKind==='track'?p?.tracks.find(t=>t.id===panelId):undefined;
 const panelMedia=panelKind==='media'?p?.media.find(m=>m.id===panelId):undefined;
 useLayoutEffect(()=>{
   if(!panelKind){setLastTarget(null);return;}
   if(!panelId||(!panelTrack&&!panelEvent&&!panelMedia)){setDialog('');return;}
   if(lastTarget?.kind!==panelKind||lastTarget.id!==panelId)setLastTarget({kind:panelKind,id:panelId});
 },[panelKind,panelId,panelTrack,panelEvent,panelMedia,lastTarget]);
 // La ventana de Propiedades toma una copia del evento al abrirse: si se pulsa «Cancelar», el evento vuelve
 // exactamente a ese estado. Se vuelve a copiar solo cuando cambia el evento seleccionado.
 useEffect(()=>{
  if(dialog!=='event'){eventSnapshot.current=null;return;}
  const current=pRef.current,id=panelId;
  if(!current||!id){return;}
  if(eventSnapshot.current?.ids.includes(id))return;
  const ids=linkedIds(current,[id]);
  const events=current.events.filter(item=>ids.includes(item.id)).map(item=>clone(item));
  eventSnapshot.current=events.length?{ids,events}:null;
 },[dialog,selected,panelId]);
 useEffect(()=>{
  const disponible=(evento:globalThis.Event)=>{evento.preventDefault();setInstalacion(evento as EventoInstalacion);};
  const hecha=()=>{setInstalada(true);setInstalacion(null);setStatus('Sinaloa Pro quedó instalado: ábrelo desde el escritorio para tener su propia ventana, sin las barras del navegador.');};
  window.addEventListener('beforeinstallprompt',disponible);
  window.addEventListener('appinstalled',hecha);
  return()=>{window.removeEventListener('beforeinstallprompt',disponible);window.removeEventListener('appinstalled',hecha);};
 },[]);
 function report(e:unknown){setStatus(e instanceof Error?e.message:String(e));}
 function pause(){playbackRequest.current++;if(playingRef.current){cursorRef.current=playbackPosition.current;paintCursor(cursorRef.current);}playingRef.current=false;setPlaying(false);audio.current.stop();meterStore.current.set(SILENT_READING);setCursor(cursorRef.current);}
 function seek(value:number,keepPlaying=false){
  const v=Math.max(0,value);
  if(keepPlaying&&playingRef.current){
   // Place the edit cursor without touching the playback clock, audio queue or monitor.
   cursorRef.current=v;startPosition.current=v;
   if(playheadRef.current)playheadRef.current.style.left=`${seconds(v)*zoomRef.current}px`;
   setCursor(v);return;
  }
  pause();if(v!==cursorRef.current)previewQueue.current?.cancel();
  cursorRef.current=v;paintCursor(v);setCursor(v);
 }
 // La aguja y el timecode grande, sin pasar por React: es lo que sigue al cursor en cada fotograma de la
 // reproducción (y también al mover la aguja con el ratón, para que no haya saltos entre fotogramas). Solo usa
 // referencias, así que no depende de nada del render y el bucle de reproducción no se reinicia.
 const paintCursor=useCallback((value:number)=>{
  const current=pRef.current;
  if(playheadRef.current)playheadRef.current.style.left=`${seconds(value)*zoomRef.current}px`;
  if(timecodeRef.current&&current)timecodeRef.current.textContent=formatTimecode(value,current.fps,current.timecodeFormat??'non-drop');
 },[]);
 // Todo lo que cambia el proyecto (`edit` y los gestos) pasa por aquí: se apunta que hay trabajo sin guardar para que
 // el aviso al cerrar distinga las ediciones pendientes del proyecto ya guardado.
 function replace(next:Project){pRef.current=next;setProject(next);if(!arranque.current){marcarPendiente(true);setSinGuardar(true);}}
 // Timecode con el formato del proyecto (SMPTE sin descarte, con descarte o segundos). Es el que usa toda la
 // interfaz: regla, monitor, eventos, estado y diálogos. Fuera del render (avisos, mensajes) se usa `tcOf`.
 function tc(value:number){const current=pRef.current??p;return current?formatTimecode(value,current.fps,current.timecodeFormat??'non-drop'):'';}
 function tcShort(value:number){const current=pRef.current??p;return current?formatShortTimecode(value,current.fps,current.timecodeFormat??'non-drop'):'';}
 // Una edición (cortar, mover, borrar, pegar…) **no** detiene la reproducción: el monitor y el audio siguen mientras se
 // monta. Solo se para al abrir otro proyecto, al exportar o al pulsar detener.
 function edit(fn:(draft:Project)=>void){const current=pRef.current;if(!current||rendering)return;history.current.push(current);const next=clone(current);fn(next);for(const [i,t] of next.tracks.entries())if(t.parentId&&!next.tracks.slice(0,i).some(parent=>parent.id===t.parentId))t.parentId=undefined;replace(next);}
 function undo(){if(!pRef.current)return;pause();replace(history.current.undo(pRef.current));setSelected([]);}
 function redo(){if(!pRef.current)return;pause();replace(history.current.redo(pRef.current));setSelected([]);}
 const [,refreshMedia]=useState(0);
 const playbackRequest=useRef(0);
 function disposeLibrary(){
  audio.current.preview.clear();
  const old=library.current;
  library.current=new MediaLibrary();
  old.dispose();
 }
 function audioIds(project:Project){
  const audio=new Set(project.media.filter(m=>m.hasAudio).map(m=>m.id));
  return [...new Set(project.events.filter(e=>e.kind==='audio'&&e.mediaId&&audio.has(e.mediaId))
   .sort((a,b)=>a.start-b.start).map(e=>e.mediaId!))];
 }
 async function restoreMedia(next:Project){
  setBusy(true);setRestoringMedia(true);syncMediaUsage(next);
  const lib=library.current,current=()=>library.current===lib;
  const used=usedMediaIds(next),audible=audioIds(next);
  const first=new Set(next.events.filter(e=>e.start<=cursorRef.current&&e.start+e.duration>cursorRef.current).map(e=>e.mediaId));
  const priority=(m:Media)=>first.has(m.id)?0:used.has(m.id)?1:2;
  const files=next.media.filter(m=>m.kind!=='subtitle'&&!lib.items.has(m.id)).sort((a,b)=>priority(a)-priority(b));
  let index=0,missing=0,completed=0,lastUpdate=performance.now();
  async function worker(){
   while(current()&&index<files.length){
    const m=files[index++];
    try{
     const file=await readFile(m.id);
     if(!current())return;
     if(!file){missing++;continue;}
     try{await lib.restore(file,m,current);}
     catch{
      if(!current())return;
      // Conservar la importación compatible para formatos que necesitan conversión nativa.
      await lib.import(file,m.id,m.preserveAudioRate,{withAudio:false});
     }
    }catch{missing++;}
    finally{
     completed++;
     if(current()&&performance.now()-lastUpdate>120){
      lastUpdate=performance.now();
      setStatus('Abriendo medios · '+completed+' de '+files.length);
      refreshMedia(n=>n+1);
      if(!playingRef.current)paintPreview(cursorRef.current);
     }
    }
   }
  }
  if(files.length)setStatus('Abriendo medios · 0 de '+files.length);
  await Promise.all(Array.from({length:Math.min(3,files.length)},worker));
  if(!current())return;
  setBusy(false);setRestoringMedia(false);refreshMedia(n=>n+1);
  const note=missing?missing+' medio(s) faltante(s). Prueba «Reintentar copias guardadas» o pulsa Revincular.':'';
  setStatus(note||(next.media.length?'Proyecto abierto.':'Listo. Importa medios para comenzar.'));
  if(audible.length){
   const position=seconds(cursorRef.current);
   audio.current.preview.onError=setStatus;
   audio.current.preview.prepare(next,lib,position,position+.5);
  }
  // Los picos guardados ya se pueden editar. Compartir la cola con reproducción y renderizado.
  void (async()=>{
   for(const id of audible){
    if(!current())return;
    const runtime=lib.items.get(id);
    if(!runtime||runtime.pcm)continue;
    const ok=await lib.ensurePcm(id);
    if(!current())return;
    if(ok)refreshMedia(n=>n+1);
    else if(runtime===lib.items.get(id))setStatus(note+' No se pudo preparar el audio de «'+runtime.file.name+'».');
   }
  })();
 }
 // La biblioteca solo guarda decodificado el audio de los medios que la línea de tiempo usa. Así un proyecto con
 // muchos medios importados (o con medios borrados que solo se conservan para deshacer) no agota la memoria: lo que
 // no suena se suelta y se vuelve a decodificar cuando hace falta.
 // Reimporta desde las copias guardadas los medios que falten, sin pedirle archivos al usuario. Sirve cuando la
 // restauración falló a medias (por ejemplo, por el audio) o cuando el medio quedó marcado como faltante.
 async function restoreMissingMedia(){
  const current=pRef.current;
  if(!current)return 0;
  const lib=library.current;
  let recovered=0;
  for(const m of current.media){
   if(m.kind==='subtitle')continue;
   if(library.current.items.has(m.id))continue;
   let file:File|undefined;
   try{file=await readFile(m.id);}catch{file=undefined;}
   if(!file)continue;
   if(lib!==library.current)return 0;
   try{await lib.restore(file,m,()=>lib===library.current);}
   catch{try{await lib.import(file,m.id,m.preserveAudioRate,{withAudio:false});}catch{continue;}}
   if(lib!==library.current)return 0;
   recovered++;
  }
  if(recovered){
   setProject({...pRef.current!});
   setStatus(`Se recuperaron ${recovered} medio(s) desde la copia guardada.`);
  }
  return recovered;
 }
 function usedMediaIds(project:Project){const ids=new Set<string>();for(const event of project.events)if(event.mediaId)ids.add(event.mediaId);return ids;}
 function syncMediaUsage(project:Project){library.current.setUsage(usedMediaIds(project),new Set(project.media.map(media=>media.id)));}
 function ensureMediaAudio(media:Media){if(!media.hasAudio||library.current.items.get(media.id)?.pcm)return;void library.current.ensurePcm(media.id).then(ok=>{if(!ok)setStatus(`«${media.name}»: no hay memoria para decodificar su audio; el clip sonará en silencio hasta que elimines medios que no uses.`);else if(pRef.current)setProject({...pRef.current});});}
 useEffect(()=>{setSupport({decode:typeof VideoDecoder!=='undefined'&&typeof AudioDecoder!=='undefined',encode:typeof VideoEncoder!=='undefined'&&typeof AudioEncoder!=='undefined',audio:typeof AudioContext!=='undefined'&&typeof AudioBuffer!=='undefined'});},[]);
 // Las claves de las APIs se leen de este navegador o, si no hay nada guardado, del entorno de compilación.
 useEffect(()=>{const env=(import.meta as unknown as {env?:Record<string,string>}).env??{};try{setApiKeys({groq:localStorage.getItem('corte15-groq-key')??env.VITE_GROQ_API_KEY??'',pexels:localStorage.getItem('corte15-pexels-key')??env.VITE_PEXELS_API_KEY??''});}catch{setApiKeys({groq:env.VITE_GROQ_API_KEY??'',pexels:env.VITE_PEXELS_API_KEY??''});}},[]);
useEffect(()=>{
   // Finish cleanup from a deliberate close; crashed sessions remain protected by their recovery.
   void clearTemporaryMedia().catch(()=>{});
   // Reopen only the recovery session.
   let next:Project;
   let recuperado=false, pendiente=false, abiertoDesdeArchivo=false;
   projectId.current=uid();
   try{
    const launched=(window as unknown as {sinaloaLaunchProject?:{contents:string;handle:ProjectFileHandle}}).sinaloaLaunchProject;
    const copia=launched?parseProject(launched.contents):estadoDeGuardado()!=='guardado'?recover():null;
    if(launched)projectFile.current=launched.handle;
    recuperado=Boolean(copia);
    pendiente=!launched&&recuperado&&estadoDeGuardado()!=='guardado';
    next=copia??newProject();
    abiertoDesdeArchivo=!!launched&&!!copia;
    if(!copia)localStorage.removeItem(windowSessionKey('sinaloa-project-file'));
    // La recuperación conserva el identificador guardado; un arranque limpio o un proyecto lanzado desde el sistema
    // estrenan entrada en la biblioteca para no pisar la del proyecto anterior.
    let storedId:string|null=null;try{storedId=localStorage.getItem(PROJECT_ID_KEY);}catch{}
    const id=launched||!copia?uid():storedId??uid();
    projectId.current=id;librarySaveRef.current=!!copia&&localStorage.getItem(windowSessionKey('sinaloa-library-save-id'))===id;try{localStorage.setItem(PROJECT_ID_KEY,id);}catch{}
    marcarPendiente(pendiente);
    setSinGuardar(pendiente);
   }catch(e){report(e);next=newProject();}
   const recoveredFile=(window as unknown as {sinaloaRecoveredFile?:{projectId:string;handle:ProjectFileHandle}}).sinaloaRecoveredFile;
   if(recuperado&&recoveredFile&&!(window as unknown as {sinaloaLaunchProject?:unknown}).sinaloaLaunchProject)projectFile.current=recoveredFile.handle;
   if(projectId.current)projectFile.current?.associateProject?.(projectId.current);
   if(projectFile.current)next={...next,name:projectNameFromFile(projectFile.current.name)};
   replace(next);
   // Reopening the desktop app is a new welcome, even when restoring its project.
   // A reload keeps the current session quiet, as in the web version.
   const navigation=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined;
   const desktopLaunch='__TAURI__' in window&&navigation?.type!=='reload';
   // An explicit file launch already chose the project: go straight to the editor.
   const lanzamiento=!abiertoDesdeArchivo&&(!recuperado||desktopLaunch);
   // `?bienvenida=no` es el modo de pruebas: no tapa la interfaz con la bienvenida ni con la ventana de proyectos.
   const sinAvisos=new URLSearchParams(window.location.search).get('bienvenida')==='no';
   // La ventana de proyectos sale al abrir la aplicación haya bienvenida o no; si hay bienvenida, se abre al
   // cerrarla. Desmarcar «Volver a mostrar» ya no se lleva por delante el lanzador de proyectos.
   const conBienvenida=lanzamiento&&!sinAvisos&&mostrarBienvenida();
   entraAlHub.current=conBienvenida;
   if(conBienvenida)setBienvenida(true);
   else if(lanzamiento&&!sinAvisos)setHub(true);
   arranque.current=false;
   ready.current=true;
   // Los avisos de arranque se ponen al terminar de restaurar los medios, para que no los pise ese mensaje.
   void restoreMedia(next).then(()=>{
    if(recuperado&&next.media.length===0)setStatus(pendiente?'Se recuperó el proyecto con cambios sin guardar.':'Proyecto abierto restaurado.');
   });void capabilities().then(setCap).catch(()=>{});void storageHeadroom().then(h=>setStorageInfo(h.supported?`${Math.round(h.usage/1048576)} MB usados · ${Math.round(h.free/1048576)} MB libres de una cuota de ${Math.round(h.quota/1048576)} MB${h.quota&&h.free<h.quota*.1?' — queda poco espacio local: descarga el proyecto y conserva tus originales.':''}`:'Este navegador no informa del espacio de almacenamiento disponible.'));return()=>{audio.current.dispose();disposeLibrary();abort.current?.abort();};},[]);
 function afterProjectCleanup(){
  cleanedProject.current=pRef.current;
  if(librarySaveRef.current&&!projectFile.current){marcarPendiente(true);setSinGuardar(true);}
  setStatus('Se eliminaron las copias internas. Los archivos originales se conservaron.');
 }
 useEffect(()=>{
  const onStorage=(event:StorageEvent)=>{if(event.key===PROJECT_CLEANUP_KEY&&event.newValue)afterProjectCleanup();};
  window.addEventListener('storage',onStorage);
  return()=>window.removeEventListener('storage',onStorage);
 },[]);
 useEffect(()=>{if(!p||!ready.current||cleanedProject.current===p)return;cleanedProject.current=null;const timer=setTimeout(()=>{if(discardRecoveryRef.current||cleanedProject.current===p||pRef.current!==p)return;try{saveLocal(p);}catch{setStatus('No se pudo guardar automáticamente: almacenamiento lleno o bloqueado. Descarga el proyecto.');}},450);return()=>clearTimeout(timer);},[p]);
 useEffect(()=>{if(p)syncMediaUsage(p);},[p]);
 // La biblioteca solo cambia al pulsar Guardar; saveLocal conserva la recuperación temporal.
 // Aviso al cerrar: si el proyecto tiene cambios sin guardar, el navegador pregunta antes de cerrar la pestaña o la
 // ventana de la aplicación. Si ya se guardó, se cierra sin preguntar. El texto del diálogo lo pone el navegador
 // (no se puede personalizar desde la página); el estado lo dice aquí para que quien pregunte sepa qué está pasando.
 useEffect(()=>{
  const persistir=()=>{if(discardRecoveryRef.current||!ready.current||!pRef.current||cleanedProject.current===pRef.current)return;try{saveLocal(pRef.current);}catch{/* Keep the last valid recovery copy. */}};
  const alCerrar=(evento:BeforeUnloadEvent)=>{
   persistir();
   if(!hayCambiosSinGuardar())return;
   evento.preventDefault();
   evento.returnValue='';
  };
  window.addEventListener('beforeunload',alCerrar);
  window.addEventListener('pagehide',persistir);
  return()=>{window.removeEventListener('beforeunload',alCerrar);window.removeEventListener('pagehide',persistir);};
 },[]);
 // El cierre nativo de Tauri no pasa por beforeunload.
 useEffect(()=>{
  const native=trackingNative();if(!native)return;
  let disposed=false,unlisten:(()=>void)|undefined;
  void native.event.listen('sinaloa-close-requested',()=>{
   if(closingRef.current)return;
   if(recordingOpenRef.current){window.alert('Termina o descarta la grabación de voz antes de cerrar Sinaloa Pro.');return;}
   if(screenOpenRef.current){window.alert('Termina o descarta la grabación de pantalla antes de cerrar Sinaloa Pro.');return;}
   if(pRef.current&&cleanedProject.current!==pRef.current){try{saveLocal(pRef.current);}catch{}}
   if(hayCambiosSinGuardar())setClosePrompt(true);
   else void finishClose(false);
  }).then(off=>{if(disposed)off();else unlisten=off;}).catch(report);
  return()=>{disposed=true;unlisten?.();};
 },[]);
 async function finishClose(saveFirst:boolean){
  if(closingRef.current)return;
  closingRef.current=true;setClosing(true);
  const wasPending=hayCambiosSinGuardar();
  try{
   if(saveFirst){await save();if(hayCambiosSinGuardar())return;}
   else {
    // No permitir que el temporizador o pagehide vuelvan a crear lo descartado.
    discardRecoveryRef.current=true;
    olvidarProyecto();
   }
   // Recovery exists only until a deliberate close. A crash never reaches this block.
   discardRecoveryRef.current=true;
   olvidarProyecto();
   pause();previewQueue.current?.cancel();abort.current?.abort();voiceAbort.current?.abort();aiAbort.current?.abort();
   audio.current.dispose();disposeLibrary();history.current=new History();
   for(const input of [fileInput.current,projectInput.current,relinkInput.current])if(input)input.value='';
   await workspace.current?.beforeClose();
   await trackingNative()?.core.invoke('close_editor');
   try{await clearTemporaryMedia();}catch(error){console.warn('No se pudo limpiar la recuperación temporal; se conserva por seguridad.',error);}
  }catch(error){
   workspace.current?.cancelClose();
   if(discardRecoveryRef.current){discardRecoveryRef.current=false;marcarPendiente(wasPending);if(pRef.current)try{saveLocal(pRef.current);}catch{}}
   if(pRef.current)await restoreMedia(pRef.current);
   report(error);
  }finally{closingRef.current=false;setClosing(false);}
 }
 // La bienvenida y la ventana de proyectos salen al arrancar. Con `?bienvenida=no` no se muestra ninguna de las dos
 // (pruebas automatizadas o quien no las quiera).

 // Soltar archivos se atiende en toda la ventana. Los destinos con manejador propio (línea de tiempo, medios) ya
 // cancelan el evento; si el archivo cae en otro sitio —un diálogo, un menú o la bienvenida, que se dibujan fuera
 // del editor—, se importa aquí en vez de no hacer nada. Además se cancela el arrastre para que el navegador no
 // intente abrir el archivo y sacarte de la aplicación.

 // La rueda hace zoom en la línea de tiempo (el navegador no permite preventDefault en un listener pasivo,
 // así que se registra a mano). Mayús + rueda desplaza en horizontal y Alt + rueda en vertical.
  // La aguja conserva su posición antes de que el navegador pinte la nueva escala.
 useLayoutEffect(()=>{const pending=pendingScroll.current,element=timeline.current;if(!pending||!element)return;pendingScroll.current=null;element.scrollLeft=Math.max(0,pending.time*zoom-pending.pointerX);},[zoom]);
 // El monitor de la vista previa se pinta con la composición real, en un lienzo del tamaño del fotograma y con
 // la calidad elegida. Solo conserva un trabajo en curso y la última petición pendiente.
 // Al buscar se descarta el fotograma antiguo; reproduciendo se publica para no dejar el monitor congelado.
 if(!previewQueue.current)previewQueue.current=new LatestPreview(report);
 useEffect(()=>()=>previewQueue.current?.cancel(),[]);
 const paintPreview=useCallback((at:number)=>{
  const current=pRef.current,canvasNode=canvas.current;
  if(!current||!canvasNode)return;
  previewQueue.current!.request(async isCurrent=>{
   if(!canvas.current)return;
   const obsolete=()=>!isCurrent()&&!playingRef.current;
   const divisor=quality==='full'?1:quality==='half'?2:4;
   // El lienzo de trabajo se reutiliza entre fotogramas: crearlo y destruirlo en cada composición era la mayor
   // fuente de basura del editor (medio megapíxel por fotograma y por cada capa con efectos).
   const back=previewBack.current??(previewBack.current=document.createElement("canvas"));
   const backWidth=Math.max(16,Math.round(current.width/divisor)),backHeight=Math.max(16,Math.round(current.height/divisor));
   if(back.width!==backWidth)back.width=backWidth;
   if(back.height!==backHeight)back.height=backHeight;
   await compose(back,current,library.current,at,{cancelled:obsolete});
   if(!obsolete()&&canvas.current){
    if(canvas.current.width!==back.width)canvas.current.width=back.width;
    if(canvas.current.height!==back.height)canvas.current.height=back.height;
    canvas.current.getContext('2d')!.drawImage(back,0,0);
   }
  });
 },[quality]);
 useEffect(()=>{if(!p||!canvas.current||playingRef.current)return;void paintPreview(cursor);},[p,cursor,quality,busy,playing,paintPreview]);
 // El bucle lee el proyecto por referencia (`pRef`) en cada fotograma: una edición mientras se reproduce
 // (cortar, mover, recortar) ya no reinicia el bucle ni deja el monitor a medias.
 useEffect(()=>{if(!playing)return;let id=0;const frame=()=>{const current=pRef.current;if(!playingRef.current||!current)return;const span=playbackSpan(current,loop);const end=span?span.end:endTime(current);const now=ticks(audio.current.clock());if(now>=end){if(span){void audio.current.start(seconds(span.start)).then(()=>{if(playingRef.current)id=requestAnimationFrame(frame);});}else pause();return;}audio.current.schedule(current,library.current,seconds(end));playbackPosition.current=now;
   // Con un diálogo abierto (Panoramización, Títulos, Trimmer…) sí se sincroniza el estado de React cuatro veces
   // por segundo, porque esas ventanas leen el cursor; sin diálogo no hace falta ninguno: la aguja, el timecode y
   // el monitor ya van por referencia y el editor no se vuelve a renderizar hasta que se pare.
   if(playbackHeadRef.current)playbackHeadRef.current.style.left=`${seconds(now)*zoomRef.current}px`;
   if(timecodeRef.current)timecodeRef.current.textContent=formatTimecode(now,current.fps,current.timecodeFormat??'non-drop');
   void paintPreview(now);meterStore.current.set(audio.current.reading());
   
   id=requestAnimationFrame(frame);};id=requestAnimationFrame(frame);return()=>cancelAnimationFrame(id);},[playing,loop,paintCursor,paintPreview]);
 // Al dejar la aguja quieta, adelantar solo el fragmento que se escucharía al pulsar Play.
 useEffect(()=>{
  if(playing||busy||rendering||!pRef.current)return;
  const timer=window.setTimeout(()=>{
   const project=pRef.current,at=seconds(cursorRef.current);
   if(project&&!playingRef.current)audio.current.preview.prepare(project,library.current,at,at+.5);
  },120);
  return ()=>window.clearTimeout(timer);
 },[cursor,busy,playing,rendering]);
 async function beginPlayback(at=cursorRef.current){
  if(!pRef.current||rendering)return;
  if(busy){if(restoringMedia)setStatus('Esperando a que terminen de cargar los medios del proyecto…');return;}
  let current=pRef.current;
  if(endTime(current)<=0)return;
  const faltan=()=>current.media.some(m=>m.kind!=='subtitle'&&current.events.some(e=>e.mediaId===m.id)&&!library.current.items.has(m.id));
  // Si algo quedó sin restaurar pero la copia sigue guardada, se recupera aquí en vez de mandar al usuario a revincular.
  if(faltan()){
   const token=playbackRequest.current;
   setStatus('Recuperando los medios guardados…');
   const recovered=await restoreMissingMedia();
   if(token!==playbackRequest.current)return;
   current=pRef.current??current;
   if(!recovered||faltan()){setStatus('Revincula los medios faltantes antes de reproducir.');return;}
  }
  pause();
  const request=playbackRequest.current,lib=library.current;
  const span=playbackSpan(current,loop);
  const end=span?span.end:endTime(current);
  if(at>=end)at=span?span.start:0;
  startPosition.current=at;playbackPosition.current=at;
  const player=audio.current;
  try{
   player.preview.onError=setStatus;
   player.preview.prepare(current,lib,seconds(at),Math.min(seconds(end),seconds(at)+.25*player.rate));
   await player.start(seconds(at));
   if(request!==playbackRequest.current||lib!==library.current)return;
   playingRef.current=true;setPlaying(true);
   player.schedule(current,lib,seconds(end));
  }catch(e){pause();report(e);}
 }
 function transport(){if(playingRef.current){pause();seek(startPosition.current);}else void beginPlayback();}
 // «Reproducir desde el inicio» del manual: empieza en el principio del proyecto y, al detener, el cursor vuelve a
 // donde estaba. Se guarda esa posición antes de mover la aguja porque `beginPlayback` fija la suya.
 function playFromStart(){if(!pRef.current)return;const desde=cursorRef.current;seek(0);void beginPlayback(0).then(()=>{startPosition.current=desde;});}
 function stopPlayback(){pause();seek(startPosition.current);}

 // «Instalar Sinaloa Pro»: si el navegador ya ofreció la instalación se abre su diálogo; si no, se explica dónde está.
 async function instalar(){
  if(instalada){setStatus('Sinaloa Pro ya está instalado: ábrelo desde el escritorio para tener su propia ventana, sin las barras del navegador.');return;}
  if(!instalacion){setStatus('Este navegador todavía no ofrece la instalación. Usa su menú → «Aplicaciones» → «Instalar Sinaloa Pro», o el icono de instalar de la barra de direcciones.');return;}
  try{
   await instalacion.prompt();
   const eleccion=await instalacion.userChoice;
   setInstalacion(null);
   setStatus(eleccion.outcome==='accepted'?'Instalando Sinaloa Pro… se abrirá en su propia ventana.':'La instalación se canceló: puedes intentarlo de nuevo cuando quieras.');
  }catch(e){report(e);}
 }
 function stepFrame(delta:number){const actual=pRef.current;if(!actual)return;seek(quantize(cursorRef.current+delta*frameTicks(actual.fps),actual.fps));}
 // Herramienta activa: la de envolventes enciende la envolvente de volumen para que los clics vayan a los puntos (el
 // manual: «editar varios envolventes sin mover los eventos»).
 function chooseTool(next:TimelineTool){setTool(next);setToolMenuOpen(false);setStatus(next==='envelope'&&envelopeMode==='off'?`Herramienta: ${TOOL_NOTE[next]} Para editar puntos, muestra antes la envolvente (Volumen o Panorámica) en el pie.`:`Herramienta: ${TOOL_NOTE[next]}`);}
 // Interruptores de la barra. Las grabaciones (voz y pantalla) se guardan en la biblioteca del proyecto, en la aguja.
 function openRecorder(){if(recordingOpenRef.current){setRecorderRestore(n=>n+1);return;}if(rendering||busy)return;pause();recordingAt.current=cursorRef.current;recordingOpenRef.current=true;setRecordingOpen(true);}
 function closeRecorder(){recordingOpenRef.current=false;setRecordingOpen(false);}
 async function addScreenCapture(file:File){
  const media=await library.current.import(file);
  try{await storeFile(media.id,file);}catch{throw new Error('No se pudo conservar la captura. Comprueba el espacio disponible.');}
  edit(d=>d.media.push(media));setMediaSelected(media.id);setTab('media');setStatus('Captura guardada en Medios de proyecto. Arrástrala a la línea del tiempo para usarla.');
 }
 async function captureRegion(){
  if(busy||rendering||capturePending.current)return;pause();capturePending.current=true;setBusy(true);
  try{
   const native=trackingNative();
   if(native&&/Windows/i.test(navigator.userAgent)){
    setStatus('Marca una región de la pantalla. Esc para cancelar.');
    const bytes=await native.core.invoke<number[]|null>('capture_region');
    if(bytes)await addScreenCapture(new File([new Uint8Array(bytes)],captureName(),{type:'image/png'}));
    else setStatus('Captura cancelada.');
   }else setDesktopCaptureFrame(await captureDesktopFrame());
  }catch(error){if((error as {name?:string})?.name==='NotAllowedError')setStatus('Captura cancelada o permiso no concedido.');else report(error);}
  finally{capturePending.current=false;setBusy(false);}
 }
 function openScreenRecorder(){if(screenOpenRef.current){setScreenRestore(n=>n+1);return;}if(rendering||busy)return;pause();screenRecordingAt.current=cursorRef.current;screenOpenRef.current=true;setScreenOpen(true);}
 function closeScreenRecorder(){screenOpenRef.current=false;setScreenOpen(false);}
 async function insertRecording(file:File){
  const media=await library.current.import(file,uid(),true);media.preserveAudioRate=true;
  // A microphone take has no external original: persist it even when imported-media caching is disabled.
  try{await storeFile(media.id,file);}catch{throw new Error('No hay espacio para conservar la grabación. Usa Guardar WAV antes de cerrar y libera espacio.');}
  edit(d=>{d.media.push(media);const track=newTrack('audio');track.name='Voz grabada';d.tracks.push(track);const event={...newEvent(track.id,'audio',quantize(recordingAt.current,d.fps),Math.max(frameTicks(d.fps),media.duration)),name:media.name,mediaId:media.id};d.events.push(event);setSelected([event.id]);});
  setMediaSelected(media.id);setTab('media');setStatus('Voz añadida en una nueva pista de audio. Los filtros también se escucharán en la exportación.');
 }
 // Una toma de pantalla tiene vídeo y audio ya mezclados: se importa como un medio más y se coloca con el flujo normal
 // (nueva pista de vídeo y su audio agrupado si la toma lo trae).
 async function insertScreenRecording(file:File){
  const media=await library.current.import(file,uid());
  try{await storeFile(media.id,file);}catch{throw new Error('No hay espacio para conservar la grabación. Usa «Guardar vídeo» antes de cerrar y libera espacio.');}
  edit(d=>{d.media.push(media);});
  insertMedia(media,null,screenRecordingAt.current,{nuevaPista:true});
  setMediaSelected(media.id);setTab('media');setStatus(`Grabación de pantalla añadida en una pista de vídeo${media.hasAudio?' con su audio':''}.`);
 }
 function toggleCrossfades(){setCrossfades(!crossfades);setStatus(!crossfades?'Fundidos automáticos activados: al solapar dos eventos se crea el fundido cruzado.':'Fundidos automáticos desactivados.');}
 function toggleIgnoreGrouping(){setIgnoreGrouping(!ignoreGrouping);setStatus(!ignoreGrouping?'Se ignora la agrupación: los gestos afectan solo al evento tocado.':'La agrupación vuelve a arrastrar los eventos vinculados.');}
 function toggleLockEnvelopes(){setLockEnvelopes(!lockEnvelopes);setStatus(!lockEnvelopes?'Envolventes bloqueadas a los eventos: los puntos se mueven con el evento.':'Las envolventes de pista se quedan donde están al mover eventos.');}
 function toggleQuantizeFrames(){setQuantizeFrames(!quantizeFrames);setStatus(!quantizeFrames?'Cuantización a fotogramas activada.':'Cuantización a fotogramas desactivada: las posiciones se redondean a ticks.');}
 // «Insertar región» (bandera verde): copia el bucle si lo hay; si no, abre una región de cinco segundos en el cursor
 // con los mismos bordes arrastrables que la del tramo de renderizado.
 function addRegion(){const actual=pRef.current;if(!actual)return;if(actual.loopRegion){edit(d=>{d.region={start:d.loopRegion!.start,end:d.loopRegion!.end};});setStatus('Región creada a partir de la región de bucle.');return;}const inicio=quantize(cursorRef.current,actual.fps);const fin=inicio+ticks(5);edit(d=>{d.region={start:inicio,end:fin};});setStatus(`Región de 5 s creada en ${tc(inicio)} · arrastra sus bordes para ajustarla.`);}
 // Agrupación: con «ignorar la agrupación» encendido, cada gesto afecta solo a los eventos seleccionados.
 function vincs(proyecto:Project,ids:string[]){return ignoreGrouping?ids:linkedIds(proyecto,ids);}
 // «Bloquear envolventes a los eventos»: al mover un evento, los puntos de la envolvente de su pista que caían dentro
 // del evento se desplazan con él; los que estaban fuera se quedan donde estaban.
 function desplazarEnvolventes(initial:Project,next:Project,ids:string[]){
  for(const id of ids){
   const antes=initial.events.find(x=>x.id===id),despues=next.events.find(x=>x.id===id);
   if(!antes||!despues)continue;
   const delta=despues.start-antes.start;
   if(!delta)continue;
   const pista=next.tracks.find(x=>x.id===despues.trackId)??next.tracks.find(x=>x.id===antes.trackId);
   if(!pista)continue;
   const desde=antes.start,hasta=antes.start+antes.duration;
   const mover=(puntos:AudioPoint[]|undefined)=>puntos?.map(p=>p.time>=desde&&p.time<=hasta?{...p,time:p.time+delta}:p);
   if(pista.volumeCurve)pista.volumeCurve=mover(pista.volumeCurve);
   if(pista.panCurve)pista.panCurve=mover(pista.panCurve);
  }
 }
 // Rectángulo de selección: se mide sobre los carriles ya pintados, así que el rectángulo de cada evento y el del
 // gesto están en las mismas coordenadas.
 function marquesina(ev:ReactPointerEvent){const pointerView=timeline.current?.ownerDocument.defaultView??window;
  const actual=pRef.current;
  if(!actual||tool!=='selection'||ev.button!==0)return;
  const contenido=ev.currentTarget as HTMLElement,rect=contenido.getBoundingClientRect();
  const items=actual.events.map(evento=>{
   const carril=contenido.querySelector('.track-lane[data-track="'+evento.trackId+'"]') as HTMLElement|null;
   if(!carril)return null;
   const caja=carril.getBoundingClientRect();
   return {id:evento.id,left:seconds(evento.start)*zoomRef.current,top:caja.top-rect.top,width:seconds(evento.duration)*zoomRef.current,height:caja.height};
  }).filter(Boolean) as {id:string;left:number;top:number;width:number;height:number}[];
  const desde={x:ev.clientX-rect.left,y:ev.clientY-rect.top};
  let movido=false;
  const move=(event:PointerEvent)=>{movido=true;const caja=normalizeBox(desde,{x:event.clientX-rect.left,y:event.clientY-rect.top});setMarquee({left:caja.left,top:caja.top,width:caja.right-caja.left,height:caja.bottom-caja.top});const ids=idsInBox(items,caja);setSelected(ids);setStatus(ids.length+' evento(s) dentro del rectángulo de selección.');};
  const up=()=>{pointerView.removeEventListener('pointermove',move);pointerView.removeEventListener('pointerup',up);pointerView.removeEventListener('pointercancel',up);setMarquee(null);if(!movido)setSelected([]);};
  pointerView.addEventListener('pointermove',move);pointerView.addEventListener('pointerup',up,{once:true});pointerView.addEventListener('pointercancel',up,{once:true});
 }
 // Herramienta de zoom: un clic acerca (Alt+clic aleja) y arrastrar encuadra el tramo que se atraviesa.
 function zoomPointer(ev:ReactPointerEvent){const pointerView=timeline.current?.ownerDocument.defaultView??window;
  const actual=pRef.current;
  if(!actual||tool!=='zoom'||ev.button!==0)return;
  const contenido=ev.currentTarget as HTMLElement,rect=contenido.getBoundingClientRect(),ancho=contenido.clientWidth;
  const x=Math.max(0,Math.min(ancho,ev.clientX-rect.left));
  let movido=false;
  const move=(event:PointerEvent)=>{if(Math.abs(event.clientX-rect.left-x)>6)movido=true;};
  const up=(event:PointerEvent)=>{
   pointerView.removeEventListener('pointermove',move);pointerView.removeEventListener('pointerup',up);pointerView.removeEventListener('pointercancel',up);
   const x2=Math.max(0,Math.min(ancho,event.clientX-rect.left));
   if(movido&&Math.abs(x2-x)>6){
    const a=quantize(ticks(Math.min(x,x2)/zoomRef.current),actual.fps),b=quantize(ticks(Math.max(x,x2)/zoomRef.current),actual.fps);
    seek(a);zoomTo(zoomForRange(seconds(a),seconds(b),ancho));
    setStatus('Zoom al tramo '+tc(a)+' → '+tc(b)+'.');
    return;
   }
   const at=quantize(ticks(x/zoomRef.current),actual.fps);
   seek(at);zoomTo(zoomRef.current*(ev.altKey?0.5:2));
   setStatus(ev.altKey?'Zoom alejado en el punto del clic.':'Zoom acercado en el punto del clic.');
  };
  pointerView.addEventListener('pointermove',move);pointerView.addEventListener('pointerup',up,{once:true});pointerView.addEventListener('pointercancel',up,{once:true});
 }
 // El interruptor de cuantización vive en el estado de la barra, pero lo consultan los gestos: se copia al módulo.
 useEffect(()=>{cuantizarFotogramas=quantizeFrames;},[quantizeFrames]);
 function deleteProjectMedia(id:string){
  const current=pRef.current;if(!current||busy||rendering)return;
  const media=current.media.find(m=>m.id===id);if(!media)return;
  const uses=current.events.filter(e=>e.mediaId===id);
  if(uses.length&&!window.confirm(`«${media.name}» se utiliza en ${uses.length} evento(s) de la línea de tiempo. ¿Eliminar el medio del proyecto y esos eventos? El archivo original no se borrará.`))return;
  pause();
  const remaining=current.media.filter(m=>m.id!==id);
  const next=remaining[Math.min(current.media.findIndex(m=>m.id===id),remaining.length-1)]?.id??null;
  // Keep decoded media and cached files available so Undo restores playable events.
  edit(d=>{d.media=d.media.filter(m=>m.id!==id);d.events=d.events.filter(e=>e.mediaId!==id);});
  setSelected(ids=>ids.filter(eventId=>!uses.some(e=>e.id===eventId)));
  setMediaSelected(next);
  requestAnimationFrame(()=>{
   const grid=document.querySelector<HTMLElement>('.media-grid');
   const item=Array.from(grid?.querySelectorAll<HTMLElement>('[data-media-id]')??[]).find(el=>el.dataset.mediaId===next);
   (item??grid)?.focus();
  });
  setStatus(`«${media.name}» eliminado del proyecto${uses.length?` junto con ${uses.length} evento(s)`:''}. El archivo original se conserva. Puedes deshacerlo.`);
 }
 function insertMedia(m:Media,target?:string|null,at=cursorRef.current,options?:{nuevaPista?:boolean}):string|null{if(m.textTemplate){let id:string|null=null;edit(d=>{let track=d.tracks.find(t=>t.id===target&&t.kind==='video')??d.tracks.find(t=>t.kind==='video');if(!track||options?.nuevaPista){track=newTrack('video');(track.kind==='audio'?d.tracks.push(track):d.tracks.unshift(track));}const event={...clone(m.textTemplate!),id:uid(),mediaId:m.id,trackId:track.id,start:quantize(at,d.fps),group:undefined,locked:false};d.events.push(event);id=event.id;setSelected([event.id]);});return id;}if(m.kind==='subtitle'){insertSubtitles(m);return null;}const kind:'video'|'audio'|'image'=m.kind;let usada:string|null=null;edit(d=>{const plan=planMediaDrop({mediaKind:m.kind,tracks:d.tracks,preferred:target??null,fueraDePista:options?.nuevaPista===true});const wanted=plan.kind==='track'?plan.trackId:null;let track=wanted?d.tracks.find(t=>t.id===wanted):undefined;if(!track){track=newTrack(kind==='audio'?'audio':'video');(track.kind==='audio'?d.tracks.push(track):d.tracks.unshift(track));}usada=track.id;const start=quantize(at,d.fps);const duration=kind==='image'?ticks(5):Math.max(frameTicks(d.fps),Math.floor(m.duration/frameTicks(d.fps))*frameTicks(d.fps));const e={...newEvent(track.id,kind,start,duration),name:m.name,mediaId:m.id};if(ripple!=='off')for(const old of d.events)if(old.start>=start&&(ripple==='all'||old.trackId===track.id))old.start+=duration;d.events.push(e);if(kind==='video'&&m.hasAudio){let a=d.tracks.find(t=>t.kind==='audio');if(!a){a=newTrack('audio');d.tracks.push(a);}const group=uid();e.group=group;d.events.push({...clone(e),id:uid(),trackId:a.id,kind:'audio',group});}if(crossfades)autoCrossfade(d,d.events.filter(item=>item.id===e.id||(e.group&&item.group===e.group)).map(item=>item.id));setSelected([e.id]);});if(kind==='video'||kind==='audio')ensureMediaAudio(m);return usada;}
 async function applyVoicePreset(targetIds=selected,presetId:AudioPresetId=VOICE_PRESET_ID){
  if(presetId==='sound-removal-v1'){
   if(busy||rendering)return;
   const targets=pRef.current?.events.filter(e=>targetIds.includes(e.id)&&e.kind==='audio'&&!lockedIds(pRef.current!).has(e.id))??[];
   if(targets.length!==1){setStatus('Selecciona un solo recurso de audio para analizar el sonido.');return;}
   const event=targets[0],runtime=event.mediaId?library.current.items.get(event.mediaId):undefined;
   if(!runtime){setStatus('Revincula este audio antes de analizarlo.');return;}
   pause();setSoundTarget({id:event.id,mediaId:event.mediaId!,file:runtime.file,name:event.name,from:seconds(event.offset),to:seconds(event.offset+event.duration*event.speed)});return;
  }
  await changeVoicePresets(targetIds,chain=>[...chain,presetId]);
 }
 async function changeVoicePresets(targetIds:string[],change:(chain:AudioPresetStep[])=>AudioPresetStep[]){
  if(voiceAbort.current||busy||rendering)return;
  const current=pRef.current;if(!current)return;
  const events=current.events.filter(e=>targetIds.includes(e.id)&&e.kind==='audio'&&!lockedIds(current).has(e.id));
  if(!events.length){setStatus('Selecciona un recurso de audio desbloqueado.');return;}
  pause();const controller=new AbortController();voiceAbort.current=controller;setVoiceProgress(0);setBusy(true);
  const plans=events.map(event=>({event,source:event.audioPreset?.sourceMediaId??event.mediaId!,chain:change(audioPresetChain(event))}));
  const results=new Map<string,Media>();
  const key=(plan:typeof plans[number])=>JSON.stringify([plan.source,plan.chain]);
  const jobs=[...new Map(plans.map(plan=>[key(plan),plan])).values()];
  try{
   for(let i=0;i<jobs.length;i++){
    const plan=jobs[i];
    if(!current.media.some(m=>m.id===plan.source))throw new Error('El audio original ya no está en el proyecto. Restáuralo antes de cambiar los presets.');
    if(!plan.chain.length)continue;
    const runtime=library.current.items.get(plan.source);if(!runtime)throw new Error('Revincula el audio original antes de cambiar los presets.');
    let file=runtime.file;
    for(let j=0;j<plan.chain.length;j++){
     const step=plan.chain[j],presetId=audioPresetId(step);setStatus(`Procesando ${j+1}/${plan.chain.length}: ${AUDIO_PRESETS.find(item=>item.id===presetId)!.name}`);
     const progress=(v:number)=>setVoiceProgress((i+(j+v)/plan.chain.length)/jobs.length);
     file=typeof step==='string'?await renderVoicePreset(file,controller.signal,progress,step):await renderSoundRemoval(file,step.settings,controller.signal,progress);
    }
    if(controller.signal.aborted)throw new DOMException('Cancelado','AbortError');
    if(library.current.items.get(plan.source)!==runtime)throw new Error('El proyecto cambió durante el proceso. Vuelve a intentarlo.');
    const media=await library.current.import(file,undefined,true,{requireAudio:true});media.preserveAudioRate=true;
    await storeFile(media.id,file);results.set(key(plan),media);
   }
   if(controller.signal.aborted)throw new DOMException('Cancelado','AbortError');
   edit(d=>{for(const plan of plans){const e=d.events.find(e=>e.id===plan.event.id);
    if(!e||lockedIds(d).has(e.id)||e.mediaId!==plan.event.mediaId||JSON.stringify(e.audioPreset)!==JSON.stringify(plan.event.audioPreset))continue;
    if(!plan.chain.length){e.mediaId=plan.source;delete e.audioPreset;continue;}
    const media=results.get(key(plan));if(!media)continue;
    if(!d.media.some(m=>m.id===media.id))d.media.push(media);
    e.mediaId=media.id;e.audioPreset={id:audioPresetId(plan.chain[plan.chain.length-1]),sourceMediaId:plan.source,chain:plan.chain};
   }});
   setStatus('Presets actualizados. Se conserva el original y puedes deshacer los cambios.');return true;
  }catch(error){if(error instanceof DOMException&&error.name==='AbortError')setStatus('Procesado cancelado; el audio no cambió.');else report(error);return false;}
  finally{voiceAbort.current=null;setVoiceProgress(null);setBusy(false);}
 }
 function removeVoicePreset(){void changeVoicePresets(selected,()=>[]);}
 async function importFiles(files:FileList|File[],options?:{insertAt?:number;lane?:string|null;fueraDePista?:boolean}){if(rendering||busy){if(busy)setStatus('Hay una importación en curso: espera a que termine y vuelve a soltar los archivos.');return [];}setBusy(true);pause();const usage=pRef.current;if(usage)syncMediaUsage(usage);try{const added:Media[]=[];const errors:string[]=[];let cacheBlocked=false;for(const file of Array.from(files)){setStatus(`Analizando ${file.name}→`);try{const m=await library.current.import(file,undefined,false,{onStatus:setStatus});added.push(m);if(m.hasAudio&&!library.current.items.get(m.id)?.pcm)errors.push(`${file.name}: importado sin audio por falta de memoria; sonará en silencio hasta que elimines medios que no uses.`);if(cacheMedia){const room=await storageHeadroom(library.current.items.get(m.id)?.file.size??file.size);if(room.enough)try{await storeFile(m.id,library.current.items.get(m.id)?.file??file);}catch{errors.push(`${file.name}: importado, pero el cache local está lleno. Tendrás que revincularlo.`);}else{cacheBlocked=true;errors.push(`${file.name}: importado, pero no hay espacio local suficiente para copiarlo (${Math.round(room.free/1048576)} MB libres). Se usará solo mientras esta pestaña siga abierta.`);}}}catch(e){errors.push(e instanceof Error?e.message:String(e));}}if(cacheBlocked)void storageHeadroom().then(h=>setStorageInfo(h.supported?`${Math.round(h.usage/1048576)} MB usados · ${Math.round(h.free/1048576)} MB libres de una cuota de ${Math.round(h.quota/1048576)} MB — espacio insuficiente para cachear los medios nuevos.`:`Este navegador no informa del espacio de almacenamiento disponible.`));if(added.length){edit(d=>d.media.push(...added));setMediaSelected(added[0].id);setTab('media');}
 // Si el arrastre venía de la línea de tiempo, los medios entran ya colocados en el punto donde se soltaron,
 // uno detrás de otro, en la pista que les toque (o en una nueva si el proyecto no tiene ninguna de su clase).
 if(options?.insertAt!==undefined&&added.length){
  const current=pRef.current;
  if(current){
   const frame=frameTicks(current.fps);
   let cursor=quantize(options.insertAt,current.fps);
   // Pista creada en este mismo soltado para cada familia: varios archivos del mismo tipo comparten una sola
   // pista nueva en vez de crear una por archivo.
   const creadas=new Map<string,string>();
   for(const m of added){
    const familia=m.kind==='audio'?'audio':'video';
    const reutilizar=options.fueraDePista?creadas.get(familia)??null:options.lane??null;
    const plan=planMediaDrop({mediaKind:m.kind,tracks:pRef.current?.tracks??current.tracks,preferred:reutilizar,fueraDePista:options.fueraDePista===true&&!reutilizar});
    const usada=insertMedia(m,plan.kind==='track'?plan.trackId:null,cursor,{nuevaPista:plan.kind==='track'&&plan.createTrack!==null});
    if(options.fueraDePista&&usada)creadas.set(familia,usada);
    const duration=m.kind==='image'?ticks(5):Math.max(frame,Math.floor(m.duration/frame)*frame);
    cursor=quantize(cursor+duration,current.fps);
   }
  }
 }
 setStatus(errors.length?errors.join(' | '):options?.insertAt!==undefined?`${added.length} medio(s) importado(s) y colocado(s) en la línea de tiempo.`:`${added.length} medio(s) importado(s). Arrastra a una pista o haz doble clic para insertar.`);
 return added;}catch(error){report(error);return [];}finally{setBusy(false);}}
 // Los subtítulos de un archivo .srt entran en la línea de tiempo como eventos de texto, en sus tiempos, con
 // contorno negro para que se lean sobre cualquier imagen.
 function insertSubtitles(media:Media){
  const cues=parseSrt(media.text??'');
  if(!cues.length){setStatus('El archivo de subtítulos no tiene frases con tiempos legibles.');return;}
  edit(d=>{setSelected(addSubtitles(d,cues,undefined,subtitlePreset));});
  setStatus(`${cues.length} línea(s) de subtítulos en la pista «Subtítulos», en sus tiempos. Puedes moverlas, recortarlas o cambiarles el estilo como a cualquier texto.`);
 }
 // ---------------------------------------------------------------- arrastrar y soltar sobre la línea de tiempo
 // Qué se está arrastrando: un medio del panel o una transición del catálogo.
 function applyMotion(id:string,duration:number,targetIds=selected){
  if(!pRef.current||rendering)return;
  const blocked=lockedIds(pRef.current),ids=new Set(targetIds);
  const targets=pRef.current.events.filter(e=>ids.has(e.id)&&e.kind!=='audio'&&!blocked.has(e.id));
  if(!targets.length){setStatus('Selecciona un recurso visual desbloqueado para aplicar la animación.');return;}
  edit(d=>{d.events=d.events.map(e=>targets.some(t=>t.id===e.id)?applyMotionPreset(e,id,duration):e);});
  setStatus(`Animación aplicada a ${targets.length} recurso(s). Ajusta sus claves en Panoramización y recorte o deshaz el cambio.`);
 }
 function dragging(e:ReactDragEvent){const types=e.dataTransfer.types;if(types.includes(VOICE_DRAG))return 'voice';if(types.includes(MOTION_DRAG))return 'motion';if(types.includes(EFFECT_DRAG))return 'effect';if(types.includes(GENERATOR_DRAG))return 'generator';if(types.includes(MEDIA_DRAG))return 'media';if(types.includes(TRANSITION_DRAG))return 'transition';if(types.includes('Files'))return 'files';return null;}
 // Instante de la línea de tiempo bajo el puntero, medido desde el contenido (el origen de los tiempos).
 function timeAtPointer(e:ReactDragEvent){const content=(timeline.current?.ownerDocument??document).querySelector('.timeline-content') as HTMLElement|null;const rect=(content??(e.currentTarget as HTMLElement)).getBoundingClientRect();return quantize(ticks(Math.max(0,(e.clientX-rect.left)/zoom)),p?.fps??{num:30,den:1});}
 function clearEffectDrop(){(timeline.current?.ownerDocument??document).querySelectorAll('.effect-drop-target').forEach(el=>el.classList.remove('effect-drop-target'));}
 function effectDropTarget(e:ReactDragEvent){
  const element=(e.target as Element).closest?.('[data-event-id]');
  const current=pRef.current;
  const event=current?.events.find(item=>item.id===element?.getAttribute('data-event-id'));
  if(!event||event.kind==='audio'||rendering||lockedIds(current!).has(event.id))return null;
  return {element:element!,event};
 }
 function dragOverTimeline(e:ReactDragEvent,laneId:string|null){
  const kind=dragging(e);if(!kind)return;e.preventDefault();e.stopPropagation();
  if(kind==='voice'){clearEffectDrop();const element=(e.target as Element).closest('[data-event-id]');const target=pRef.current?.events.find(v=>v.id===element?.getAttribute('data-event-id'));const valid=target?.kind==='audio'&&!busy&&!rendering&&!lockedIds(pRef.current!).has(target.id);e.dataTransfer.dropEffect=valid?'copy':'none';if(valid)element?.classList.add('effect-drop-target');return;}
  if(kind==='effect'||kind==='motion'){
   clearEffectDrop();const target=effectDropTarget(e);
   e.dataTransfer.dropEffect=target?'copy':'none';target?.element.classList.add('effect-drop-target');return;
  }
  const rejected=kind==='generator'&&pRef.current?.tracks.find(t=>t.id===laneId)?.kind==='audio';e.dataTransfer.dropEffect=rejected?'none':'copy';setDropLane(rejected?null:laneId);
 }

 function dropOnTimeline(e:ReactDragEvent,laneId:string|null){
  const que=dragging(e);setDropLane(null);if(!que)return;
  e.preventDefault();e.stopPropagation();
  const current=pRef.current;if(!current)return;
  if(que==='voice'){clearEffectDrop();const presetId=e.dataTransfer.getData(VOICE_DRAG);if(!isAudioPreset(presetId))return;const id=(e.target as Element).closest('[data-event-id]')?.getAttribute('data-event-id');if(id)void applyVoicePreset([id],presetId);return;}
  if(que==='motion'){
   clearEffectDrop();const target=effectDropTarget(e);if(!target)return;
   try{const data=JSON.parse(e.dataTransfer.getData(MOTION_DRAG));if(MOTION_PRESETS.some(p=>p.id===data.id)&&Number.isFinite(data.duration))applyMotion(data.id,data.duration,[target.event.id]);}catch{}
   return;
  }
  if(que==='effect'){
   clearEffectDrop();const target=effectDropTarget(e);
   const kind=e.dataTransfer.getData(EFFECT_DRAG) as VideoEffectKind;
   if(!EFFECT_KINDS.includes(kind))return;
   if(!target){setStatus('Suelta el efecto sobre un clip visual desbloqueado, no sobre audio ni espacios vacíos.');return;}
   if(kind==='tracking'&&((target.event.kind!=='video'&&!target.event.adjustmentLayer)||!trackingNative())){setStatus('Seguimiento requiere un vídeo o una capa de efectos en Sinaloa Pro de escritorio.');return;}
   edit(d=>{const clip=d.events.find(item=>item.id===target.event.id);if(clip)clip.effects=[...(clip.effects??[]),defaultEffect(kind,uid())];});
   setSelected([target.event.id]);if(kind==='tracking'||kind==='chromaKey'||kind==='colorCorrection'){pause();setDialog('effects');}setStatus(`${EFFECT_LABEL[kind]} añadido a «${target.event.name}». Puedes ajustarlo en Propiedades y efectos o deshacerlo.`);return;
  }
  const lane=laneId??(e.target as HTMLElement|null)?.closest?.('[data-track]')?.getAttribute('data-track')??(e.target as HTMLElement|null)?.closest?.('.track-header')?.getAttribute('data-track')??null;
  const at=timeAtPointer(e);
  if(que==='generator'){
   const kind=e.dataTransfer.getData(GENERATOR_DRAG);if(!isGenerator(kind)){setStatus('Generador no reconocido.');return;}
   if(lane&&current.tracks.find(t=>t.id===lane)?.kind==='audio'){setStatus('Suelta el generador en una pista de vídeo o en un espacio vacío.');return;}
   edit(d=>{const event=insertGenerator(d,kind,lane,at);setSelected([event.id]);});
   if(kind!=='adjustment'){pause();setDialog(kind==='text'?'titles':'generator');}
   setStatus('Generador añadido en '+tc(at)+'. Puedes moverlo, recortarlo o deshacer la inserción.');return;
  }
  if(que==='files'){
   const files=Array.from(e.dataTransfer.files);
   if(!files.length)return;
   void importFiles(files,{insertAt:at,lane,fueraDePista:!lane});
   return;
  }
  if(que==='media'){
   const id=e.dataTransfer.getData(MEDIA_DRAG);const m=current.media.find(item=>item.id===id);if(!m)return;
   const plan=planMediaDrop({mediaKind:m.kind,tracks:current.tracks,preferred:lane,fueraDePista:!lane});
   if(plan.kind==='none'){setStatus(plan.reason);return;}
   insertMedia(m,plan.kind==='track'?plan.trackId:null,at,{nuevaPista:plan.kind==='track'&&plan.createTrack!==null});
   if(m.textTemplate){pause();setDialog('titles');}
   setStatus(plan.createTrack?`Se creó una pista de ${plan.createTrack==='audio'?'audio':'vídeo'} para «${m.name}».`:describeMediaDrop(plan,current.tracks));
   return;
  }
  const kind=e.dataTransfer.getData(TRANSITION_DRAG) as TransitionKind;if(!kind)return;
  dropTransitionOn(kind,lane,at);
 }
 function dropTransitionOn(kind:TransitionKind,laneId:string|null,at:number){
  const current=pRef.current;if(!current)return;
  const lane=laneId?current.tracks.find(track=>track.id===laneId):undefined;
  if(lane&&lane.kind==='audio'){setStatus('Las transiciones son de vídeo: suéltala sobre un clip de una pista de vídeo.');return;}
  const events=current.events.filter(event=>event.kind!=='audio'&&(!lane||event.trackId===lane.id));
  const plan=planTransitionDrop({events,time:at,kind,fps:current.fps});
  if(plan.kind==='none'){setStatus(plan.reason);return;}
  const clip=current.events.find(event=>event.id===plan.eventId)?.name??'';
  applyTransition(kind,plan);
  setStatus(describeTransitionDrop(plan,TRANSITION_LABEL[kind],clip,seconds));
 }
// Inserta un medio en la línea de tiempo y devuelve la pista que se ha usado (la nueva, si hubo que crearla).
 function addAdjustmentLayer(){edit(d=>{const track=newTrack('video');track.name='Capa de efectos';d.tracks.unshift(track);const e=newEvent(track.id,'color',quantize(cursorRef.current,d.fps));e.name='Capa de efectos';e.adjustmentLayer=true;d.events.push(e);setSelected([e.id]);});}
 function generator(kind:'text'|'color'){edit(d=>{let track=d.tracks.find(t=>t.kind==='video');if(!track){track=newTrack('video');d.tracks.unshift(track);}const e=newEvent(track.id,kind,quantize(cursorRef.current,d.fps));if(kind==='color'){e.name='Color sólido';e.color='#28688d';}d.events.push(e);setSelected([e.id]);});pause();setDialog(kind==='text'?'titles':'generator');}
 // Generadores de medios de VEGAS 15: el evento de color puede ser liso, degradado, tablero, barras o ruido.
 const GENERATOR_ITEMS:[string,string][]=[['solid','Color sólido'],['gradient','Degradado de color'],['checkerboard','Tablero cuadriculado'],['bars','Patrón de pruebas'],['noise','Textura de ruido']];
 // «Insertar texto en esta pista», como el texto de VEGAS: el evento se crea en la aguja, en la pista pulsada (de
 // vídeo, imágenes, textos o subtítulos, que son pistas de vídeo), se selecciona y se abre el editor de textos para
 // escribir el texto que se acaba de crear.
 function insertTextOnTrack(trackId:string){
  const current=pRef.current;if(!current)return;
  const track=current.tracks.find(item=>item.id===trackId);
  if(!track){setStatus('La pista ya no existe.');return;}
  if(track.kind!=='video'){setStatus(`«${track.name}» es una pista de audio: los textos van en una pista de vídeo, imágenes, textos o subtítulos.`);return;}
  const start=quantize(cursorRef.current,current.fps);
  let creado:string|null=null;
  edit(d=>{
   const destino=d.tracks.find(item=>item.id===trackId);
   if(!destino)return;
   const evento=newEvent(trackId,'text',start);
   evento.name='Texto';
   d.events.push(evento);
   creado=evento.id;
   setSelected([evento.id]);
   setTrackId(trackId);
  });
  if(!creado)return;
  setDialog('titles');
  setStatus(`Texto creado en «${track.name}» en ${tc(start)}. Escribe el texto y ciérralo cuando lo tengas.`);
 }
 function addGenerator(kind:GeneratorKind){const label=GENERATOR_ITEMS.find(([value])=>value===kind)?.[1]??'Generador';edit(d=>{let track=d.tracks.find(t=>t.kind==='video');if(!track){track=newTrack('video');d.tracks.unshift(track);}const e=newEvent(track.id,'color',quantize(cursorRef.current,d.fps));e.name=label;e.color=kind==='bars'?'#101010':'#28688d';e.generator=mediaGenerator(kind,e.color);d.events.push(e);setSelected([e.id]);});pause();setDialog('generator');}
 // Los efectos se añaden al evento seleccionado desde la pestaña «Efectos de video», como en VEGAS.
 function applyEffectToSelected(kind:VideoEffectKind){if(kind==='tracking'&&(!trackingNative()||!pRef.current?.events.some(e=>e.id===selected[0]&&(e.kind==='video'||e.adjustmentLayer)))){setStatus('Seguimiento requiere un vídeo o una capa de efectos en Sinaloa Pro de escritorio.');return;}const id=selected[0];const current=pRef.current;const target=current?.events.find(e=>e.id===id);if(!target||target.kind==='audio'||rendering||lockedIds(current!).has(id)){setStatus('Selecciona un clip visual desbloqueado o arrastra el efecto sobre él.');return;}edit(d=>{const e=d.events.find(e=>e.id===id);if(!e)return;e.effects=[...(e.effects??[]),defaultEffect(kind,uid())];});if(kind==='chromaKey'||kind==='colorCorrection')pause();setDialog('effects');}
 // La transición de un evento es su entrada y dura lo que su fundido de entrada; si no tiene, se le pone uno.
 // Aplica una transición a un clip. Sin `target` es la acción del catálogo (entrada del clip seleccionado);
 // con `target` viene de soltarla en el borde de un clip: `in` es su entrada y `out` su salida.
 function chooseTransitionJunction(){
  if(!p)return;
  const pairs=p.tracks.flatMap(t=>transitionJunctions(p.events.filter(e=>e.trackId===t.id),p.fps));
  const pair=pairs.find(pair=>pair.next.id===selected[0])??pairs.find(pair=>pair.previous.id===selected[0]);
  if(!pair){setStatus('Selecciona un vídeo contiguo a otro o pulsa el + entre los dos vídeos.');return;}
  setJunctionTarget(pair.next.id);setSelected([pair.next.id]);
 }
 function applyTransition(kind:TransitionKind,target?:{eventId:string;edge:'in'|'out';fade:number;junction:boolean}){
  const id=target?.eventId??(junctionTarget&&selected.includes(junctionTarget)?junctionTarget:selected[0]);if(!id)return;
  const explicitJunction=!target && junctionTarget!==null && selected.includes(junctionTarget);
  if(explicitJunction && !p?.tracks.some(t=>transitionJunctions(p.events.filter(e=>e.trackId===t.id),p.fps).some(pair=>pair.next.id===id))){setJunctionTarget(null);setStatus('El corte cambió. Selecciona de nuevo el +.');return;}

  let aplicada=false;
  edit(d=>{const e=d.events.find(item=>item.id===id);if(!e||e.kind==='audio'||e.locked)return;aplicada=true;
   if(target?.edge==='out'){e.transitionOut=kind;if(!(e.fadeOut>0))e.fadeOut=target.fade;}
   else{e.transition=kind;if(explicitJunction)e.fadeIn=Math.min(ticks(junctionSeconds),e.duration/2);else if(!(e.fadeIn>0))e.fadeIn=target?target.fade:Math.min(ticks(1),e.duration/2);}});
  if(!aplicada&&!target)setStatus('Selecciona un clip de vídeo para aplicarle la transición, o arrástrala sobre el clip.');
 }
 // Mezclador: buses, maestro y envolventes. Al dibujar una envolvente no se apila historial en cada
 // movimiento: se guarda una instantánea al empezar y se apila al soltar.
 function updateEnvelope(trackId:string,change:Partial<Track>){const current=pRef.current;if(!current)return;replace({...current,tracks:current.tracks.map(t=>t.id===trackId?{...t,...change}:t)});}
 function beginEnvelope(){envelopeStart.current=pRef.current;}
 function commitEnvelope(){if(envelopeStart.current){history.current.push(envelopeStart.current);envelopeStart.current=null;}}
 function changeBus(busId:string,change:Partial<AudioBus>){edit(d=>{const bus=(d.buses??[]).find(b=>b.id===busId);if(bus)Object.assign(bus,change);});}
 function removeBus(busId:string){edit(d=>{d.buses=(d.buses??[]).filter(b=>b.id!==busId);for(const t of d.tracks)if(t.busId===busId)t.busId=undefined;});}
 function changeMaster(change:{gain?:number;pan?:number}){edit(d=>{d.master={gain:d.master?.gain??1,pan:d.master?.pan??0,...change};});}
 // Máscara libre: como al dibujar una envolvente, el arrastre no apila historial en cada movimiento; se guarda
 // una instantánea al empezar y se apila al confirmar.
 function opacityIds(current:Project,id:string){const locked=lockedIds(current);return (selected.includes(id)?selected:[id]).filter(key=>!locked.has(key)&&current.events.some(e=>e.id===key&&e.kind!=='audio'));}
 function beginOpacity(id:string){const current=pRef.current;if(!current||rendering||lockedIds(current).has(id))return;pause();const ids=opacityIds(current,id);if(!selected.includes(id))setSelected([id]);setTrackId(null);opacityStart.current={project:current,id,ids};}
 function previewOpacity(value:number){const start=opacityStart.current;if(!start)return;replace(setEventsOpacity(pRef.current??start.project,start.ids,value));setStatus(`Opacidad: ${Math.round(value*100)} % · ${start.ids.length} recurso(s)`);}
 function endOpacity(cancel:boolean){const start=opacityStart.current;opacityStart.current=null;if(!start)return;const current=pRef.current??start.project;
  if(cancel){replace({...current,events:current.events.map(e=>start.ids.includes(e.id)?{...e,videoOpacity:start.project.events.find(old=>old.id===e.id)?.videoOpacity}:e)});return;}
  if(start.ids.some(id=>(start.project.events.find(e=>e.id===id)?.videoOpacity??1)!==(current.events.find(e=>e.id===id)?.videoOpacity??1)))history.current.push(start.project);
 }
 function commitOpacity(id:string,value:number){const current=pRef.current;if(!current||rendering||lockedIds(current).has(id))return;const ids=opacityIds(current,id);if(!ids.some(key=>(current.events.find(e=>e.id===key)?.videoOpacity??1)!==value))return;pause();history.current.push(current);replace(setEventsOpacity(current,ids,value));setStatus(`Opacidad: ${Math.round(value*100)} % · ${ids.length} recurso(s)`);}
 function beginMask(){maskStart.current=pRef.current;}
 function changeMaskPath(maskPath:MaskPath,commit:boolean){const current=pRef.current;const id=panelId;if(!current||!id)return;if(commit&&maskStart.current){history.current.push(maskStart.current);maskStart.current=null;}replace({...current,events:current.events.map(e=>e.id===id?{...e,maskPath}:e)});}
 function splitAt(ids:string[]){
  if(!p||!ids.length)return;
  const locked=lockedIds(p);
  const usable=ids.filter(id=>!locked.has(id));
  if(!usable.length){setStatus('No se puede dividir: los eventos están bloqueados.');return;}
  edit(d=>split(d,usable,quantize(cursor,d.fps)));
 }
 function doSplit(){
  if(!p)return;
  splitAt(selected.length?selected:p.events.filter(e=>cursor>e.start&&cursor<e.start+e.duration).map(e=>e.id));
 }
 // Edición de precisión: deslizar el contenido (slip), desplazar el evento (slide) y recortar por rizo hasta
 // el cursor. Los tres trabajan sobre la selección y se cuantizan a un fotograma.
 function slipSelected(direction:number){if(!p||!selected.length)return;const ids=selected.filter(id=>!lockedIds(p).has(id));if(!ids.length){setStatus('Los eventos seleccionados están bloqueados.');return;}edit(d=>slip(d,ids,frameTicks(p.fps)*direction));}
 function slideSelected(direction:number){if(!p||!selected.length)return;const ids=selected.filter(id=>!lockedIds(p).has(id));if(!ids.length){setStatus('Los eventos seleccionados están bloqueados.');return;}edit(d=>slide(d,ids,frameTicks(p.fps)*direction));}
 function rippleTrimIds(ids:string[],edge:'left'|'right'){
  if(!p||!ids.length)return;
  const locked=lockedIds(p);
  const usable=vincs(p,ids).filter(id=>!locked.has(id));
  if(!usable.length){setStatus('Los eventos seleccionados están bloqueados.');return;}
  if(rippleTrimToCursor(p,usable,edge,cursorRef.current,ripple))edit(d=>rippleTrimToCursor(d,usable,edge,cursorRef.current,ripple));
  else setStatus('Coloca el cursor dentro del evento seleccionado para recortarlo por rizo.');
 }
 function rippleTrimSelected(edge:'left'|'right'){rippleTrimIds(selected,edge);}
 // Copiar/cortar un conjunto de eventos concreto. El menú del clic derecho llama a esta forma explícita: fijar
 // la selección con `setSelected` y copiar en el mismo clic leería la selección anterior, porque el estado de
 // React todavía no se ha actualizado.
 function copyIds(ids:string[],cut=false){
  if(!p||!ids.length)return;
  const list=vincs(p,ids);
  clipboard.current=clone(p.events.filter(e=>list.includes(e.id)));
  // Al copiar un evento, sus atributos quedan también en el portapapeles de atributos: así «Pegar atributos de
  // evento» funciona como en VEGAS, donde no hay una orden aparte para copiarlos (solo existe
  // Edit.PasteEventAttributes; el original se copia con «Copiar»).
  const source=p.events.find(event=>event.id===ids[0])??clipboard.current[0];
  if(source)setCopiedAttributes(copyAttributes(source));
  if(cut)edit(d=>removeEvents(d,ids,ripple));
  setStatus(cut?'Eventos cortados.':'Eventos copiados.');
 }
 function copy(cut=false){copyIds(selected,cut);}
 function paste(duplicate=false){if(!p)return;if(duplicate)copy();if(!clipboard.current.length)return;const first=Math.min(...clipboard.current.map(e=>e.start));const at=duplicate?Math.max(...clipboard.current.map(e=>e.start+e.duration)):quantize(cursor,p.fps);const groups=new Map<string,string>();const events=clone(clipboard.current).map(e=>{if(e.group&&!groups.has(e.group))groups.set(e.group,uid());return {...e,id:uid(),start:e.start-first+at,group:e.group?groups.get(e.group):undefined};});edit(d=>{for(const e of events)if(!d.tracks.some(t=>t.id===e.trackId)){const track=newTrack(e.kind==='audio'?'audio':'video');(track.kind==='audio'?d.tracks.push(track):d.tracks.unshift(track));e.trackId=track.id;}d.events.push(...events);if(crossfades)autoCrossfade(d,events.map(e=>e.id));if(!duplicate&&ripple!=='off')rippleMove(d,events.map(e=>e.id),Math.max(...events.map(e=>e.start+e.duration))-Math.min(...events.map(e=>e.start)),ripple,at);});setSelected(events.map(e=>e.id));}
 function group(ungroup=false){
  const current=pRef.current;
  if(!current||rendering||!selected.length)return;
  edit(d=>{
   const groupId=ungroup?undefined:uid();
   const ids=new Set(linkedIds(d,selected));
   for(const event of d.events)if(ids.has(event.id))event.group=groupId;
  });
  if(!ungroup)return;
  const first=current.events.find(event=>event.id===selectionOrigin.current);
  if(!first||!selected.includes(first.id))return;
  const audio=first.kind==='audio';
  const sameType=new Set(current.events.filter(event=>(event.kind==='audio')===audio).map(event=>event.id));
  setSelected(selected.filter(id=>sameType.has(id)));
  if(!selectionAnchor.current||!sameType.has(selectionAnchor.current))selectionAnchor.current=first.id;
 }
 function dragMarker(ev:ReactPointerEvent,id:string){const pointerView=timeline.current?.ownerDocument.defaultView??window;
  ev.stopPropagation();if(ev.button!==0||rendering||!pRef.current)return;ev.preventDefault();
  const initial=clone(pRef.current),marker=initial.markers.find(m=>m.id===id);if(!marker)return;
  const startX=ev.clientX,startScroll=timeline.current?.scrollLeft??0;let moved=false;
  const apply=frameThrottle<number>(clientX=>{
   if(!moved&&Math.abs(clientX-startX)<3)return;moved=true;
   let at=Math.max(0,quantize(marker.time+ticks((clientX-startX+(timeline.current?.scrollLeft??0)-startScroll)/zoom),initial.fps));
   if(snap){const points=[0,cursorRef.current,...(initial.region?[initial.region.start,initial.region.end]:[]),...initial.markers.filter(m=>m.id!==id).map(m=>m.time),...initial.events.flatMap(e=>[e.start,e.start+e.duration])];const nearest=points.sort((a,b)=>Math.abs(a-at)-Math.abs(b-at))[0];if(Math.abs(nearest-at)<=ticks(8/zoom))at=nearest;}
   const current=pRef.current??initial;replace({...current,markers:current.markers.map(m=>m.id===id?{...m,time:at}:m)});
  });
  const move=(e:PointerEvent)=>{if(e.pointerId===ev.pointerId)apply.push(e.clientX);};
  const finish=(cancel:boolean)=>{
   pointerView.removeEventListener('pointermove',move);pointerView.removeEventListener('pointerup',up);pointerView.removeEventListener('pointercancel',cancelled);
   if(cancel){apply.cancel();if(moved){const current=pRef.current??initial;replace({...current,markers:current.markers.map(m=>m.id===id?marker:m)});}return;}
   apply.flush();if(moved){if(pRef.current?.markers.find(m=>m.id===id)?.time!==marker.time)history.current.push(initial);}else seek(marker.time,true);
  };
  const up=(e:PointerEvent)=>{if(e.pointerId===ev.pointerId)finish(false);};
  const cancelled=(e:PointerEvent)=>{if(e.pointerId===ev.pointerId)finish(true);};
  pointerView.addEventListener('pointermove',move);pointerView.addEventListener('pointerup',up);pointerView.addEventListener('pointercancel',cancelled);
 }
 function renameMarker(id:string){const m=pRef.current?.markers.find(m=>m.id===id);if(!m||rendering)return;setMarkerEdit({id,name:m.name});setDialog('markerName');}
 function saveMarkerName(){if(!markerEdit?.name.trim())return;const {id,name}=markerEdit;const old=pRef.current?.markers.find(m=>m.id===id);if(old&&old.name!==name.trim())edit(d=>{const m=d.markers.find(m=>m.id===id);if(m)m.name=name.trim();});setDialog('');setMarkerEdit(null);}
 function marker(){edit(d=>d.markers.push({id:uid(),time:quantize(cursor,d.fps),name:`Marcador ${d.markers.length+1}`}));}
 function saveKeys(next:{groq:string;pexels:string}){setApiKeys(next);try{localStorage.setItem('corte15-groq-key',next.groq);localStorage.setItem('corte15-pexels-key',next.pexels);}catch{}setStatus('Claves guardadas en este navegador. No se escriben en el proyecto ni se envían a ningún otro sitio.');}
 // Subtítulos: mezcla el audio en local, lo envía a Groq solo al pulsar el botón y reparte el resultado en un
 // archivo .srt dentro de Medios de proyecto y en eventos de texto sobre la línea de tiempo.
 // El usuario elige antes cuántas palabras lleva cada subtítulo (va en `subtitleWords`) y qué audio se transcribe
 // (`scope`): todo el proyecto, o solo lo seleccionado en la línea de tiempo, que es una pista de audio entera o
 // los clips elegidos dentro de ella. Con la selección solo suenan esos eventos y el archivo enviado empieza en
 // `from`, así que los tiempos de la respuesta se devuelven a su sitio sumando ese desfase.
 async function generateSubtitles(wordsPerCue=subtitleWords,scope:SubtitleScope=subtitleScope){
  if(!p||aiBusy)return;
  const pick=scope==='selection'?speechSelection(p,selected,trackId):null;
  if(pick&&!pick.ok){report(new Error(pick.reason));return;}
  const chosen=pick?.ok?pick.scope:undefined;
  pause();setAiBusy('Transcribiendo con Groq→');setStatus(chosen?`Preparando el audio de ${chosen.label}→`:'Preparando el audio del proyecto→');
  aiAbort.current=new AbortController();
  try{
   const sinAudio=await library.current.ensureAudio(audioIds(p));if(sinAudio.length)throw new Error(`No hay memoria para el audio de ${sinAudio.map(id=>p.media.find(media=>media.id===id)?.name??id).join(', ')}. Elimina del proyecto los medios que no uses y vuelve a intentarlo.`);
   const {samples,sampleRate,duration,from}=renderSpeechAudio(p,library.current,16000,2,chosen);
   if(duration<=0.2||!samples.length)throw new Error(chosen?'El audio seleccionado dura menos de dos décimas de segundo: no hay nada que transcribir.':'El proyecto no tiene audio que transcribir: añade algún evento de audio o de vídeo con sonido.');
   setStatus(`Enviando ${Math.round(duration)} s de audio (16 kHz mono) a Groq→`);
   const result=await transcribe(samples,sampleRate,apiKeys.groq,{signal:aiAbort.current.signal});
   // El servicio cuenta desde el principio del archivo recibido; `from` es el segundo de la línea de tiempo en el
   // que empieza (0 cuando se transcribe el proyecto entero).
   const words=shiftCues(result.wordCues,from),segments=shiftCues(result.cues,from);
   // Un evento (y una línea del .srt) cada `wordsPerCue` palabras; con 0, una línea por frase de la transcripción.
   const cues=wordsPerCue>=1?groupWordCues(words,wordsPerCue):groupWordCues(segments,0);
   if(!cues.length)throw new Error('La transcripción no devolvió texto: no hay nada que poner como subtítulo.');
   const srt=buildSrt(cues);
   // La transcripción de un trozo no es la del proyecto: el archivo lleva su propio nombre para no confundirlos.
   const name=scope==='selection'?'subtitulos-seleccion.srt':'subtitulos.srt';
   // eslint-disable-next-line react-hooks/purity -- la marca de tiempo se crea al generar el archivo, nunca durante el render.
   const media:Media={id:uid(),name,size:srt.length,modified:Date.now(),kind:'subtitle',duration:ticks(Math.max(from+duration,cues.at(-1)?.end??0)),width:0,height:0,hasAudio:false,mime:'text/plain',text:srt};
   edit(d=>{d.media.push(media);setSelected(addSubtitles(d,cues,undefined,subtitlePreset,words));});
   setTranscript({text:result.text,cues:segments});
   setTranscriptWords(words);
   setTab('media');setFilter('subtitle');setDialog('');
   const wordCount=words.length;
   // Con la selección se dice qué tramo se transcribió: el resto del proyecto no salió de este equipo.
   const where=chosen?` Solo se transcribió ${chosen.label}: ${duration.toFixed(1)} s de audio entre ${tc(ticks(chosen.from))} y ${tc(ticks(chosen.to))}, y los subtítulos entran en ese tramo.`:'';
   setStatus(`Subtítulos listos: ${cues.length} línea(s) de ${subtitleWordsLabel(wordsPerCue)} a partir de ${wordCount} palabra(s)${result.estimatedWordTimes?" · tiempos aproximados: el servicio no devolvió marcas por palabra":""}, en «${media.name}» (Medios de proyecto → Subtítulos, y también en Video y Todos los medios) y en la pista «Subtítulos».${where}`);
  }catch(error){report(error);}finally{aiAbort.current=null;setAiBusy('');}
 }
 function openPexels(){if(!p)return;setPexelsQuery(keywords(transcript?.text??'').slice(0,4).join(' ')||'abstract background');setDialog('pexels');}
 // Palabras de la transcripción para colocar los recursos, en este orden: las de esta sesión con los tiempos que
 // devolvió el servicio (las más precisas, aunque el .srt se guarde agrupado en líneas), el .srt del proyecto y,
 // si no hay nada de eso, las frases de la sesión.
 function transcriptCues():Cue[]{
  if(transcriptWords.length)return transcriptWords;
  const srt=p?.media.find(m=>m.kind==='subtitle')?.text;
  const fromSrt=srt?parseSrt(srt):[];
  if(fromSrt.length)return fromSrt;
  return transcript?.cues??[];
 }
 // Recursos según lo que se dice: un clip de Pexels por **palabra** de la transcripción (o del .srt), en el
 // instante exacto en que se dice esa palabra y con la duración hasta la palabra siguiente, de modo que la
 // pista queda continua. Las palabras repetidas reutilizan el mismo clip en lugar de descargarlo otra vez.
 async function runPexelsFromTranscript(){
  if(!p||aiBusy)return;
  const cues=transcriptCues();
  if(!cues.length){report(new Error('Primero genera los subtítulos: los recursos se colocan según lo que se dice en la transcripción.'));return;}
  pause();setAiBusy('Buscando recursos para la transcripción→');setStatus(`Analizando ${cues.length} frase(s) palabra a palabra→`);aiAbort.current=new AbortController();
  try{
   const words=wordCuesOf(cues);
   if(!words.length)throw new Error('La transcripción no tiene palabras: no hay nada a lo que asignar un recurso.');
   // Lo que se descarga, por orden: primero la palabra principal de cada frase (así todas las palabras tienen
   // algo con lo que quedarse) y después las palabras sueltas, que afinan el clip de cada una.
   const phraseTerms=[...new Set(cues.map(cue=>keywords(cue.text,1)[0]).filter((term):term is string=>Boolean(term)))];
   const ownTerms=[...new Set(words.map(word=>searchableWord(word.text)).filter((term):term is string=>Boolean(term)))];
   const wanted=[...phraseTerms,...ownTerms.filter(term=>!phraseTerms.includes(term))];
   const maxDownloads=Math.min(24,Math.max(4,pexelsCount*4));
   const clips=new Map<string,Media>();
   const durations:Record<string,number>={};
   let downloads=0;
   for(const term of wanted){
    if(downloads>=maxDownloads)break;
    try{
     setStatus(`Buscando «${term}» en Pexels→`);
     const videos=await searchVideos(term,apiKeys.pexels,{perPage:1,orientation:pexelsOrientation,signal:aiAbort.current.signal});
     const video=videos[0],file=pickFile(video);
     setStatus(`Descargando «${term}» (${file.width}p)→`);
     const blob=await downloadFile(file.link,pexelsFileName(video,file));
     const meta=await library.current.import(blob);
     meta.sourcePath=attribution(video);
     if(cacheMedia)try{await storeFile(meta.id,blob);}catch{/* la caché es opcional */}
     clips.set(term,meta);durations[term]=seconds(meta.duration);downloads++;
    }catch{/* se intenta el siguiente término */}
   }
   if(!clips.size)throw new Error('Pexels no devolvió ningún recurso utilizable para lo que dice la transcripción.');
   const frameSeconds=seconds(frameTicks(p.fps));
   const plan=planWordResources(words,durations,frameSeconds);
   edit(d=>{
    let track=d.tracks.find(t=>t.name==='Pexels'&&t.kind==='video');
    if(!track){track=newTrack('video','Pexels');d.tracks.unshift(track);}
    for(const item of plan){
     const media=clips.get(item.term)!;
     if(!d.media.some(m=>m.id===media.id))d.media.push(media);
     const event=newEvent(track!.id,'video',ticks(item.start),ticks(item.duration));
     event.mediaId=media.id;event.name=`${item.shared?item.word:item.term} · ${media.name}`;
     d.events.push(event);
    }
   });
   setTab('media');setFilter('video');setDialog('');
   const coverage=Math.round(plan.length/words.length*100);
   setStatus(`Recursos por palabra: ${plan.length} de ${words.length} palabra(s) con su clip en la pista «Pexels» (${coverage} %), cada uno en el momento en que se dice. ${clips.size} clip(s) distinto(s) para ${wanted.length} término(s); las palabras repetidas reutilizan el suyo.${plan.length<words.length?' Las palabras sin recurso son las que no tenían clip descargado.':''}`);
  }catch(error){report(error);}finally{aiAbort.current=null;setAiBusy('');}
 }
 // Recursos de Pexels: se buscan, se descargan y se colocan en una pista nueva además de en Medios de proyecto.
 async function runPexels(){
  if(!p||aiBusy)return;
  pause();setAiBusy('Buscando en Pexels→');aiAbort.current=new AbortController();
  try{
   const videos=await searchVideos(pexelsQuery,apiKeys.pexels,{perPage:pexelsCount,orientation:pexelsOrientation,signal:aiAbort.current.signal});
   const chosen=videos.slice(0,pexelsCount),added:Media[]=[];
   for(const video of chosen){
    const file=pickFile(video);
    setStatus(`Descargando ${file.width}p de ${video.user||'Pexels'}→`);
    const blob=await downloadFile(file.link,pexelsFileName(video,file));
    const meta=await library.current.import(blob);
    meta.sourcePath=attribution(video);
    if(cacheMedia)try{await storeFile(meta.id,blob);}catch{/* la caché es opcional */}
    added.push(meta);
   }
   edit(d=>{
    let track=d.tracks.find(t=>t.name==='Pexels'&&t.kind==='video');
    if(!track){track=newTrack('video','Pexels');d.tracks.unshift(track);}
    let at=quantize(cursorRef.current,d.fps);
    for(const entry of added){
     const duration=Math.max(frameTicks(d.fps),Math.floor(entry.duration/frameTicks(d.fps))*frameTicks(d.fps));
     d.events.push({...newEvent(track!.id,'video',at,duration),name:entry.name,mediaId:entry.id});
     at+=duration;
    }
    d.media.push(...added);
   });
   setTab('media');setFilter('video');setDialog('');
   setStatus(`${added.length} recurso(s) de Pexels añadidos a la pista «Pexels» y a Medios de proyecto (también en la carpeta Video).`);
  }catch(error){report(error);}finally{aiAbort.current=null;setAiBusy('');}
 }
 function downloadSubtitles(media:Media){
  if(!media.text)return;
  download(new Blob([media.text],{type:'text/plain;charset=utf-8'}),media.name.toLowerCase().endsWith('.srt')?media.name:`${media.name}.srt`);
  setStatus(`Descargado ${media.name}.`);}
 function markRangeStart(){if(!p)return;const at=quantize(cursorRef.current,p.fps);edit(d=>{const end=d.region&&d.region.end>at?d.region.end:Math.min(endTime(d),at+ticks(5));d.region={start:at,end:end>at?end:at+ticks(1)};});setStatus(`Inicio del tramo en ${tc(at)}.`);}
 function markRangeEnd(){if(!p)return;const at=quantize(cursorRef.current,p.fps);edit(d=>{const start=d.region?Math.min(d.region.start,at):0;d.region={start,end:at>start?at:start+ticks(1)};});setStatus(`Fin del tramo en ${tc(at)}.`);}
 function rangeFromSelection(){if(!p)return;const range=selectionRange(p,selected);if(!range){setStatus('Selecciona uno o más eventos para definir el tramo.');return;}edit(d=>{d.region={...range};});setStatus(`Tramo ajustado a la selección: ${tc(range.start)} — ${tc(range.end)}.`);}
 function clearRange(){if(!p?.region)return;edit(d=>{d.region=null;});setStatus('Tramo eliminado.');}
 // La región de bucle es independiente del tramo de renderizado: el tramo decide qué se graba y el bucle qué
 // se repite al reproducir. Se marcan sus extremos con I y O (puntos de entrada y salida del manual) y se activa con Q; se borra con
 // Mayús+U.
 function markLoopStart(){if(!p)return;const at=quantize(cursorRef.current,p.fps);edit(d=>{const end=d.loopRegion&&d.loopRegion.end>at?d.loopRegion.end:Math.max(at+ticks(1),Math.min(endTime(d)||at+ticks(5),at+ticks(5)));d.loopRegion={start:at,end:end>at?end:at+ticks(1)};});setStatus(`Inicio del bucle en ${tc(at)}.`);}
 function markLoopEnd(){if(!p)return;const at=quantize(cursorRef.current,p.fps);edit(d=>{const start=d.loopRegion?Math.min(d.loopRegion.start,at):0;d.loopRegion={start,end:at>start?at:start+ticks(1)};});setStatus(`Fin del bucle en ${tc(at)}.`);}
 function clearLoop(){if(!p?.loopRegion)return;edit(d=>{d.loopRegion=null;});setStatus('Región de bucle eliminada. El tramo de renderizado no se toca.');}
 function loopFromRegion(){if(!p?.region){setStatus('No hay tramo que copiar: marca uno con «[» y «]» o arrastra sobre la regla.');return;}const {start,end}=p.region;edit(d=>{d.loopRegion={start,end};});setStatus(`Bucle ajustado al tramo: ${tc(start)} → ${tc(end)}.`);}
 function toggleLoop(){setLoop(!loop);setStatus(!loop?'Bucle activado: al llegar al final se vuelve al principio de la región de bucle.':'Bucle desactivado.');}
 // Todo el zoom (rueda, botones y deslizador) se ancla en la aguja: el fotograma que marca el cursor se queda
 // donde está en la pantalla, así que al acercar o alejar no se pierde de vista el punto de edición.
 function zoomTo(next:number){const element=timeline.current;if(!element)return;const plan=planTimelineZoom({next,zoom:zoomRef.current,playhead:seconds(cursorRef.current),scrollLeft:element.scrollLeft,viewport:element.clientWidth,span:Math.max(30,seconds(pRef.current?endTime(pRef.current):0)+10),pending:pendingScroll.current});if(Math.abs(plan.zoom-zoomRef.current)<1e-12&&!plan.fit){element.scrollLeft=plan.scrollLeft;return;}setFitTimeline(plan.fit);if(plan.fit)element.scrollLeft=0;pendingScroll.current=Math.abs(plan.zoom-zoomRef.current)<1e-12?null:plan.anchor;zoomRef.current=plan.zoom;setZoomWidthFloor(plan.minWidth);setZoom(plan.zoom);}
 function zoomAt(factor:number){zoomTo(zoomRef.current*factor);}
 function dragRegion(ev:ReactPointerEvent,edge:'start'|'end'){const pointerView=timeline.current?.ownerDocument.defaultView??window;if(!p?.region||ev.button!==0)return;ev.stopPropagation();pause();const initial=clone(pRef.current??p);const ruler=ev.currentTarget.closest('.ruler') as HTMLElement|null;const rect=ruler?.getBoundingClientRect();const drag=frameThrottle<number>(clientX=>{const at=snapTime(Math.max(0,ticks((clientX-(rect?.left??0))/zoom)),[],0,true,24);const original=initial.region!;replace({...initial,region:{start:edge==='start'?Math.min(at,original.end-frameTicks(p.fps)):original.start,end:edge==='end'?Math.max(at,original.start+frameTicks(p.fps)):original.end}});});const move=(event:PointerEvent)=>drag.push(event.clientX);const up=()=>{pointerView.removeEventListener('pointermove',move);pointerView.removeEventListener('pointerup',up);drag.flush();history.current.push(initial);};pointerView.addEventListener('pointermove',move);pointerView.addEventListener('pointerup',up,{once:true});}
 // Arrastrar los extremos de la región de bucle: mismo gesto que los del tramo, pero sobre el bucle.
 function dragLoopRegion(ev:ReactPointerEvent,edge:'start'|'end'){const pointerView=timeline.current?.ownerDocument.defaultView??window;if(!p?.loopRegion||ev.button!==0)return;ev.stopPropagation();pause();const initial=clone(pRef.current??p);const ruler=ev.currentTarget.closest('.ruler') as HTMLElement|null;const rect=ruler?.getBoundingClientRect();const drag=frameThrottle<number>(clientX=>{const at=quantize(Math.max(0,ticks((clientX-(rect?.left??0))/zoom)),p.fps);const original=initial.loopRegion!;replace({...initial,loopRegion:{start:edge==='start'?Math.min(at,original.end-1):original.start,end:edge==='end'?Math.max(at,original.start+1):original.end}});});const move=(event:PointerEvent)=>drag.push(event.clientX);const up=()=>{pointerView.removeEventListener('pointermove',move);pointerView.removeEventListener('pointerup',up);drag.flush();history.current.push(initial);};pointerView.addEventListener('pointermove',move);pointerView.addEventListener('pointerup',up,{once:true});}
 function wheelTimeline(event:WheelEvent){if(!pRef.current)return;const element=event.currentTarget as HTMLElement;const lines=event.deltaMode===1?16:event.deltaMode===2?element.clientHeight:1;
  // Ctrl/Cmd + rueda (y Alt + rueda) desplazan la línea de tiempo en vertical, de arriba abajo. Hay que
  // cancelar el evento para que el navegador no aplique su propio zoom de página.
  if(event.ctrlKey||event.metaKey||event.altKey){event.preventDefault();element.scrollTop+=event.deltaY*lines;return;}
  if(event.shiftKey)return; // El navegador desplaza en horizontal con Mayús + rueda.
  event.preventDefault();zoomAt(Math.exp(-event.deltaY*lines*.0015));}
 // El panel puede montarse después del proyecto. Conectar la rueda al nodo real, también al reanclar.
 const bindTimeline=useCallback((element:HTMLDivElement|null)=>{
  timeline.current=element;
  if(!element)return;
  const measure=()=>setTimelineViewport(element.clientWidth);
  const observer=new ResizeObserver(measure);
  observer.observe(element);measure();
  element.addEventListener('wheel',wheelTimeline,{passive:false});
  return ()=>{
   observer.disconnect();
   element.removeEventListener('wheel',wheelTimeline);
   if(timeline.current===element)timeline.current=null;
  };
 },[]);
 useLayoutEffect(()=>{if(fitTimeline)zoomTo(0);},[timelineViewport,timelineSpan]);

 async function save(){
  let current=pRef.current;if(!current)return;
  cleanedProject.current=null;
  const handle=projectFile.current;
  if(handle&&current.name!==projectNameFromFile(handle.name)){current={...current,name:projectNameFromFile(handle.name)};pRef.current=current;setProject(current);}
  try{
   // Local recovery failure must not prevent saving the actual project file.
   let localSaved=true;try{saveLocal(current);}catch{localSaved=false;}
   if(!handle&&librarySaveRef.current&&projectId.current){
    const saved=await saveProject(projectId.current,current);
    if(!saved)throw new Error('No se pudo guardar el proyecto en la biblioteca local. Comprueba el espacio disponible.');
    marcarPendiente(pRef.current!==current);setSinGuardar(pRef.current!==current);
    setStatus('Proyecto guardado en Tus proyectos. Se actualizó la misma entrada.');
    return;
   }
   if(handle){await projectWriter.current.write(handle,JSON.stringify(current,null,2));marcarPendiente(pRef.current!==current);setSinGuardar(pRef.current!==current);setStatus(`Proyecto guardado en ${handle.name}.${localSaved?'':' No se pudo actualizar la recuperación local.'}`);}
   else{downloadProject(current);marcarPendiente(false);setSinGuardar(false);setStatus('Proyecto descargado: no hay un archivo con permiso de escritura asociado. Abre el .SNLPRO desde Archivo → Abrir para sobrescribirlo en los próximos guardados.');}
   const savedHandle=projectFile.current;
   if(!savedHandle&&projectId.current)await saveProject(projectId.current,current);
   if(savedHandle){
    if(projectId.current)savedHandle.associateProject?.(projectId.current);
    const latest=pRef.current;
    if(latest){const renamed={...latest,name:projectNameFromFile(savedHandle.name)};pRef.current=renamed;setProject(renamed);try{saveLocal(renamed);}catch{}if(projectId.current)await saveProject(projectId.current,renamed,savedHandle);}
   }
  }catch(error){report(error);}
 }
 async function chooseProject(){
  const picker=(window as ProjectPickerWindow).showOpenFilePicker;
  if(!picker){projectInput.current?.click();return;}
  try{
   const [handle]=await picker.call(window,{multiple:false,types:[{description:'Proyecto de edición',accept:{'application/octet-stream':['.SNLPRO','.sinaloapro','.corte15','.xml','.fcpxml','.edl']}}]});
   if(handle)await openProject(await handle.getFile(),handle);
  }catch(error){if((error as {name?:string})?.name!=='AbortError')report(error);}
 }
 async function leaveCurrentProject(){
  if(hayCambiosSinGuardar()&&!window.confirm('Hay cambios sin guardar. ¿Descartarlos y cambiar de proyecto? Para conservarlos, cancela y pulsa Guardar.'))return false;
  olvidarProyecto();
  return true;
 }
 // Abre un proyecto en el editor. `saludo` muestra la bienvenida (como al abrir un archivo desde el menú) e `id`
 // conserva la entrada de la biblioteca cuando el proyecto se elige desde la ventana de proyectos.
 async function adoptProject(next:Project,handle:ProjectFileHandle|null=null,options?:{id?:string;saludo?:boolean}){
  pause();
  if(handle)next={...next,name:projectNameFromFile(handle.name)};
  entraAlHub.current=false;
  if(!await leaveCurrentProject())return;
  const id=options?.id??uid();
  projectId.current=id;try{localStorage.setItem(PROJECT_ID_KEY,id);}catch{}
  setHub(false);
  if(options?.saludo!==false&&mostrarBienvenida()&&new URLSearchParams(window.location.search).get('bienvenida')!=='no'){entraAlHub.current=false;setBienvenida(true);}
  librarySaveRef.current=!!options?.id;try{if(options?.id)localStorage.setItem(windowSessionKey('sinaloa-library-save-id'),id);else localStorage.removeItem(windowSessionKey('sinaloa-library-save-id'));}catch{}
  projectFile.current=handle;if(handle)handle.associateProject?.(id);else localStorage.removeItem(windowSessionKey('sinaloa-project-file'));
  disposeLibrary();history.current=new History();
  replace(next);marcarPendiente(false);setSinGuardar(false);setSelected([]);seek(0);
  await restoreMedia(next);

 }
 // Proyecto nuevo: no archivar automáticamente el anterior.
 async function startNewProject(saludo=false){
  if(busy||rendering)return;
  pause();
  if(!await leaveCurrentProject())return;
  librarySaveRef.current=false;try{localStorage.removeItem(windowSessionKey('sinaloa-library-save-id'));}catch{}
  projectFile.current=null;try{localStorage.removeItem(windowSessionKey('sinaloa-project-file'));}catch{}
  disposeLibrary();history.current=new History();
  const next=newProject();next.name=defaultProjectName();
  const id=uid();projectId.current=id;try{localStorage.setItem(PROJECT_ID_KEY,id);}catch{}
  entraAlHub.current=false;setHub(false);setDialog('');setBienvenida(saludo&&mostrarBienvenida());
  replace(next);marcarPendiente(false);setSinGuardar(false);setSelected([]);seek(0);
  setStatus('Proyecto nuevo. Importa medios o arrástralos a la línea de tiempo.');
 }
 async function openSavedProject(project:Project,id:string){
  let handle:ProjectFileHandle|null=null;
  try{handle=await (window as ProjectPickerWindow).restoreProjectFile?.(id)??null;}
  catch(error){report(error);return;}
  await adoptProject(project,handle,{id,saludo:false});
  // Si la restauración dejó avisos (medios faltantes o sin audio), se conservan en vez de taparlos con el nombre.
  setStatus(previous=>/medio\(s\)/.test(previous)?previous:`Proyecto abierto: ${project.name}.`);
 }
 function openProjectFromHub(file?:File){
  if(file){abrirDesdeHub.current=true;setHub(false);void openProject(file);return;}
  abrirDesdeHub.current=true;void chooseProject();
 }
 function cerrarHub(){abrirDesdeHub.current=false;setHub(false);}
 async function openProject(file:File,handle?:ProjectFileHandle){pause();const saludo=!abrirDesdeHub.current;abrirDesdeHub.current=false;try{const bytes=new Uint8Array(await file.arrayBuffer());const text=new TextDecoder().decode(bytes);const kind=detectInterchange(file.name,text);if(kind==='corte15'){await adoptProject(parseProject(text),handle??null,{saludo});setStatus(handle?`Proyecto abierto: ${handle.name}. Ctrl/Comando+S sobrescribe este archivo.`:"Proyecto abierto sin permiso de escritura. Ctrl/Comando+S descargará una copia.");return;}const {project,report:summary}=parseInterchange(file.name,text);await adoptProject(project,null,{saludo});setImportReport(summary);setDialog('import');}catch(e){report(e);}}
 async function relink(file:File){if(!p||!relinkId)return;setBusy(true);try{const old=p.media.find(m=>m.id===relinkId)!;const meta=await library.current.import(file,undefined,false,{requireAudio:old.hasAudio});if(meta.kind!==old.kind||meta.duration<Math.max(0,...p.events.filter(e=>e.mediaId===old.id&&e.kind!=='image').map(e=>e.offset+e.duration*e.speed))){const r=library.current.items.get(meta.id);r?.input?.dispose();r?.image?.close();library.current.pcmBytes-=r?.pcm?.channels.reduce((s,c)=>s+c.byteLength,0)||0;library.current.items.delete(meta.id);throw new Error('El reemplazo tiene un tipo incompatible o no contiene toda la duración utilizada.');}const r=library.current.items.get(meta.id)!;library.current.items.delete(meta.id);library.current.pcmBytes-=r.pcm?.channels.reduce((s,c)=>s+c.byteLength,0)||0;library.current.replace(old.id,r);meta.id=old.id;edit(d=>{d.media=d.media.map(m=>m.id===old.id?meta:m);});if(cacheMedia)await storeFile(old.id,file);setStatus('Medio revinculado.');}catch(e){report(e);}finally{setBusy(false);}}
 function snapTime(value:number,exclude:string[]=[],endOffset=0,ignoreRegion=false,radius=8){
  if(!p)return value;
  let v=quantize(value,p.fps);if(!snap)return v;
  const points=[0,cursorRef.current,...p.markers.map(m=>m.time),...p.events.filter(e=>!exclude.includes(e.id)).flatMap(e=>[e.start,e.start+e.duration])].map(time=>({time,radius}));
  // El tramo atrae también los clips que se acercan a sus dos límites.
  if(!ignoreRegion&&p.region)points.push(...[p.region.start,p.region.end].map(time=>({time,radius:24})));
  const candidates=endOffset?points.flatMap(point=>[point,{...point,time:point.time-endOffset}]):points;
  const target=candidates.filter(point=>point.time>=0&&Math.abs(point.time-v)<=ticks(point.radius/zoom)).sort((a,b)=>Math.abs(a.time-v)-Math.abs(b.time-v))[0];
  if(target)v=target.time;
  return Math.max(0,v);
 }
 function dragEvent(ev:ReactPointerEvent,e:Event,mode:'move'|'left'|'right'|'fadeIn'|'fadeOut'){const pointerView=timeline.current?.ownerDocument.defaultView??window;
  console.log('[drag]',e.id.slice(0,6),mode);
  if(ev.button!==0||rendering)return;
  // Un evento bloqueado («Bloqueo» de sus Propiedades) no se mueve ni se recorta: se avisa y no se arrastra.
  if(lockedIds(p!).has(e.id)){ev.stopPropagation();setSelected([e.id]);setStatus(`«${e.name}» está bloqueado: desmarca «Bloqueo» en sus Propiedades para poder moverlo o recortarlo.`);return;}ev.stopPropagation();setTrackId(null);// `currentTarget` puede llegar vacío cuando el gesto se decide un instante después del clic.
  // Ctrl/Comando selecciona al soltar o duplica al arrastrar. Ambos gestos conservan la aguja.
  const duplicateDrag=mode==='move'&&(ev.ctrlKey||ev.metaKey);
  const lane=(ev.currentTarget as HTMLElement|null)?.closest?.('.track-lane');
  if(lane&&!ev.shiftKey&&!duplicateDrag){
   const rect=lane.getBoundingClientRect();
   seek(quantize(Math.max(0,ticks((ev.clientX-rect.left)/zoom)),p!.fps),true);
  }
  // Al arrastrar, el puntero puede estar sobre una pista, por encima de la primera (límite de arriba) o por
  // debajo de la última (hueco de abajo). En los dos extremos se crea una pista nueva del tipo del material.
  const pistasNuevas=new Map<string,string>();
  // Vuelve a poner en el proyecto una pista creada durante este gesto (cada movimiento parte de una copia del
  // proyecto original, así que hay que recrearla con el mismo identificador para que el carril no cambie).
  const pistaConId=(d:Project,id:string,kind:'video'|'audio',donde:'top'|'bottom')=>{
   if(d.tracks.some(t=>t.id===id))return id;
   const track=newTrack(kind,kind==='audio'?'Audio':'Video');
   track.id=id;
   if(kind==='audio')d.tracks.push(track); else d.tracks.unshift(track);
   return id;
  };
  const nuevaPistaPara=(d:Project,kind:'video'|'audio',donde:'top'|'bottom')=>{
   const clave=`${kind}:${donde}`;
   const guardada=pistasNuevas.get(clave);
   if(guardada)return pistaConId(d,guardada,kind,donde);
   const track=newTrack(kind,kind==='audio'?'Audio':'Video');
   pistasNuevas.set(clave,track.id);
   if(kind==='audio')d.tracks.push(track); else d.tracks.unshift(track);
   return track.id;
  };
  const zonaDeSoltado=(event:PointerEvent):{lane:string|null;donde:'top'|'bottom'|null}=>{
   const lane=(timeline.current?.ownerDocument??document).elementFromPoint(event.clientX,event.clientY)?.closest('[data-track]')?.getAttribute('data-track')??null;
   if(lane)return {lane,donde:null};
   const carriles=Array.from((timeline.current?.ownerDocument??document).querySelectorAll<HTMLElement>('.track-lane'));
   const contenido=(timeline.current?.ownerDocument??document).querySelector('.timeline-content')?.getBoundingClientRect();
   if(!carriles.length||!contenido)return {lane:null,donde:null};
   if(event.clientX<contenido.left||event.clientX>contenido.right)return {lane:null,donde:null};
   const primera=carriles[0].getBoundingClientRect(),ultima=carriles[carriles.length-1].getBoundingClientRect();
   if(event.clientY<=primera.top)return {lane:null,donde:'top'};
   if(event.clientY>=ultima.bottom)return {lane:null,donde:'bottom'};
   return {lane:null,donde:null};
  };
  const initial=clone(pRef.current??p!);let ids=selected.includes(e.id)?selected:[e.id];
  if(!selected.length||(!ev.shiftKey&&!ev.ctrlKey&&!ev.metaKey))selectionOrigin.current=e.id;
  // Mayús+clic selecciona el rango entre el ancla y este evento (todos los que quedan dentro, de cualquier pista);
  // Ctrl o Comando+clic suma o quita el evento de uno en uno. En los dos casos el gesto de mover no llega a empezar.
  if(ev.shiftKey&&!ev.ctrlKey&&!ev.metaKey){
  const ancla=selectionAnchor.current&&initial.events.some(x=>x.id===selectionAnchor.current)?selectionAnchor.current:e.id;
  const enRango=vincs(initial,rangeIds(initial.events,ancla,e.id));
  setSelected(enRango);
  setStatus(`${enRango.length} evento(s) seleccionados entre el ancla y «${e.name}».`);
  return;
  }
  const speedDrag=(mode==='left'||mode==='right')&&(ev.ctrlKey||ev.metaKey)&&(e.kind==='video'||e.kind==='audio');
  selectionAnchor.current=e.id;
  const clickSelection=selected.includes(e.id)?selected.filter(id=>id!==e.id):[...selected,e.id];
  ids=vincs(initial,ids).filter(id=>!lockedIds(initial).has(id));
  const duplicated=duplicateDrag?duplicateForDrag(initial,ids):null;
  const dragBase=duplicated?.project??initial;
  const originalIds=ids;
  if(duplicated)ids=duplicated.ids;
  if(!duplicateDrag)setSelected(ids);
  const startX=ev.clientX,startY=ev.clientY;let changed=false;
  // Mover o recortar copia el proyecto y lo sustituye: se aglutina a un repintado por fotograma (el ratón emite
  // muchos más movimientos que fotogramas) y se fuerza el último al soltar, que es donde queda el evento.
  const apply=frameThrottle<PointerEvent>((event)=>{let d=ticks((event.clientX-startX)/zoom);if(!changed&&Math.abs(event.clientX-startX)<2&&Math.abs(event.clientY-startY)<2)return;if(!changed&&duplicateDrag)setSelected(ids);changed=true;const next=clone(dragBase);if(mode==='move'){d=snapTime(e.start+d,ids,e.duration)-e.start;d=Math.max(d,-Math.min(...dragBase.events.filter(x=>ids.includes(x.id)).map(x=>x.start)));const zona=zonaDeSoltado(event);console.log('[zona2]',JSON.stringify(zona),'y',Math.round(event.clientY),'trackE',e.trackId.slice(0,6),'ids',ids.length);for(const x of next.events.filter(x=>ids.includes(x.id))){x.start+=d;const clase=x.kind==='audio'?'audio':'video';if(x.trackId!==e.trackId)continue;const creadaEnEsteGesto=[...pistasNuevas.entries()].find(([,identificador])=>identificador===zona.lane);if(creadaEnEsteGesto){const [tipo,lado]=creadaEnEsteGesto[0].split(':');x.trackId=pistaConId(next,creadaEnEsteGesto[1],tipo==='audio'?'audio':'video',lado==='top'?'top':'bottom');}else if(zona.lane){if(next.tracks.find(t=>t.id===zona.lane)?.kind===clase)x.trackId=zona.lane;}else if(zona.donde)x.trackId=nuevaPistaPara(next,clase,zona.donde);}if(!duplicateDrag&&ripple!=='off'){const blockEnd=Math.max(...dragBase.events.filter(x=>ids.includes(x.id)).map(x=>x.start+x.duration));const tracks=new Set(dragBase.events.filter(x=>ids.includes(x.id)).map(x=>x.trackId));for(const x of next.events){if(ids.includes(x.id))continue;if(x.start>=blockEnd-1&&(ripple==='all'||tracks.has(x.trackId)))x.start=Math.max(0,x.start+d);}}}
   else if(mode==='left'||mode==='right'){const edge=mode==='left'?e.start:e.start+e.duration;d=snapTime(edge+d,ids)-edge;if(speedDrag){stretchEvent(next,e.id,mode,d,ripple);const rate=next.events.find(item=>item.id===e.id)!.speed;setStatus(`Velocidad: ${rate.toFixed(2)}× · Ctrl/Comando + borde: acortar acelera, alargar ralentiza.`);}else trim(next,e.id,mode,d,ripple,true);}else{const value=Math.max(0,quantize(e[mode]+(mode==='fadeOut'?-d:d),next.fps));
    // Cada tirador de fundido modifica solo su clip, aunque haya una selección múltiple o un grupo.
    const target=next.events.find(item=>item.id===e.id);
    if(target){target.gainCurve=undefined;target[mode]=Math.min(target.duration,value);}
   }if(crossfades&&['move','left','right'].includes(mode))autoCrossfade(next,ids,initial);replace(next);});
  const move=(event:PointerEvent)=>apply.push(event);
  const up=()=>{pointerView.removeEventListener('pointermove',move);pointerView.removeEventListener('pointerup',up);pointerView.removeEventListener('pointercancel',cancel);apply.flush();if(changed){history.current.push(initial);const next=clone(pRef.current!);if(mode==='move'){if(lockEnvelopes&&!duplicateDrag)desplazarEnvolventes(initial,next,ids);if(crossfades)autoCrossfade(next,ids,initial);}replace(next);if(duplicateDrag)setStatus('Copia creada. Deshacer restaura los eventos y los medios.');}else if(duplicateDrag)setSelected(clickSelection);};const cancel=()=>{pointerView.removeEventListener('pointermove',move);pointerView.removeEventListener('pointerup',up);pointerView.removeEventListener('pointercancel',cancel);apply.flush();replace(initial);setSelected(originalIds);};pointerView.addEventListener('pointermove',move);pointerView.addEventListener('pointerup',up,{once:true});pointerView.addEventListener('pointercancel',cancel,{once:true});
 }
 function resizeTrack(ev:ReactPointerEvent,id:string){const pointerView=timeline.current?.ownerDocument.defaultView??window;
  ev.preventDefault();ev.stopPropagation();const startY=ev.clientY,original=p!.tracks.find(t=>t.id===id)!.height;
  const initial=clone(pRef.current??p!);const move=(event:PointerEvent)=>{const next=clone(initial);next.tracks.find(t=>t.id===id)!.height=Math.max(28,Math.min(220,original+event.clientY-startY));replace(next);};
  const up=()=>{pointerView.removeEventListener('pointermove',move);history.current.push(initial);};pointerView.addEventListener('pointermove',move);pointerView.addEventListener('pointerup',up,{once:true});
 }
 // Arrastrar sobre la regla o sobre un hueco de la línea de tiempo define el tramo de renderizado; un clic
 // suelto solo mueve la aguja. Con Ctrl o Cmd el mismo gesto define la región de bucle, que es independiente
 // del tramo: el tramo dice qué se renderiza y el bucle qué se repite al reproducir.
 function beginRegionDrag(ev:ReactPointerEvent,rect:{left:number}){const pointerView=timeline.current?.ownerDocument.defaultView??window;
  if(!p||ev.button!==0)return;
  const which:'region'|'loopRegion'=(ev.ctrlKey||ev.metaKey)?'loopRegion':'region';
  const at=(clientX:number)=>{const value=Math.max(0,ticks((clientX-rect.left)/zoom));return which==='region'?snapTime(value,[],0,true,24):quantize(value,p.fps);};
  const origin=at(ev.clientX);seek(origin,true);
  const initial=p;let moved=false;
  // El tramo se recalcula a cada movimiento, pero cada recálculo sustituye el proyecto entero: se aglutina a un
  // repintado por fotograma y se fuerza el último al soltar para que el tramo acabe donde quedó el puntero.
  const drag=frameThrottle<number>(clientX=>{moved=true;const range=normalizeRange(origin,at(clientX),initial.fps);replace(which==='loopRegion'?{...initial,loopRegion:range}:{...initial,region:range});});
  const move=(event:PointerEvent)=>{if(!moved&&Math.abs(event.clientX-ev.clientX)<4)return;drag.push(event.clientX);};
  const up=()=>{pointerView.removeEventListener('pointermove',move);pointerView.removeEventListener('pointerup',up);drag.flush();if(!moved)return;history.current.push(initial);const current=pRef.current;if(!current)return;const range=which==='loopRegion'?current.loopRegion:current.region;if(!range)return;setStatus(which==='loopRegion'
    ?`Bucle: ${tc(range.start)} → ${tc(range.end)} · ${seconds(range.end-range.start).toFixed(2)} s. Actívalo con ${shortcutLabel('loop')}: la reproducción se repetirá dentro de esta zona, sin tocar el tramo de renderizado.`
    :`Tramo: ${tc(range.start)} → ${tc(range.end)} · ${seconds(range.end-range.start).toFixed(2)} s. Elige «Tramo» en Renderizar como… para renderizar solo esta parte.`);};
  pointerView.addEventListener('pointermove',move);pointerView.addEventListener('pointerup',up,{once:true});
 }
 function rulerPointer(ev:ReactPointerEvent){
  if(!p||ev.button!==0)return;
  const rect=ev.currentTarget.getBoundingClientRect();
  // La regla tiene tres formas de responder, como la de VEGAS: si el puntero cae sobre la aguja (a menos de
  // unos píxeles de ella) se la lleva; en la franja de abajo —donde se dibuja la cabeza— también se la mueve; y
  // en el resto se marca el tramo de renderizado (o la región de bucle, con Ctrl o Cmd), que es lo que ya hacía.
  const distance=Math.abs(ev.clientX-rect.left-seconds(cursorRef.current)*zoom);
  if(distance<=PLAYHEAD_GRAB_PIXELS)return scrubFromRuler(ev,rect,false);
  if(ev.clientY-rect.top>=RULER_SCRUB_BAND)return scrubFromRuler(ev,rect);
  beginRegionDrag(ev,rect);
 }
 // Arrastrar la aguja con el puntero: el cursor sigue al puntero, con el ajuste magnético de la línea de tiempo.
 // `jump` distingue el clic —que coloca la aguja donde se pulsa— del agarre de la aguja, que la mueve solo al
 // arrastrar: así agarrarla a unos píxeles de la línea no la hace saltar.
 function scrubFromRuler(ev:{clientX:number},rect:{left:number},jump=true){const pointerView=timeline.current?.ownerDocument.defaultView??window;
  if(!p)return;
  const at=(clientX:number)=>snapTime(ticks(Math.max(0,clientX-rect.left)/zoom));
  if(jump)seek(at(ev.clientX),true);
  // Un gesto de arrastre llega con muchos más `pointermove` que fotogramas hay: se aglutina a uno por fotograma
  // y se fuerza el último al soltar, así la aguja termina donde quedó el puntero sin encolar repintados.
  const drag=frameThrottle<number>(clientX=>seek(at(clientX),true));
  const move=(event:PointerEvent)=>drag.push(event.clientX);
  const up=()=>{pointerView.removeEventListener('pointermove',move);drag.flush();};
  pointerView.addEventListener('pointermove',move);pointerView.addEventListener('pointerup',up,{once:true});
 }
 // La aguja también se agarra desde los carriles, no solo desde la regla: si el clic cae a menos de
 // `PLAYHEAD_GRAB_PIXELS` de la línea, el gesto es para moverla —igual que en la regla— y no para mover o
 // seleccionar el evento que hay debajo, ni para marcar el tramo en un hueco. Devuelve el rectángulo del
 // contenido (el origen de los tiempos) cuando el puntero está sobre la aguja.
 function playheadRect(ev:{clientX:number;currentTarget:EventTarget|null}){
  const content=(ev.currentTarget as HTMLElement|null)?.closest('.timeline-content') as HTMLElement|null;
  if(!content)return null;
  const rect=content.getBoundingClientRect();
  return Math.abs(ev.clientX-rect.left-seconds(cursorRef.current)*zoom)<=PLAYHEAD_GRAB_PIXELS?rect:null;
 }
 // El agarre desde un carril se hace en la **fase de captura**: así la aguja se lleva antes que el evento de
 // debajo, la envolvente o el hueco, y ninguno de ellos llega a empezar su gesto.
 function playheadGrab(ev:ReactPointerEvent){const pointerView=timeline.current?.ownerDocument.defaultView??window;
  if((ev.ctrlKey||ev.metaKey)&&(ev.target as HTMLElement).closest('.timeline-event'))return;
  if((ev.target as HTMLElement).closest(".transition-junction,.trim-handle,.fade-handle,.event-button"))return;
  if(ev.button!==0)return;
  const rect=playheadRect(ev);
  if(!rect)return;
  const fila=(ev.target as HTMLElement|null)?.closest?.('.timeline-event') as HTMLElement|null;
  const evento=fila?p?.events.find(x=>x.id===fila.getAttribute('data-event-id')):undefined;
  ev.stopPropagation();
  // Fuera de un clip la aguja se lleva como siempre. Sobre un clip se espera al primer movimiento: en horizontal
  // es la aguja (agarrarla encima del evento no lo mueve, como hasta ahora) y en vertical es el clip, que así
  // puede subir o bajar de pista —y crear una nueva si se lleva al límite— sin que la aguja se interponga.
  if(!evento){scrubFromRuler(ev,rect,false);return;}
  const x0=ev.clientX,y0=ev.clientY;
  const descartar=()=>pointerView.removeEventListener('pointermove',decidir);
  const decidir=(event:PointerEvent)=>{
   const dx=Math.abs(event.clientX-x0),dy=Math.abs(event.clientY-y0);
   if(dx<3&&dy<3)return;
   pointerView.removeEventListener('pointermove',decidir);
   pointerView.removeEventListener('pointerup',descartar);
   if(dx>dy)scrubFromRuler(ev,rect,false);
   else dragEvent(ev,evento,'move');
  };
  pointerView.addEventListener('pointermove',decidir);
  pointerView.addEventListener('pointerup',descartar,{once:true});
 }
 // Para el «clic para añadir un punto» de la envolvente, que va por `onClick`: si el clic cayó sobre la aguja,
 // el gesto era para moverla y no se añade nada.
 function playheadPress(ev:{clientX:number;currentTarget:EventTarget|null}){
  const rect=playheadRect(ev);
  if(!rect)return false;
  scrubFromRuler(ev,rect,false);
  return true;
 }
 // Mantener el clic en la aguja la desplaza a izquierda o derecha, respetando el ajuste magnético.
 function dragPlayhead(ev:ReactPointerEvent){const pointerView=timeline.current?.ownerDocument.defaultView??window;
  if(!p||ev.button!==0||rendering)return;
  ev.stopPropagation();ev.preventDefault();pause();setDraggingPlayhead(true);
  const content=ev.currentTarget.parentElement;if(!content)return;
  const rect=content.getBoundingClientRect();
  const at=(clientX:number)=>snapTime(ticks(Math.max(0,clientX-rect.left)/zoom));
  const drag=frameThrottle<number>(clientX=>seek(at(clientX)));
  const move=(event:PointerEvent)=>drag.push(event.clientX);
  const up=()=>{pointerView.removeEventListener('pointermove',move);pointerView.removeEventListener('pointerup',up);drag.flush();setDraggingPlayhead(false);};
  pointerView.addEventListener('pointermove',move);pointerView.addEventListener('pointerup',up,{once:true});
 }
// ---------------------------------------------------------------- redimensionar desde la vista previa
// El tamaño del medio del evento, para que la caja de la vista previa sea la del contenido y no la del
// fotograma (los títulos y los generadores ocupan el fotograma entero).
 function previewSource(event:Event){const media=pRef.current?.media.find(item=>item.id===event.mediaId);return media&&media.width&&media.height?{width:media.width,height:media.height}:null;}
 // Lo que se arrastra en la vista previa se guarda donde corresponde: con fotogramas clave, en la clave del
 // cursor; sin ellos, en la pose del evento. Si lo seleccionado es una pista, en la transformación de la pista.
 function beginPreviewDrag(){
  if(rendering)return;pause();previewUndo.current=pRef.current;
 }
 function endPreviewDrag(){
  const before=previewUndo.current;previewUndo.current=null;
  if(before&&before!==pRef.current)history.current.push(before);
 }
 function updatePreviewMask(mask:CropMask){
  const current=pRef.current;if(!current||rendering)return;
  const draft=clone(current),event=draft.events.find(item=>item.id===selected[0]);
  if(!event||event.locked)return;
  event.mask=mask;if(!previewUndo.current)history.current.push(current);replace(draft);
 }
 function updatePreviewPose(next:Transform,kind:'move'|'scale'='move'){
  const current=pRef.current;if(!current||rendering)return;
  const draft=clone(current);
  const event=draft.events.find(item=>item.id===selected[0]);
  const beforeEvent=current.events.find(item=>item.id===selected[0]);
  const from=beforeEvent?pose(beforeEvent,cursorRef.current):null;
  if(event){
   if(event.locked)return;
   if(event.keys.length){
    const local=Math.max(0,Math.min(event.duration,cursorRef.current-event.start));
    event.keys=upsertKey(event.keys,local,{...next,time:local});
   }else event.transform=next;
  }else{
   const track=draft.tracks.find(item=>item.id===trackId);if(!track)return;
   if(track.automationMode!=='off'&&(track.keys?.length||track.showAutomation)){const at=quantize(cursorRef.current,draft.fps);track.keys=upsertKey(track.keys??[],at,{...next,time:at});}
   else track.transform=next;
  }
  // Con varios elementos seleccionados, arrastrar el encuadre mueve todos con la misma diferencia; escalar o rotar
  // sigue afectando solo al principal (las asas son suyas).
  if(kind==='move'&&from&&selected.length>1)shiftEventsPosition(draft.events,selected.slice(1),next.x-from.x,next.y-from.y,cursorRef.current);
  if(!previewUndo.current)history.current.push(current);
  replace(draft);
 }
// ---------------------------------------------------------------- quitar bandas negras
// Lo que hace el script «Remove Letterboxing.cs» de VEGAS Pro 15 (encajar el contenido a la relación del
// proyecto) y, además, lo que ese script no mira: la banda negra incrustada en el propio archivo, detectada
// analizando los píxeles del medio. Sin selección se aplica a todos los eventos de vídeo, como el script.
 function letterboxTargets():Event[]{
  const current=pRef.current;if(!current)return[];
  const visual=(event:Event)=>event.kind==='video'||event.kind==='image';
  const chosen=current.events.filter(event=>selected.includes(event.id)&&visual(event));
  if(chosen.length)return chosen;
  return current.events.filter(visual);
 }
 // Los píxeles del fotograma del medio, para buscar la banda negra de verdad. Se lee de la imagen ya decodificada
 // (fotos) o del primer fotograma del vídeo; nunca se ejecuta nada del archivo, solo se miran sus píxeles.
 async function mediaPixels(media:Media):Promise<{data:Uint8ClampedArray;width:number;height:number}|null>{
  const runtime=library.current.items.get(media.id);if(!runtime)return null;
  const draw=(source:CanvasImageSource,width:number,height:number)=>{
   try{
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,width);canvas.height=Math.max(1,height);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return null;
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    return {data:ctx.getImageData(0,0,canvas.width,canvas.height).data,width:canvas.width,height:canvas.height};
   }catch{return null;}
  };
  if(runtime.image)return draw(runtime.image,runtime.image.width,runtime.image.height);
  if(runtime.canvas)try{
   const frame=await runtime.canvas.getCanvas(runtime.firstVideo);
   if(frame)return draw(frame.canvas,frame.canvas.width,frame.canvas.height);
  }catch{return null;}
  return null;
 }
 async function removeLetterboxing(mode:'detect'|'cover'|'fit'){
  const current=pRef.current;if(!current)return;
  const chosen=mode!=='detect'?current.events.filter(e=>selected.includes(e.id)&&(e.adjustmentLayer||e.kind==='video'||e.kind==='image')):[];
  const targets=chosen.length?chosen:letterboxTargets();
  if(!targets.length){setStatus('No hay eventos de vídeo a los que quitar las bandas.');return;}
  setBusy(true);
  try{
   const project={width:current.width,height:current.height};
   const notes:string[]=[];let changed=0;
   if(mode==='cover'||mode==='fit'){
    const ids=new Set(targets.filter(e=>!e.locked).map(e=>e.id));
    edit(d=>{for(const event of d.events)if(ids.has(event.id)){
     // Cover is the same switch as disabling Maintain aspect ratio; avoid a second zoom.
     event.maintainAspect=mode==='fit';
     event.stretchFill=false;
    }});
    setStatus(mode==='cover'
     ? `Contenido encajado en ${ids.size} evento(s). Mantener relación de aspecto: desactivado.`
     : `Contenido ajustado en ${ids.size} evento(s). Mantener relación de aspecto: activado.`);
    return;
   }
   const masks=new Map<string,CropMask>();
   for(const event of targets){
    const media=current.media.find(item=>item.id===event.mediaId);
    if(!media){notes.push(`«${event.name}»: sin medio que analizar`);continue;}
    const pixels=await mediaPixels(media);
    if(!pixels){notes.push(`«${event.name}»: no se pudieron leer los píxeles`);continue;}
    const bars=detectBars(pixels.data,pixels.width,pixels.height);
    if(!bars){notes.push(`«${event.name}»: sin bandas`);continue;}
    masks.set(event.id,barsToMask(bars));changed+=1;
    notes.push(`«${event.name}»: ${describeBars(bars)}`);
   }
   if(masks.size)edit(d=>{for(const [id,mask] of masks){const target=d.events.find(item=>item.id===id);if(target)target.mask=mask;}});
   setStatus(masks.size?`Bandas negras recortadas en ${masks.size} evento(s): ${notes.filter(note=>!note.endsWith('sin bandas')).join(' · ')}`:`No se encontraron bandas negras en ${targets.length} evento(s) de vídeo.`);
  }finally{setBusy(false);}
 }
 // ---------------------------------------------------------------- exportar los marcadores
 function openMarkerExport(){setDialog('markers');}
 function downloadMarkers(){
  const current=pRef.current;if(!current)return;
  const format=markerFormatById(markerFormat);
  const text=buildMarkerExport(current.markers,format.value,current.fps,current.timecodeFormat??'non-drop',endTime(current));
  const base=current.name.replace(/[\\/:*?"<>|]/g,'-').trim()||'proyecto';
  download(new Blob([text],{type:'text/plain;charset=utf-8'}),`${base}-${format.value==='srt'?'subtitulos':'capitulos'}.${format.extension}`);
  setStatus(`Exportados ${current.markers.length} marcador(es) como «${format.label}».`);
 }
 function updateEvent(change:Partial<Event>){edit(d=>{const e=d.events.find(e=>e.id===panelId);if(e){if(change.fadeIn!==undefined||change.fadeOut!==undefined)e.gainCurve=undefined;Object.assign(e,change);}});}
 function updateTrack(change:Partial<Track>){edit(d=>{const t=d.tracks.find(t=>t.id===panelId);if(!t)return;
 if(change.transform&&t.showAutomation&&t.automationMode!=='off'){
  const at=quantize(cursorRef.current,d.fps);t.keys=upsertKey(t.keys??[],at,{...change.transform,time:at});
  const {transform:ignored,...rest}=change;Object.assign(t,rest);
 }else Object.assign(t,change);
 });}
 function setTrackLevel(id:string,value:number){edit(d=>{const t=d.tracks.find(t=>t.id===id);if(!t)return;
  if(t.kind==='audio'){t.gain=value;return;}
  if(t.showAutomation&&t.automationMode!=='off'){const at=quantize(cursorRef.current,d.fps);t.keys=upsertKey(t.keys??[],at,{...trackPose(t,at),opacity:value,time:at});}
  else t.transform={...t.transform,opacity:value};
 });}
 function videoTrackMenu(id:string):WorkspaceMenuItem[]{
  const current=pRef.current,track=current?.tracks.find(t=>t.id===id);if(!current||!track||track.kind!=='video')return[];
  const patch=(change:Partial<Track>)=>edit(d=>Object.assign(d.tracks.find(t=>t.id===id)!,change));
  const open=(name:string)=>{setTrackId(id);setSelected([]);setDialog(name);};
  const index=current.tracks.findIndex(t=>t.id===id);
  return [
   {label:'Ignorar desenfoque de movimiento',checked:!!track.bypassMotionBlur,onSelect:()=>patch({bypassMotionBlur:!track.bypassMotionBlur})},
   {label:'Movimiento de pista',onSelect:()=>open('trackmotion')},
   {label:'Efectos de pista',onSelect:()=>open('trackeffects')},
   {label:'Mostrar controles de automatización',checked:!!track.showAutomation,onSelect:()=>patch({showAutomation:!track.showAutomation,height:track.showAutomation?track.height:Math.max(120,track.height)})},
   {label:'Configuración de automatización',items:[
    {label:'Desactivada',checked:track.automationMode==='off',onSelect:()=>patch({automationMode:'off'})},
    {label:'Leer',checked:track.automationMode!=='off',onSelect:()=>patch({automationMode:'read'})},
    {label:'Editar fotogramas clave…',onSelect:()=>open('trackmotion')},
    {label:'Escritura Touch / Latch',disabled:true,hint:'Grabación continua pendiente; puedes editar claves en el cursor.'},
   ]},
   {label:'Modo de composición',items:Object.entries(COMPOSITE_LABEL).map(([value,label])=>({label,checked:(track.composite??'normal')===value,onSelect:()=>patch({composite:value as NonNullable<Track['composite']>})}))},
   {label:'Crear primario de composición',disabled:!track.parentId,onSelect:()=>edit(d=>makePrimary(d,id))},
   {label:'Crear secundario de composición',disabled:index===0||current.tracks[index-1]?.kind!=='video',onSelect:()=>edit(d=>{makeChild(d,id);})},
   {separator:true},
   {label:'Minimizar',onSelect:()=>patch({height:28})},
   {label:'Maximizar',onSelect:()=>patch({height:220})},
   {separator:true},
   {label:'Editar conjunto de botones visibles…',onSelect:()=>open('trackbuttons')},
  ];
 }

 // Plantillas de proyecto (TikTok, Reels, Shorts, cine…): cambian el tamaño del fotograma, la velocidad y la
 // frecuencia de audio. No mueven lo que ya está montado; para reencuadrar está la ventana de recorte.
 function applyTemplate(id:string){
  const template=templateById(id);if(!template)return;
  edit(d=>{const next=applyProjectTemplate(d,id);d.width=next.width;d.height=next.height;d.fps=next.fps;d.sampleRate=next.sampleRate;});
  setStatus(`Plantilla «${template.name}»: ${describeFormat(applyProjectTemplate(pRef.current??newProject(),id))}. Los eventos no se han movido.`);
 }
 function moveTrack(id:string,direction:-1|1){
  const current=pRef.current;if(!current)return;
  const index=current.tracks.findIndex(t=>t.id===id);if(index<0)return;
  const track=current.tracks[index];
  let target=index+direction;
  while(target>=0&&target<current.tracks.length&&current.tracks[target].kind!==track.kind)target+=direction;
  if(target<0||target>=current.tracks.length){setStatus(`La pista «${track.name}» ya está en el extremo de su grupo (${track.kind==='video'?'vídeo':'audio'}).`);return;}
  pause();
  edit(d=>{[d.tracks[index],d.tracks[target]]=[d.tracks[target],d.tracks[index]];});
  setStatus(`Pista «${track.name}» movida a la posición ${target+1} de ${current.tracks.length}. Puedes deshacerlo con Ctrl/Cmd+Z.`);
 }
 // Reordenar arrastrando: la pista se coloca en la posición de la cabecera sobre la que se suelta, sin salir
 // de su grupo (las de vídeo entre las de vídeo y las de audio entre las de audio).
 function dragTrackOrder(ev:ReactPointerEvent,id:string){const pointerView=timeline.current?.ownerDocument.defaultView??window;
  const startY=ev.clientY;let moved=false;
  const headers=()=>Array.from((timeline.current?.ownerDocument??document).querySelectorAll<HTMLElement>('#track-headers .track-header'));
  const move=(event:PointerEvent)=>{
   if(!moved&&Math.abs(event.clientY-startY)<6)return;
   moved=true;
   const list=headers();if(!list.length)return;
   let index=list.findIndex(node=>{const rect=node.getBoundingClientRect();return event.clientY>=rect.top&&event.clientY<=rect.bottom;});
   if(index<0)index=event.clientY<list[0].getBoundingClientRect().top?0:list.length-1;
   trackDropRef.current=index;setTrackDropIndex(index);
  };
  const up=()=>{
   pointerView.removeEventListener('pointermove',move);pointerView.removeEventListener('pointerup',up);
   const target=trackDropRef.current;trackDropRef.current=null;setTrackDropIndex(null);
   if(moved&&target!==null)reorderTrack(id,target);
  };
  pointerView.addEventListener('pointermove',move);pointerView.addEventListener('pointerup',up,{once:true});
 }
 function reorderTrack(id:string,index:number){
  const current=pRef.current;if(!current)return;
  const from=current.tracks.findIndex(t=>t.id===id);if(from<0)return;
  const track=current.tracks[from];
  const remaining=current.tracks.filter((_,position)=>position!==from);
  const sameKind=remaining.map((item,position)=>({kind:item.kind,position})).filter(entry=>entry.kind===track.kind);
  // El rango admite el hueco justo después del último hermano del mismo grupo, para poder bajar una pista.
  const first=sameKind.length?sameKind[0].position:from;
  const last=sameKind.length?sameKind[sameKind.length-1].position:from;
  const to=Math.max(first,Math.min(last+1,index));
  if(to===from)return;
  pause();
  edit(d=>{const [moved]=d.tracks.splice(from,1);d.tracks.splice(to,0,moved);});
  setStatus(`Pista «${track.name}» movida a la posición ${to+1} de ${current.tracks.length}. Puedes deshacerlo con Ctrl/Cmd+Z.`);
 }
 // Eliminar una pista se lleva sus eventos. Queda en el historial, así que Ctrl/Cmd+Z lo restaura.
 function removeTrack(id:string){const current=pRef.current;if(!current)return;const track=current.tracks.find(t=>t.id===id);if(!track)return;const count=current.events.filter(e=>e.trackId===id).length;pause();edit(d=>{d.events=d.events.filter(e=>e.trackId!==id);d.tracks=d.tracks.filter(t=>t.id!==id);});setSelected([]);setTrackId(null);setStatus(`Pista «${track.name}» eliminada${count?` con sus ${count} evento(s)`:''}. Puedes deshacerlo con Ctrl/Cmd+Z.`);}
 // ------------------------------------------------------------------ clic derecho del editor
 // El menú del navegador no sabe nada del proyecto, así que dentro del editor el clic derecho abre el menú que
 // corresponde a la zona donde está el puntero: un evento, la cabecera de una pista, su carril, la regla, un
 // hueco de la línea de tiempo, un medio del panel o el monitor. Las zonas que ya atienden el clic derecho por
 // su cuenta (marcador, tramo, región de bucle) lo marcan con `defaultPrevented` y aquí no se toca nada.
 function createTimelineTrack(kind:'video'|'text'|'audio'){
  const name=kind==='text'?'Texto':kind==='video'?'Vídeo':'Audio';
  edit(d=>{const track=newTrack(kind==='audio'?'audio':'video',name);if(kind==='audio')(track.kind==='audio'?d.tracks.push(track):d.tracks.unshift(track));else d.tracks.unshift(track);setTrackId(track.id);trackIdRef.current=track.id;setSelected([]);});
  setStatus(`Pista de ${name.toLowerCase()} creada. Puedes deshacer con Ctrl/Cmd+Z.`);
 }
 function createTrackMenuItems():WorkspaceMenuItem[]{return [
  {label:'Crear nueva pista de vídeo',onSelect:()=>createTimelineTrack('video')},
  {label:'Crear nueva pista de texto',onSelect:()=>createTimelineTrack('text')},
  {label:'Crear nueva pista de audio',onSelect:()=>createTimelineTrack('audio')},
 ];}
 function openContextMenu(event:React.MouseEvent,items:WorkspaceMenuItem[],title?:string){
  event.preventDefault();event.stopPropagation();
  if((event.target as HTMLElement).closest('.timeline-section')){items=[...createTrackMenuItems(),{separator:true},...items.filter(item=>!item.label?.startsWith('Crear nueva pista de '))];}
  setContextMenu({x:event.clientX,y:event.clientY,title,items:items.filter((item,index)=>item.separator?index>0&&index<items.length-1:true)});
 }
 function workspaceContextMenu(event:React.MouseEvent){
  if(event.defaultPrevented)return;                       // ya lo atendió la zona (marcador, tramo, bucle)
  const target=event.target as HTMLElement;
  const current=pRef.current;if(!current)return;
  const clip=target.closest('.timeline-event') as HTMLElement|null;
  if(clip){
   const id=clip.dataset.eventId;const e=current.events.find(item=>item.id===id);
   if(e){
    setSelected(ids=>ids.includes(e.id)?ids:[e.id]);
    openContextMenu(event,eventMenuItems(current,e),e.name);
    return;
   }
  }
  const header=target.closest('.track-header') as HTMLElement|null;
  if(header){const id=header.dataset.track;if(id){openContextMenu(event,trackMenuItems(id),`Pista ${current.tracks.find(t=>t.id===id)?.name??''}`);return;}}
  const lane=target.closest('.track-lane') as HTMLElement|null;
  if(lane){const id=lane.dataset.track;if(id){setTrackId(id);openContextMenu(event,[
   {label:'Propiedades de la pista…',hint:'Pan/Crop de la pista',onSelect:()=>{setTrackId(id);setDialog('track');}},
   {label:'Movimiento de pista…',onSelect:()=>{setTrackId(id);setDialog('trackmotion');}},
   ...trackMenuItems(id).filter(item=>item.label!=='Propiedades de la pista…'),
   {separator:true},
   {label:'Marcador en el cursor',hint:'M',onSelect:marker},
   {label:'Pegar aquí',disabled:!clipboard.current.length,onSelect:()=>paste()},
  ],`Carril de ${current.tracks.find(t=>t.id===id)?.name??''}`);return;}}
  const ruler=target.closest('.ruler');
  if(ruler){openContextMenu(event,[
   {label:'Marcar el inicio del tramo aquí',hint:'[',onSelect:markRangeStart},
   {label:'Marcar el fin del tramo aquí',hint:']',onSelect:markRangeEnd},
   {label:'Quitar el tramo',disabled:!current.region,onSelect:clearRange},
   {separator:true},
   {label:'Marcar el inicio del bucle aquí',hint:'L',onSelect:markLoopStart},
   {label:'Marcar el fin del bucle aquí',hint:shortcutLabel('loopEnd'),onSelect:markLoopEnd},
   {label:'Bucle desde el tramo',disabled:!current.region,onSelect:loopFromRegion},
   {label:'Repetir la región de bucle',checked:loop,onSelect:toggleLoop,disabled:!current.loopRegion},
   {label:'Quitar la región de bucle',disabled:!current.loopRegion,onSelect:clearLoop},
   {separator:true},
   {label:'Marcador en el cursor',hint:'M',onSelect:marker},
   {label:'Exportar los marcadores…',disabled:!current.markers.length,onSelect:openMarkerExport},
   {label:'Ir al inicio',hint:'Inicio',onSelect:()=>seek(0)},
  ],'Regla de la línea de tiempo');return;}
  const media=target.closest('.media-item') as HTMLElement|null;
  if(media){const id=media.dataset.mediaId;const m=current.media.find(item=>item.id===id);if(m){setMediaSelected(m.id);openContextMenu(event,[
   {label:'Insertar en el cursor',hint:'doble clic',onSelect:()=>insertMedia(m)},
   {label:'Abrir en el trimmer…',onSelect:()=>{setMediaSelected(m.id);setDialog('trimmer');}},
   {label:'Revincular con un archivo…',onSelect:()=>{setRelinkId(m.id);relinkInput.current?.click();}},
   {label:'Eliminar del proyecto',hint:'Supr',disabled:busy||rendering,onSelect:()=>deleteProjectMedia(m.id)},
   {separator:true},
   {label:m.sourcePath?`Origen: ${m.sourcePath}`:'Sin ruta de origen',disabled:true},
  ],m.name);return;}}
  if(target.closest('.monitor')){openContextMenu(event,[
   {label:'Propiedades del proyecto…',onSelect:()=>setDialog('project')},
   {label:'Reproducir o pausar',hint:'Espacio',onSelect:transport},
   {label:'Ir al inicio',onSelect:()=>seek(0)},
   {label:'Ir al final',onSelect:()=>seek(endTime(current))},
   {separator:true},
   {label:'Renderizar como…',onSelect:openExport},
  ],'Vista previa de vídeo');return;}
  // Cualquier otro punto del editor (hueco de la línea de tiempo, paneles, barras): menú del proyecto.
  openContextMenu(event,[
   {label:'Pegar en el cursor',hint:shortcutLabel('paste'),disabled:!clipboard.current.length,onSelect:()=>paste()},
   {label:'Dividir en el cursor',hint:'S',onSelect:doSplit},
   {separator:true},
   ...createTrackMenuItems(),
   {label:'Marcador en el cursor',hint:'M',onSelect:marker},
   {separator:true},
   {label:'Ajuste magnético',checked:snap,onSelect:()=>setSnap(!snap)},
   {label:'Propiedades del proyecto…',onSelect:()=>setDialog('project')},
   {label:'Funciones y atajos…',onSelect:()=>setDialog('help')},
  ],'Sinaloa Pro');
 }
 // ------------------------------------------------ atributos del evento: copiar y pegar
 // Es el «Copiar/Pegar atributos de evento» de VEGAS: se copian el aspecto y los ajustes (efectos, plantilla
 // de texto, encuadre y recorte, generador, color, fundidos, transición, velocidad y audio), nunca el material
 // ni los tiempos. Al pegar se pueden elegir los grupos.
 function copyEventAttributes(id:string,groups?:AttributeGroupId[]){
  const current=pRef.current;if(!current)return;
  const event=current.events.find(item=>item.id===id);if(!event)return;
  const copied=copyAttributes(event,groups);
  setCopiedAttributes(copied);
  if(!attributeCount(copied)){setStatus(`«${event.name}» no tiene efectos ni estilo que copiar.`);return;}
  setStatus(`Atributos copiados de «${event.name}»: ${describeAttributes(copied)}.`);
 }
 function pasteEventAttributes(id:string,groups:AttributeGroupId[]){
  const current=pRef.current;if(!current||!copiedAttributes||!groups.length)return;
  const event=current.events.find(item=>item.id===id);if(!event)return;
  edit(d=>{const index=d.events.findIndex(item=>item.id===id);if(index<0)return;d.events[index]=pasteAttributes(d.events[index],copiedAttributes!,groups);});
  setStatus(`Atributos pegados en «${event.name}»: ${groups.map(group=>groupById(group)?.label??group).join(', ')}.`);
 }
 function openAttributeDialog(id:string){
  const current=pRef.current;if(!current||!copiedAttributes)return;
  const event=current.events.find(item=>item.id===id);if(!event)return;
  const groups=pasteableGroups(copiedAttributes,event.kind);
  if(!groups.length){setStatus(`Lo copiado de «${copiedAttributes.from}» no se puede pegar en «${event.name}».`);return;}
  setSelected([id]);setAttributeTarget({id,groups});setDialog('attributes');
 }
 // Mayús+C copia atributos y Mayús+V los pega; evita los atajos de herramientas del navegador.
 function copySelectedAttributes(){const id=selected[0];if(id)copyEventAttributes(id);else setStatus('Selecciona un evento para copiar sus efectos y su estilo.');}
 // «Pegar atributos de evento» con varios eventos seleccionados: se pega en todos los que admitan lo copiado, en
 // una sola operación (un único paso de deshacer) y diciendo cuántos quedaron fuera.
 function pasteAttributesInto(ids:string[]){
  const current=pRef.current;if(!current||!copiedAttributes)return;
  const eventos=[...new Set(ids)].map(id=>current.events.find(item=>item.id===id)).filter((item): item is Event=>Boolean(item));
  if(!eventos.length)return;
  const destinos=eventos.map(evento=>({evento,grupos:pasteableGroups(copiedAttributes,evento.kind)})).filter(item=>item.grupos.length);
  if(!destinos.length){setStatus(`Lo copiado de «${copiedAttributes.from}» no se puede pegar en los eventos seleccionados.`);return;}
  edit(d=>{for(const {evento,grupos} of destinos){const indice=d.events.findIndex(item=>item.id===evento.id);if(indice>=0)d.events[indice]=pasteAttributes(d.events[indice],copiedAttributes!,grupos);}});
  const grupos=[...new Set(destinos.flatMap(item=>item.grupos))].map(group=>groupById(group)?.label??group).join(', ');
  const fuera=eventos.length-destinos.length;
  setStatus(destinos.length===1
   ?`Atributos pegados en «${destinos[0].evento.name}»: ${grupos}.`
   :`Atributos pegados en ${destinos.length} eventos (${grupos})${fuera?`; ${fuera} no admitían lo copiado`:''}.`);
 }
 function pasteSelectedAttributes(){
  if(!selected.length)return;
  if(!copiedAttributes){setStatus('No hay atributos copiados: usa «Copiar los efectos y el estilo» en el menú del clic derecho.');return;}
  pasteAttributesInto(selected);
 }
 // ------------------------------------------- menú del evento (réplica del de VEGAS Pro 15)
 // La lista, el orden y los separadores son los de los recursos POPUP_IDX_VIDEO_SURFACE (evento de vídeo) y
 // POPUP_IDX_AUDIO_EVENT (evento de audio) de vegas150.exe en español.
 // Las entradas cuyo equivalente no existe en este motor salen desactivadas y lo dicen en su pista, en lugar de
 // aparentar que hacen algo.
 function openEventDialog(id:string){setSelected([id]);setDialog('event');}
 // «Cancelar» de la ventana de Propiedades: el evento vuelve a como estaba al abrirla.
 function cancelEventDialog(){
  voiceAbort.current?.abort();
  const snapshot=eventSnapshot.current;eventSnapshot.current=null;
  if(snapshot)edit(d=>{for(const saved of snapshot.events){const index=d.events.findIndex(item=>item.id===saved.id);if(index>=0)d.events[index]=clone(saved);}});
  setDialog('');
  setStatus(snapshot?`Cambios descartados: ${snapshot.events.length} evento(s) vuelven a como estaban al abrir la ventana.`:'Ventana cerrada.');
 }
 function selectEventMedia(e:Event){
  if(!e.mediaId)return;
  setTab('media');setFilter('all');setMediaSelected(e.mediaId);
  setStatus(`«${e.name}» seleccionado en la lista de medios del proyecto.`);
 }
 function selectToEnd(e:Event){
  const current=pRef.current;if(!current)return;
  const ids=current.events.filter(item=>item.trackId===e.trackId&&item.start>=e.start).map(item=>item.id);
  setSelected(ids);
  setStatus(`Seleccionados ${ids.length} evento(s) de la pista desde «${e.name}» hasta el final.`);
 }
 // Interruptores del evento («Modificadores»). Se aplican a los eventos enlazados del mismo grupo.
 function setSwitch(e:Event,key:'muted'|'locked'|'loop'|'maintainAspect'|'reduceFlicker'|'conform'|'reversed'|'invertPhase',value:boolean){
  const ids=linkedIds(pRef.current??newProject(),[e.id]);
  edit(d=>{for(const event of d.events)if(ids.includes(event.id))event[key]=value;});
  const labels:Record<string,string>={muted:'Silencio',locked:'Bloqueo',loop:'Bucle',maintainAspect:'Mantener relación de aspecto',reduceFlicker:'Reducir parpadeo de entrelazado',conform:'Ajustarse a la velocidad de fotogramas del proyecto',reversed:'Invertir',invertPhase:'Invertir fase'};
  setStatus(`«${e.name}»: ${labels[key]} ${value?'activado':'desactivado'}.${value&&key==='locked'?' El evento queda bloqueado: no se moverá ni se recortará hasta desmarcarlo.':''}`);
 }
 function setResample(e:Event,mode:ResampleMode){
  const ids=linkedIds(pRef.current??newProject(),[e.id]);
  edit(d=>{for(const event of d.events)if(ids.includes(event.id))event.resample=mode;});
  setStatus(`«${e.name}»: ${RESAMPLE_LABEL[mode]}.`);
 }
 // «Normalizar» de un evento de audio: sube su ganancia hasta que el pico del material llegue a 0 dBFS.
 function normalizeEventAudio(e:Event){
  const current=pRef.current;if(!current)return;
  const media=current.media.find(item=>item.id===e.mediaId);
  const peak=Math.max(0,...(media?.peaks??[]));
  if(!peak){setStatus(`«${e.name}»: todavía no hay picos calculados para normalizar.`);return;}
  const gain=Math.min(2,1/peak);
  edit(d=>{const event=d.events.find(item=>item.id===e.id);if(event)event.gain=gain;});
  setStatus(`«${e.name}» normalizado: ganancia ${gain.toFixed(3)} (pico del material ${(20*Math.log10(Math.max(1e-6,peak))).toFixed(1)} dBFS → 0 dBFS).`);
 }
 // «Congelar fotograma en el cursor» de VEGAS: crea un evento nuevo con la imagen del fotograma actual. Aquí el
 // fotograma se copia del monitor compuesto a un PNG y entra en la lista de medios como imagen fija de 10 s
 // (la duración predeterminada de imagen fija de VEGAS).
 async function captureFrame(){
  const current=pRef.current;
  if(!current||captureFrameLock.current||rendering)return;
  captureFrameLock.current=true;setCapturingFrame(true);
  const at=quantize(cursorRef.current,current.fps);
  const snapshot=clone(current);
  const surface=document.createElement('canvas');
  surface.width=snapshot.width;surface.height=snapshot.height;
  try{
   setStatus('Preparando captura de fotograma…');
   await compose(surface,snapshot,library.current,at);
   const blob=await new Promise<Blob>((resolve,reject)=>surface.toBlob(value=>value?resolve(value):reject(new Error('No se pudo codificar el fotograma como PNG.')),'image/png'));
   const name=`${snapshot.name.replace(/[<>:"/\\|?*]/g,'_') || 'Proyecto'} - Fotograma ${Math.floor(at/frameTicks(snapshot.fps))}.png`;
   download(blob,name);
   setStatus(`Captura PNG preparada: ${snapshot.width} × ${snapshot.height}, fotograma ${Math.floor(at/frameTicks(snapshot.fps))}.`);
  }catch(error){report(error);}finally{
   surface.width=surface.height=0;
   captureFrameLock.current=false;setCapturingFrame(false);
  }
 }
 async function freezeFrame(){
  const current=pRef.current;const surface=canvas.current;
  if(!current||!surface)return;
  try{
   setBusy(true);
   const blob=await new Promise<Blob|null>(resolve=>surface.toBlob(value=>resolve(value),'image/png'));
   if(!blob){setStatus('No se pudo copiar el fotograma: el lienzo de la vista previa está vacío.');return;}
   const name=`Fotograma ${tc(cursor)}.png`;
   const media=await library.current.import(new File([blob],name,{type:'image/png'}));
   const at=quantize(cursor,current.fps);
   edit(d=>{
    d.media.push(media);
    const id=d.events.find(item=>item.id===selected[0])?.trackId;
    let track=d.tracks.find(item=>item.id===id&&item.kind==='video')??d.tracks.find(item=>item.kind==='video');
    if(!track){track=newTrack('video');(track.kind==='audio'?d.tracks.push(track):d.tracks.unshift(track));}
    const event={...newEvent(track.id,'image',at,ticks(10)),name,mediaId:media.id};
    d.events.push(event);setSelected([event.id]);
   });
   setStatus(`Fotograma congelado en ${tc(at)}: «${name}» (10 s) añadido a la línea de tiempo y a los medios del proyecto.`);
  }catch(e){report(e);}finally{setBusy(false);}
 }
 function setChannels(e:Event,channel:'both'|'left'|'right'|'combine'|'swap'){
  edit(d=>{const event=d.events.find(item=>item.id===e.id);if(event)event.channel=channel;});
  const labels:Record<string,string>={both:'Ambos',left:'Sólo izquierdo',right:'Sólo derecho',combine:'Combinar',swap:'Intercambiar'};
  setStatus(`«${e.name}» · canales: ${labels[channel]}.`);
 }
 // «Sincronizar ▸» : empareja los eventos seleccionados que comparten material con el del ancla.
 function applySync(e:Event,mode:'move'|'slip'){
  const current=pRef.current;if(!current)return;
  const ids=vincs(current,selected.includes(e.id)?selected:[e.id]);
  const changed=syncEvents(current,ids,e.id,mode);
  if(!changed.length){setStatus('No hay otros eventos seleccionados con el mismo material que sincronizar.');return;}
  edit(()=>{});
  setStatus(`${changed.length} evento(s) sincronizado(s) por ${mode==='move'?'desplazamiento':'deslizamiento'} con «${e.name}».`);
 }
 // «Recortar» (Mayús+T) de VEGAS: recorta los eventos seleccionados a los bordes del tramo.
 function trimToRange(){
  const current=pRef.current;if(!current)return;
  if(!current.region){setStatus('«Recortar» (Mayús+T) recorta los eventos al tramo: marca antes un tramo en la regla de la línea de tiempo.');return;}
  const locked=lockedIds(current);
  const targets=vincs(current,selected).filter(id=>!locked.has(id));
  if(!targets.length){setStatus('Los eventos seleccionados están bloqueados: desmarca «Bloqueo» para recortarlos.');return;}
  const region=current.region;
  edit(d=>{for(const id of targets){const before=d.events.find(item=>item.id===id);if(!before)continue;
   const left=region.start-before.start;if(left>0)trim(d,id,'left',left,'off');
   const now=d.events.find(item=>item.id===id);if(!now)continue;
   const tail=region.end-(now.start+now.duration);if(tail<0)trim(d,id,'right',tail,'off');}});
  setStatus(`Eventos recortados al tramo ${tc(region.start)} → ${tc(region.end)}: ${targets.length} evento(s).`);
 }
 // Submenú «Modificadores»: los mismos interruptores que VEGAS, con marca los que están activos.
 function switchItems(e:Event):WorkspaceMenuItem[]{
  const item=(key:'muted'|'locked'|'loop'|'maintainAspect'|'reduceFlicker'|'conform'|'invertPhase',label:string):WorkspaceMenuItem=>({label,checked:key==='maintainAspect'?(e.maintainAspect??true):Boolean(e[key]),onSelect:()=>setSwitch(e,key,!(key==='maintainAspect'?(e.maintainAspect??true):Boolean(e[key])))});
  const mode=(value:ResampleMode):WorkspaceMenuItem=>({label:RESAMPLE_LABEL[value],checked:(e.resample??'project')===value,onSelect:()=>setResample(e,value)});
  return e.kind==='audio'
   ?[item('muted','Silencio'),item('locked','Bloqueo'),item('loop','Bucle'),item('invertPhase','Invertir fase')]
   :[item('muted','Silencio'),item('locked','Bloqueo'),item('loop','Bucle'),item('maintainAspect','Mantener relación de aspecto'),item('reduceFlicker','Reducir parpadeo de entrelazado'),{separator:true},mode('project'),mode('force'),mode('off')];
 }
 function envelopeItems(e:Event):WorkspaceMenuItem[]{
  const sensitivity:WorkspaceMenuItem={label:'Sensibilidad',disabled:true,hint:'Este motor no ajusta la sensibilidad de la envolvente'};
  return e.kind==='audio'
   ?[{label:'Volumen',checked:envelopeMode==='volume',onSelect:()=>{setEnvelopeMode('volume');setStatus('Envolvente de volumen: se dibuja sobre el carril. En esta versión la envolvente es de la pista, no del evento.');}},
     {label:'Panoramización',checked:envelopeMode==='pan',onSelect:()=>{setEnvelopeMode('pan');setStatus('Envolvente de panoramización: se dibuja sobre el carril (de la pista, no del evento).');}},
     {label:'Envolventes de automatización de efectos',disabled:true,hint:'Cada efecto se ajusta en su propia ventana'},
     sensitivity]
   :[{label:'Nivel compuesto',disabled:true,hint:'Este motor solo tiene envolventes en las pistas de audio'},
     {label:'Desvanecimiento a color',disabled:true,hint:'Se ajusta con los fundidos de entrada y salida'},
     sensitivity];
 }
 function groupItems(e:Event):WorkspaceMenuItem[]{
  const current=pRef.current;if(!current)return[];
  const ids=vincs(current,[e.id]);
  return [
   {label:'Crear nuevo',disabled:!!e.group,onSelect:()=>group()},
   {label:'Eliminar de',items:[
    {label:'Borrar',disabled:!e.group,onSelect:()=>group(true)},
    {label:'Seleccionar todo',disabled:ids.length<2,onSelect:()=>{setSelected(ids);setStatus(`Grupo de «${e.name}»: ${ids.length} eventos seleccionados.`);}},
    {label:'Cortar todo',disabled:ids.length<2,onSelect:()=>{setSelected(ids);copyIds(ids,true);}},
    {label:'Copiar todo',disabled:ids.length<2,onSelect:()=>{setSelected(ids);copyIds(ids);}},
    {label:'Eliminar todo',disabled:ids.length<2,onSelect:()=>{edit(d=>removeEvents(d,ids,ripple));setSelected([]);}},
   ]},
  ];
 }
 function openMerge(ids:string[]){
  const current=pRef.current;if(!current||rendering||busy)return;
  try{const plan=mergeVideoPlan(current,ids);setMergeIds(plan.ids);setMergeName('Vídeo unido');setMergeError('');setProgress(null);pause();}catch(error){report(error);}
 }
 async function mergeSelectedVideo(){
  const original=pRef.current;if(!original||!mergeIds||mergeBusy.current||rendering)return;
  mergeBusy.current=true;setRendering(true);setMergeError('');pause();
  const controller=new AbortController();abort.current=controller;
  setProgress({done:0,total:0,rate:0,elapsedMs:0,etaMs:0,stage:'preparando',bytes:0});
  try{
   const plan=mergeVideoPlan(original,mergeIds);
   const support=await capabilities(original.width,original.height,original.sampleRate);
   // Prefer VP9 for an intermediate editing file: it preserves canvas color metadata reliably.
   const format=support.webm?'webm':support.mp4?'mp4':null;
   if(!format)throw new Error('No hay un codificador de vídeo disponible.');
   const result=await renderProject(plan.snapshot,library.current,{width:original.width,height:original.height,fps:original.fps,format,quality:'high',scope:'range',start:plan.start,end:plan.end,includeVideo:true,includeAudio:plan.hasAudio,bitrateMbps:null},controller.signal,setProgress);
   if(controller.signal.aborted)throw new Error('Unión cancelada.');
   if(!result.blob)throw new Error('No se generó el vídeo unido.');
   const file=new File([result.blob],renderFileName(mergeName.trim()||'Vídeo unido',format),{type:result.blob.type});
   const media=await library.current.import(file);
   if(plan.hasAudio&&!library.current.items.get(media.id)?.pcm)throw new Error('No hay memoria suficiente para preparar el audio unido. Los originales se conservan.');
   await storeFile(media.id,file);
   if(controller.signal.aborted)throw new Error('Unión cancelada.');
   if(pRef.current!==original)throw new Error('El proyecto cambió durante la unión. No se reemplazó la selección.');
   if(controller.signal.aborted||pRef.current!==original)throw new Error('La unión no se aplicó; los originales siguen intactos.');
   const merged=replaceWithMergedVideo(original,plan,media);
   history.current.push(original);replace(merged.project);setSelected([merged.videoId]);setMediaSelected(media.id);setTab('media');setMergeIds(null);
   setStatus('Vídeo unido creado. Panoramización y recorte ahora afecta a todo el conjunto. Puedes deshacer con Ctrl/Comando+Z.');
  }catch(error){setMergeError(controller.signal.aborted?'Unión cancelada. Los originales siguen intactos.':error instanceof Error?error.message:String(error));}
  finally{setRendering(false);mergeBusy.current=false;abort.current=null;}
 }
 function eventMenuItems(current:Project,e:Event):WorkspaceMenuItem[]{
  const pasteable=pasteableGroups(copiedAttributes,e.kind);
  const isLocked=lockedIds(current).has(e.id);
  const media=current.media.find(item=>item.id===e.mediaId);
  return [
   {label:'Abrir en recortadora',disabled:!media,hint:media?'':'El evento no tiene medio',onSelect:()=>{setSelected([e.id]);setDialog('trimmer');}},
   {label:'Seleccionar en lista de medios del proyecto',disabled:!media,onSelect:()=>selectEventMedia(e)},
   ...(e.kind==='audio'
    ?[{label:'Abrir medios principales en recortadora',disabled:!media,onSelect:()=>{setSelected([e.id]);setDialog('trimmer');}} as WorkspaceMenuItem,
      {label:'Transcribir este audio (Groq)…',onSelect:()=>{setSelected([e.id]);setSubtitleScope('selection');setDialog('subtitles');}},
      {label:'Abrir en editor de audio',disabled:true,hint:'Este editor no abre programas externos'},
      {label:'Abrir copia en editor de audio',disabled:true,hint:'Este editor no abre programas externos'},
      {label:'Editar proyecto de origen',disabled:true,hint:'Este editor no abre programas externos'},
      {label:'Efectos de evento de audio...',onSelect:()=>{setSelected([e.id]);setDialog('effects');}},
      {label:'Aplicar efectos de evento de tiempo no real...',disabled:true,hint:'Este motor procesa en tiempo real'},
     ]
    :[{label:'Editar medios generados...',disabled:!(e.kind==='text'||e.kind==='color'),hint:e.kind==='text'||e.kind==='color'?'':'El evento no es un medio generado',onSelect:()=>{setSelected([e.id]);pause();setDialog(e.kind==='text'?'titles':e.adjustmentLayer?'event':'generator');}},
      {label:'Transcribir su audio (Groq)…',disabled:!media?.hasAudio,hint:media?.hasAudio?'':'El medio no tiene sonido',onSelect:()=>{setSelected([e.id]);setSubtitleScope('selection');setDialog('subtitles');}},
      {label:'Efectos de medios...',onSelect:()=>{setSelected([e.id]);setDialog('effects');}},
      {label:'Panoramización/recorte de evento de vídeo...',onSelect:()=>{setSelected([e.id]);setDialog('pancrop');}},
      {label:'Efectos de evento de vídeo...',onSelect:()=>{setSelected([e.id]);setDialog('effects');}},
     ]),
   {separator:true},
   {label:'Cortar',hint:shortcutLabel('cut'),disabled:isLocked,onSelect:()=>{setSelected([e.id]);copyIds([e.id],true);}},
   {label:'Copiar',hint:shortcutLabel('copy'),onSelect:()=>{setSelected([e.id]);copyIds([e.id]);}},
   {label:'Copiar los efectos y el estilo',hint:shortcutLabel('copyAttributes'),onSelect:()=>copyEventAttributes(e.id)},
      {label:selected.includes(e.id)&&selected.length>1?`Pegar atributos de evento en ${selected.length} eventos`:'Pegar atributos de evento',hint:shortcutLabel('pasteAttributes'),disabled:!pasteable.length,onSelect:()=>pasteAttributesInto(selected.includes(e.id)?selected:[e.id])},
   {label:'Pegado selectivo de atributos de evento',disabled:!pasteable.length,onSelect:()=>openAttributeDialog(e.id)},
   {separator:true},
   {label:'Eliminar',hint:'Supr',disabled:isLocked,onSelect:()=>{edit(d=>removeEvents(d,[e.id],ripple));setSelected([]);}},
   {label:'Recortar',hint:shortcutLabel('trim'),disabled:isLocked||!current.region,onSelect:trimToRange},
   {label:'Recortar principio',hint:shortcutLabel('rippleLeft'),disabled:isLocked,onSelect:()=>rippleTrimIds([e.id],'left')},
   {label:'Recortar final',hint:shortcutLabel('rippleRight'),disabled:isLocked,onSelect:()=>rippleTrimIds([e.id],'right')},
   {label:'Dividir',hint:'S',disabled:isLocked,onSelect:()=>splitAt([e.id])},
   {separator:true},
   {label:'Crear subclip',disabled:true,hint:'Esta versión no tiene subclips: duplica el evento con «Copiar» y «Pegar»'},
   {label:'Invertir',onSelect:()=>{edit(d=>toggleReverse(d,linkedIds(d,[e.id])));setStatus(`«${e.name}»: material ${e.reversed?'hacia delante':'al revés'}.`);}},
   {separator:true},
   {label:'Seleccionar eventos hasta el final',hint:'Z',onSelect:()=>selectToEnd(e)},
   {separator:true},
   {label:'Insertar/eliminar envolvente',items:envelopeItems(e)},
   {label:'Congelar fotograma en el cursor',hint:'Freeze Frame at Cursor',onSelect:()=>{setSelected([e.id]);void freezeFrame();}},
   {label:'Progreso de transición',items:[
    {label:'Suave',disabled:true,hint:'La transición dura lo que su fundido de entrada'},
    {label:'Lineal',disabled:true,hint:'La transición dura lo que su fundido de entrada'},
    {label:'Brusco',disabled:true,hint:'La transición dura lo que su fundido de entrada'},
   ]},
   {label:'Modificadores',items:switchItems(e)},
   {label:'Toma',items:[
    {label:'Cambiar nombre de elemento activo',disabled:true,hint:'Esta versión no tiene varias tomas por evento'},
    {label:'Seleccionar elemento activo...',disabled:true,hint:'Esta versión no tiene varias tomas por evento'},
    {label:'Toma siguiente',disabled:true,hint:'Esta versión no tiene varias tomas por evento'},
    {label:'Toma anterior',disabled:true,hint:'Esta versión no tiene varias tomas por evento'},
    {label:'Eliminar elemento activo',disabled:true,hint:'Esta versión no tiene varias tomas por evento'},
   ]},
   {label:'Unir en un solo vídeo…',disabled:rendering||busy||!(selected.includes(e.id)&&selected.length>1),onSelect:()=>openMerge(selected.includes(e.id)?selected:[e.id])},
   {label:'Grupo',items:groupItems(e)},
   ...(e.kind==='audio'
    ?[{label:'Corriente',items:[{label:'Corriente 1',checked:true,onSelect:()=>setStatus(`«${e.name}»: el material tiene una sola corriente en esta versión.`)}]} as WorkspaceMenuItem,
      {label:'Canales',hint:'H',items:[
       {label:'Ambos',checked:(e.channel??'both')==='both',onSelect:()=>setChannels(e,'both')},
       {label:'Sólo izquierdo',checked:e.channel==='left',onSelect:()=>setChannels(e,'left')},
       {label:'Sólo derecho',checked:e.channel==='right',onSelect:()=>setChannels(e,'right')},
       {label:'Combinar',checked:e.channel==='combine',onSelect:()=>setChannels(e,'combine')},
       {label:'Intercambiar',checked:e.channel==='swap',onSelect:()=>setChannels(e,'swap')},
      ]},
      {label:'Normalizar',onSelect:()=>normalizeEventAudio(e)},
     ]
    :[]),
   {label:'Sincronizar',items:[
    {label:'Por desplazamiento',onSelect:()=>applySync(e,'move')},
    {label:'Por deslizamiento',onSelect:()=>applySync(e,'slip')},
    {label:'Crear enlace sinc con eventos seleccionados',disabled:true,hint:'Esta versión no guarda enlaces sinc'},
    {label:'Eliminar enlace sinc desde eventos seleccionados',disabled:true,hint:'Esta versión no guarda enlaces sinc'},
   ]},
   {label:'Enlace sinc',items:[
    {label:'Eliminar enlace',disabled:true,hint:'Esta versión no guarda enlaces sinc'},
    {label:'Seleccionar todo',disabled:true,hint:'Esta versión no guarda enlaces sinc'},
   ]},
   {separator:true},
   {label:'Propiedades...',onSelect:()=>openEventDialog(e.id)},
  ];
 }
 function trackMenuItems(id:string):WorkspaceMenuItem[]{
  const current=pRef.current;if(!current)return[];
  const index=current.tracks.findIndex(t=>t.id===id);const track=current.tracks[index];if(!track)return[];
  const toggle=(key:'mute'|'solo')=>edit(d=>{const t=d.tracks.find(t=>t.id===id);if(t)t[key]=!t[key];});
  const setColor=(color?:TrackColor)=>edit(d=>{const t=d.tracks.find(t=>t.id===id);if(t)t.color=color;});
  return [
   ...videoTrackMenu(id),
   {separator:true},
   {label:'Color en la línea de tiempo',items:[
    {label:'Automático (según tipo)',checked:!track.color,onSelect:()=>setColor(undefined)},
    ...TRACK_COLORS.map(item=>({label:item.label,checked:track.color===item.id,onSelect:()=>setColor(item.id)})),
   ]},
   {label:'Insertar texto en esta pista…',hint:track.kind==='video'?'Títulos y texto':'Solo en pistas de vídeo, imágenes, textos o subtítulos',disabled:track.kind!=='video',onSelect:()=>insertTextOnTrack(id)},
   {label:'Transcribir esta pista (Groq)…',hint:track.kind==='audio'?'Solo su audio, no el del resto del proyecto':'Solo pistas de audio',disabled:track.kind!=='audio',onSelect:()=>{setTrackId(id);setSelected([]);setSubtitleScope('selection');setDialog('subtitles');}},
   {separator:true},
   {label:'Propiedades de la pista…',onSelect:()=>{setTrackId(id);setDialog('track');}},
   {label:track.mute?'Activar el sonido de la pista':'Silenciar la pista',checked:track.mute,onSelect:()=>toggle('mute')},
   {label:track.solo?'Quitar solo de la pista':'Solo de la pista',checked:track.solo,onSelect:()=>toggle('solo')},
   {separator:true},
   {label:'Subir pista',hint:shortcutLabel('trackUp'),disabled:index<=0,onSelect:()=>moveTrack(id,-1)},
   {label:'Bajar pista',hint:shortcutLabel('trackDown'),disabled:index>=current.tracks.length-1,onSelect:()=>moveTrack(id,1)},
   {separator:true},
   {label:'Eliminar pista y sus eventos',hint:'Supr',onSelect:()=>removeTrack(id)},
  ];
 }
 function openExport(){if(!p)return;setExportName(p.name);pause();const format:ExportFormat=cap.mp4?'mp4':cap.webm?'webm':'wav';setExportSettings(s=>({...s,width:p.width,height:p.height,fps:p.fps,format,scope:p.region?'range':'full',start:p.region?p.region.start:0,end:p.region?p.region.end:endTime(p),includeVideo:format!=='wav',includeAudio:true}));setPreset('custom');setProgress(null);setDialog('export');} function applyPreset(id:string){setPreset(id);if(!p)return;const patch:Partial<ExportSettings>|undefined=id==='proyecto'?{width:p.width,height:p.height,fps:p.fps,quality:'high',bitrateMbps:null,format:cap.mp4?'mp4':'webm',includeVideo:true,includeAudio:true}:RENDER_PRESETS.find(item=>item.id===id)?.settings;if(patch)setExportSettings(s=>({...s,...patch}));}
 // Destino del render. Con «auto» un render grande se guarda directamente en un archivo cuando el navegador
 // sabe escribir en disco: así los vídeos largos no tropiezan con la memoria. «file» y «download» son la
 // elección explícita del usuario en la ventana de renderizado.
 const [exportDestination,setExportDestination]=useState<'auto'|'file'|'download'>('auto');
 const saveRenderToFile=canSaveRenderToFile();
 function currentRenderDestination(){const bytes=p?estimatedRenderBytes(exportSettings,seconds(exportRange().end-exportRange().start),p.sampleRate):0;return exportDestination==='auto'?(saveRenderToFile&&('__TAURI__' in window||bytes>=EXPORT_MEMORY_WARN)?'file':'download'):exportDestination;}

 const exportRange=()=>p?resolveRange(p,exportSettings):{start:0,end:0};
 const exportPlan=()=>plannedFrames(exportSettings.fps,exportRange());
 const exportFormatReady=(f:ExportFormat)=>{const codecOk=cap[f];return codecOk&&(exportSettings.includeAudio?!!(support?.audio??true):true);};
 // Renderizado: con destino «archivo» se pide el archivo ANTES de empezar (dentro del clic, como exige la API
 // del sistema) y el motor escribe ahí mientras codifica, sin pasar por la memoria y sin tope de tamaño. Sin esa
 // API, o con destino «descarga», se genera en memoria y se descarga al terminar.
 async function exportNow(){
  if(!p||rendering)return;
  const destination=currentRenderDestination();
  const fileName=renderFileName(exportName||p.name,exportSettings.format);
  let file:RenderFileHandle|null=null;
  if(destination==='file'){
   try{file=await chooseRenderFile(fileName,exportSettings.format);}
   catch(error){report(error);return;}
   if(!file){setStatus('Exportación cancelada: no se eligió el archivo de salida.');return;}
  }
  setRendering(true);pause();abort.current=new AbortController();
  setStatus(file?`Renderizando en «${file.name}»→`:'Renderizando localmente→');
  setProgress({done:0,total:0,rate:0,elapsedMs:0,etaMs:0,stage:'preparando',bytes:0});
  let sink:import('@/lib/editor/export').ExportDestination|undefined;
  try{
   sink=file?{stream:await file.createWritable()}:undefined;
   const result=await renderProject(clone(p),library.current,exportSettings,abort.current.signal,setProgress,sink);
   rememberRenderRate({frames:result.frames,elapsedMs:result.elapsedMs,width:exportSettings.width,height:exportSettings.height});
   const range=exportRange(),outName=file?.name??fileName;
   if(result.blob)download(result.blob,outName);
   setDialog('');
   setRenderDone({outcome:makeOutcome({fileName:outName,format:exportSettings.format,bytes:result.bytes,frames:result.frames,elapsedMs:result.elapsedMs,startSeconds:seconds(range.start),endSeconds:seconds(range.end),savedToFile:result.file}),blob:result.blob});
   setStatus(`Renderizado ${exportSettings.format.toUpperCase()}: ${result.frames} fotogramas · ${(result.bytes/1048576).toFixed(2)} MB · ${tc(range.end-range.start)} de salida · ${(result.elapsedMs/1000).toFixed(1)} s (${(result.frames/Math.max(.001,result.elapsedMs/1000)).toFixed(1)} fps de render) · ${result.file?`guardado en «${outName}»`:`descargado como «${outName}»`}.`);
  }catch(e){await sink?.stream.abort().catch(()=>{});setStatus(abort.current.signal.aborted?(file?`Renderización cancelada: «${file.name}» puede haber quedado incompleto. Bórralo o vuelve a renderizar encima.`:'Renderización cancelada. Recursos liberados.'):`${e instanceof Error?e.message:String(e)}${file?' El archivo elegido puede haber quedado incompleto.':''}`);}finally{setRendering(false);abort.current=null;}
 }
 // Lote de renderizado: la cola del script «Batch Render» de VEGAS. Los trabajos se preparan con los ajustes
 // que hay en el diálogo y se renderizan en serie sobre una copia del proyecto tomada al empezar, para que lo
 // que se edite mientras corre la cola no cambie lo que ya está en marcha. Un trabajo que falla queda marcado
 // con su error y la cola sigue con el siguiente; cancelar detiene la cola y lo que quedaba pasa a cancelado.
 function addToBatch(){if(!p)return;const problem=settingsProblem(p,exportSettings,cap);if(problem){setStatus(problem);return;}setBatch(list=>appendJobs(list,p,[exportSettings],cap));setStatus(`Añadido al lote: ${fileNameFor(p.name,exportSettings)}.`);}
// Una salida por pista de audio: el «Render Audio Tracks.cs» de VEGAS, aquí como trabajos de la cola.
 function addAudioTracksToBatch(){
  if(!p)return;
  const jobs=audioTrackJobs(p,exportSettings,cap);
  if(!jobs.length){setStatus('No hay pistas de audio (o el motor no puede codificar WAV).');return;}
  setBatch(current=>[...current,...jobs]);
  setStatus(`${jobs.length} salida(s) de audio añadida(s) al lote: una por pista.`);
 }
 function addVariantsToBatch(){if(!p)return;const list=variantSettings(exportSettings,cap);if(!list.length){setStatus('Este navegador no puede codificar ninguno de los formatos del lote.');return;}setBatch(current=>appendJobs(current,p,list,cap));setStatus(`${list.length} plantilla(s) añadida(s) al lote.`);}
 async function runBatch(){
  if(!p||rendering)return;
  const queue=batch.filter(job=>job.status==='pendiente'||job.status==='error');
  if(!queue.length)return;
  // Con destino «archivo» se elige la carpeta una sola vez y cada trabajo se escribe en ella: el lote tampoco
  // pasa por la memoria del navegador. Sin la API del sistema, cada trabajo se descarga al terminar.
  const direct=currentRenderDestination()==='file'&&canPickRenderFolder();
  let folder:RenderFolderHandle|null=null;
  if(direct){
   try{folder=await chooseRenderFolder();}
   catch(error){report(error);return;}
   if(!folder){setStatus('Lote cancelado: no se eligió la carpeta de salida.');return;}
  }
  const project=clone(p);
  setRendering(true);pause();abort.current=new AbortController();const signal=abort.current.signal;
  setStatus(folder?`Lote: ${queue.length} trabajo(s) en «${folder.name}».`:`Lote: ${queue.length} trabajo(s) en cola.`);
  let finished=0;const failures:string[]=[];let batchBytes=0;let lastFileName='';
  for(const job of queue){
   if(signal.aborted){setBatch(list=>list.map(item=>item.status==='pendiente'?{...item,status:'cancelado'}:item));break;}
   setBatch(list=>list.map(item=>item.id===job.id?{...item,status:'renderizando',done:0,error:undefined}:item));
   setProgress({done:0,total:job.frames,rate:0,elapsedMs:0,etaMs:0,stage:'preparando',bytes:0});
   try{
    const sink=folder?{stream:await (await folderFile(folder,job.fileName)).createWritable()}:undefined;
    const result=await renderProject(jobProject(project,job),library.current,job.settings,signal,progress=>{setProgress(progress);setBatch(list=>list.map(item=>item.id===job.id?{...item,done:progress.done,bytes:progress.bytes}:item));},sink);
    rememberRenderRate({frames:result.frames,elapsedMs:result.elapsedMs,width:job.settings.width,height:job.settings.height});
    if(result.blob)download(result.blob,job.fileName);
    batchBytes+=result.bytes;lastFileName=job.fileName;
    setBatch(list=>list.map(item=>item.id===job.id?{...item,status:'hecho',done:result.frames,bytes:result.bytes,elapsedMs:result.elapsedMs}:item));
    finished++;
   }catch(e){
    const message=e instanceof Error?e.message:String(e);
    setBatch(list=>list.map(item=>item.id===job.id?{...item,status:signal.aborted?'cancelado':'error',error:message}:item));
    if(!signal.aborted)failures.push(job.fileName);
   }
  }
  setRendering(false);abort.current=null;setProgress(null);
  if(finished>0){setDialog('');setRenderDone({outcome:makeOutcome({fileName:lastFileName||`${p.name}.${exportSettings.format}`,format:exportSettings.format,bytes:batchBytes,frames:0,elapsedMs:0,startSeconds:0,endSeconds:0,files:finished,savedToFile:!!folder}),blob:null});}
  setStatus(signal.aborted?`Lote cancelado: ${finished} archivo(s) guardado(s) antes de parar.`:`Lote terminado: ${finished} archivo(s) ${folder?'guardados en la carpeta elegida':'descargados'}${failures.length?`, ${failures.length} con error (${failures.join(', ')})`:''}.`);
 }
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   const action=resolveShortcut(e);
   if(!action)return;

   // Reproducir y detener se atienden **siempre**, aunque el foco esté en un botón, en un clip o en un deslizador: si no,
   // el navegador se quedaba el espacio activando lo que tuviera el foco y el atajo «a veces» no hacía nada.
   const transporte=action==='transport'||action==='playPause'||action==='stop'||action==='playAll';
   if(e.defaultPrevented&&!transporte)return;
   // Save is a document command, even while a property field is focused.
   if(action==='save'){e.preventDefault();if(!e.repeat&&p&&!busy&&!rendering)void save();return;}
   const target=e.target instanceof Element?e.target:null;
   if(target?.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role=dialog],[role=menu],[role=listbox]')||!p||busy||rendering)return;
   // El resto de atajos funcionan igual que siempre, también con el foco en un clip o en un botón (los clips son
   // botones: cortar con S después de seleccionar uno tiene que funcionar). Solo el espacio y las flechas de un
   // deslizador se dejan al elemento enfocado, y eso ya se atiende arriba (transporte) o en la guarda de campos.
   e.preventDefault();
   if(e.repeat&&!['pxLeft','pxRight','frameLeft','frameRight','zoomIn','zoomOut','zoomInBig','zoomOutBig','slipLeft','slipRight','slideLeft','slideRight'].includes(action))return;
   switch(action){
    case 'open':void chooseProject();break;
    case 'undo':undo();break;case 'redo':redo();break;
    case 'selectAll':setSelected(p.events.map(x=>x.id));break;
    case 'copy':copy();break;case 'cut':copy(true);break;case 'paste':paste();break;
    case 'copyAttributes':copySelectedAttributes();break;case 'pasteAttributes':pasteSelectedAttributes();break;
    case 'trim':trimToRange();break;
    case 'trackUp':case 'trackDown':if(trackId)moveTrack(trackId,action==='trackUp'?-1:1);break;
    case 'slipLeft':case 'slipRight':slipSelected(action==='slipLeft'?-1:1);break;
    case 'slideLeft':case 'slideRight':slideSelected(action==='slideLeft'?-1:1);break;
    case 'rippleLeft':case 'rippleRight':rippleTrimSelected(action==='rippleLeft'?'left':'right');break;
    case 'loopStart':markLoopStart();break;case 'loopEnd':markLoopEnd();break;
    case 'loop':toggleLoop();break;
    case 'loopClear':clearLoop();break;
        case 'deselect':setSelected([]);break;
        case 'playAll':playFromStart();break;
        case 'stop':if(playingRef.current)stopPlayback();break;
        case 'projectStart':seek(0);break;
        case 'markerPrev':case 'markerNext':{const tiempos=[...p.markers.map(m=>m.time)].sort((a,b)=>a-b);const ahora=cursorRef.current;const destino=action==='markerPrev'?[...tiempos].reverse().find(t=>t<ahora-1):tiempos.find(t=>t>ahora+1);seek(destino??(action==='markerPrev'?0:endTime(p)));break;}
        case 'snap':setSnap(!snap);setStatus(!snap?'Ajuste magnético activado.':'Ajuste magnético desactivado.');break;
        case 'crossfades':toggleCrossfades();break;
        case 'ignoreGrouping':toggleIgnoreGrouping();break;
        case 'quantize':toggleQuantizeFrames();break;
        case 'zoomIn':zoomAt(1.25);break;case 'zoomOut':zoomAt(0.8);break;case 'zoomInBig':zoomAt(2);break;case 'zoomOutBig':zoomAt(0.5);break;
        case 'toolNormal':chooseTool('normal');break;
        case 'toolNext':case 'toolPrev':{const orden=TIMELINE_TOOLS;const actual=orden.indexOf(tool);chooseTool(orden[(actual+(action==='toolNext'?1:orden.length-1))%orden.length]);break;}
        case 'region':addRegion();break;
    case 'rangeStart':markRangeStart();break;case 'rangeEnd':markRangeEnd();break;
    case 'transport':transport();break;
    case 'playPause':if(playingRef.current)pause();else void beginPlayback();break;
    case 'properties':setDialog('project');break;
    case 'split':doSplit();break;case 'marker':marker();break;
    case 'group':group();break;case 'ungroup':group(true);break;
    case 'delete':{
     if(target?.closest('.media-content')){if(mediaSelected)deleteProjectMedia(mediaSelected);break;}
     const locked=lockedIds(p),ids=selected.filter(id=>!locked.has(id));
     if(selected.length&&!ids.length)setStatus('Los eventos seleccionados están bloqueados: desmarca «Bloqueo» en sus Propiedades.');
     else if(ids.length){edit(d=>removeEvents(d,ids,ripple));setSelected([]);}
     else if(trackId)removeTrack(trackId);break;
    }
    case 'selectEnd':{const first=p.events.find(x=>x.id===selected[0]);if(first)selectToEnd(first);break;}
    case 'pxLeft':case 'pxRight':{const paso=cuantizarFotogramas?frameTicks(p.fps):ticks(1/Math.max(1,zoomRef.current));seek(quantize(cursorRef.current+(action==='pxRight'?paso:-paso),p.fps));break;}
    case 'frameLeft':case 'frameRight':seek(quantize(cursorRef.current+(action==='frameRight'?1:-1)*frameTicks(p.fps),p.fps));break;
    case 'start':{const tramos=selected.map(id=>p.events.find(e=>e.id===id)).filter(Boolean);seek(tramos.length?Math.min(...tramos.map(e=>e!.start)):0);break;}case 'end':{const tramos=selected.map(id=>p.events.find(e=>e.id===id)).filter(Boolean);seek(tramos.length?Math.max(...tramos.map(e=>e!.start+e!.duration)):(p.region?p.region.end:endTime(p)));break;}
    case 'projectEnd':seek(endTime(p));break;
   }
  };
  window.addEventListener('keydown',key);
  return()=>window.removeEventListener('keydown',key);
 });
 // Las acciones de las filas viven en un objeto estable: las filas están memoizadas y se quedan con la
 // referencia, así que sustituirlo en cada repintado las dejaba llamando a la versión vieja (con el proyecto de
 // antes). Se crea una vez y se actualizan sus propiedades después de cada repintado.
 const timelineActions=useRef<TimelineActions>({drag:()=>{},select:()=>{},open:()=>{},beginOpacity:()=>{},previewOpacity:()=>{},endOpacity:()=>{},commitOpacity:()=>{}});
 // eslint-disable-next-line react-hooks/exhaustive-deps -- el objeto de acciones se republica a propósito en cada repintado
 useEffect(()=>{Object.assign(timelineActions.current,{drag:dragEvent,select:setSelected,open:(dialog:Parameters<TimelineActions["open"]>[0])=>setDialog(dialog),beginOpacity,previewOpacity,endOpacity,commitOpacity});});
 if(!p)return <><div className="boot">Abriendo Sinaloa Pro→</div>{bienvenida&&<WelcomeSplash onClose={cerrarBienvenida}/>}</>;
 const missing=[support&&!support.decode&&'WebCodecs de decodificación (VideoDecoder/AudioDecoder)',support&&!support.audio&&'Web Audio (AudioContext/AudioBuffer)',support&&!support.encode&&'WebCodecs de codificación (VideoEncoder/AudioEncoder)'].filter(Boolean) as string[];
 const crossfadeOverlaps=new Map(crossfadePairs(p).filter(pair=>pair.incoming.fadeIn===pair.duration&&pair.outgoing.fadeOut===pair.duration).map(pair=>[pair.incoming.id,pair.duration]));
 const selectedEvent=p.events.find(e=>e.id===selected[0]),selectedTrack=p.tracks.find(t=>t.id===trackId),selectedMedia=p.media.find(m=>m.id===mediaSelected),length=timelineSpan,timelineWidth=fitTimeline?timelineViewport:Math.max(900,length*zoom,zoomWidthFloor),tickStep=timelineTickStep(zoom);
 // Tamaño real del medio del evento seleccionado, para que la caja de Pan/Crop tenga su proporción.
 const cropMedia=panelEvent?.mediaId?p.media.find(m=>m.id===panelEvent.mediaId):undefined;
 const cropRuntime=cropMedia?library.current.items.get(cropMedia.id):undefined;
 const cropSource=cropRuntime?.image?{width:cropRuntime.image.width,height:cropRuntime.image.height}:(cropMedia&&cropMedia.width&&cropMedia.height?{width:cropMedia.width,height:cropMedia.height}:null);
   // Tamaño del fotograma: el que cabe en el monitor («ajustado») multiplicado por el zoom de la vista.
  const previewFit = (()=>{
   const availableWidth=Math.max(40,monitorSize.width-12),availableHeight=Math.max(30,monitorSize.height-12);
   const fit=Math.min(availableWidth/Math.max(1,p.width),availableHeight/Math.max(1,p.height));
   return {width:Math.max(2,Math.round(p.width*fit)),height:Math.max(2,Math.round(p.height*fit))};
  })();
  const previewFrame={width:Math.max(2,Math.round(previewFit.width*previewZoom)),height:Math.max(2,Math.round(previewFit.height*previewZoom))};
  const plan=exportPlan(),formatReady=exportFormatReady(exportSettings.format),batchSummary=summarize(batch),batchReady=batch.some(job=>job.status==='pendiente'||job.status==='error'),batchProblem=settingsProblem(p,exportSettings,cap);
 // Los eventos del mismo grupo que la selección se sombrean: al pulsar G sobre un par de video y audio,
 // ambos quedan resaltados aunque solo uno esté seleccionado directamente.
 const highlighted=new Set(linkedIds(p,selected));
 // Resuelto una vez por repintado: dentro del recorrido de eventos, buscar el material uno a uno era
 // O(eventos × medios), y reconstruir el conjunto de bloqueos por cada evento, O(eventos²).
 const mediaById=new Map(p.media.map(item=>[item.id,item]));
 const selectedSet=new Set(selected);
 const lockedSet=lockedIds(p);
 const visibleMedia=p.media.filter(m=>(
  filter==='all'||filter===m.kind||(filter==='video'&&m.kind==='subtitle')||
  (filter==='missing'&&!library.current.items.has(m.id)&&m.kind!=='subtitle')
 )&&m.name.toLowerCase().includes(search.toLowerCase()));
 const mediaCategories=[
  ['all','Todos los medios',Folder],['video','Videos',Film],['audio','Audio',Music],
  ['image','Imágenes',ImageIcon],['subtitle','Subtítulos',Captions],['missing','Medios faltantes',FileQuestion],
 ] as const;
 const menu=(name:string,items:([string,()=>void]|null)[])=><DropdownMenu><DropdownMenuTrigger className="menu-label">{name}</DropdownMenuTrigger><DropdownMenuContent className="editor-menu">{items.map((item,i)=>item?<DropdownMenuItem key={i} onSelect={item[1]}>{item[0]}</DropdownMenuItem>:<DropdownMenuSeparator key={i}/>)}</DropdownMenuContent></DropdownMenu>;
 // Las ventanas de Panoramización y de Movimiento de pista son flotantes: el contenido del diálogo queda como un
 // lienzo transparente a pantalla completa y la ventana se mueve y se redimensiona dentro de él
 // (components/editor/pan-crop.tsx). Su título va oculto a la vista pero sigue disponible para lectores de
 // pantalla, porque la ventana lleva su propia barra.
 const floating=dialog==='pancrop'||dialog==='trackmotion';
 // WORKSPACE
 return <WaveformDisplayContext.Provider value={waveGain}><main className="editor" onContextMenu={workspaceContextMenu} onDragOver={e=>e.preventDefault()} onDrop={e=>{if(e.dataTransfer.files.length){e.preventDefault();void importFiles(e.dataTransfer.files);}}}>
  <input hidden type="file" multiple ref={fileInput} onChange={e=>{if(e.target.files)void importFiles(e.target.files);e.target.value='';}}/>
  <input hidden type="file" accept=".SNLPRO,.sinaloapro,.corte15,.xml,.fcpxml,.edl,application/json" ref={projectInput} onChange={e=>{if(e.target.files?.[0])void openProject(e.target.files[0]);e.target.value='';}}/>
  <input hidden type="file" ref={relinkInput} onChange={e=>{if(e.target.files?.[0])void relink(e.target.files[0]);e.target.value='';}}/>
  <header className="workspace-header"><div className="titlebar"><RecordingLogo/><strong>Sinaloa Pro</strong><span className="project-filename" title={p.name}>{p.name.replace(/\.(snlpro|sinaloapro|corte15)$/i,'')}.SNLPRO{sinGuardar?' · sin guardar':''}</span><span className="local-label">Procesamiento local</span></div>
  <nav className="menubar" aria-label="Menú principal">
   {menu('Archivo',[['Inicio · proyectos guardados',()=>{pause();setHub(true);}],['Nuevo proyecto',()=>setDialog('new')],['Abrir o importar proyecto (SNLPRO, corte15, XML, EDL)→',()=>void chooseProject()],[`Guardar proyecto · ${shortcutLabel('save')}`,save],['Importar medios→',()=>fileInput.current?.click()],null,['Propiedades del proyecto→',()=>setDialog('project')],['Exportar los marcadores (capítulos y subtítulos)…',openMarkerExport],['Renderizar como…',openExport],['Lote de renderizado…',openExport]])}
   {menu('Editar',[[`Deshacer · ${shortcutLabel('undo')}`,undo],[`Rehacer · ${shortcutLabel('redo')}`,redo],null,['Cortar',()=>copy(true)],['Copiar',()=>copy()],['Pegar',()=>paste()],['Duplicar',()=>paste(true)],['Dividir · S',doSplit],['Eliminar',()=>edit(d=>removeEvents(d,selected,ripple))],['Agrupar · G',()=>group()],['Desagrupar · U',()=>group(true)],null,['Deslizar el contenido · (slip)',()=>slipSelected(-1)],['Deslizar el contenido  (slip)',()=>slipSelected(1)],['Desplazar el evento · (slide)',()=>slideSelected(-1)],['Desplazar el evento  (slide)',()=>slideSelected(1)],['Recortar el inicio hasta el cursor (rizo)',()=>rippleTrimSelected('left')],['Recortar el final hasta el cursor (rizo)',()=>rippleTrimSelected('right')]])}
   {menu('Ver',[['Medios de proyecto',()=>setTab('media')],['Explorador local',()=>setTab('explorer')],['Transiciones',()=>setTab('transitions')],['Efectos de video',()=>setTab('effects')],['Generadores de medios',()=>setTab('generators')],['Mezclador→',()=>setDialog('mixer')],['Trimmer→',()=>selectedMedia&&setDialog('trimmer')],['Recuperar paneles externos',()=>workspace.current?.recover()],['Restablecer distribución',()=>{resetWorkspace();setFitTimeline(false);setZoomWidthFloor(0);setZoom(65);}]])}
   {menu('Insertar',[['Grabar voz…',openRecorder],['Grabar pantalla…',openScreenRecorder],['Capturar región…',()=>void captureRegion()],['Pista de video',()=>edit(d=>d.tracks.unshift(newTrack('video')))],['Pista de audio',()=>edit(d=>d.tracks.push(newTrack('audio')))],['Texto→',()=>generator('text')],['Color sólido→',()=>generator('color')],['Marcador · M',marker],['Región de 5 segundos',()=>edit(d=>{d.region={start:cursor,end:cursor+ticks(5)};})],['Región de bucle de 5 segundos',()=>edit(d=>{d.loopRegion={start:cursor,end:cursor+ticks(5)};})],['Bucle desde el tramo',loopFromRegion]])}
   {menu('Herramientas',[['Propiedades del evento→',()=>selectedEvent&&setDialog('event')],['Panoramización y recorte→',()=>selectedEvent&&setDialog('pancrop')],['Títulos y texto→',()=>selectedEvent&&selectedEvent.kind==='text'&&setDialog('titles')],['Movimiento de pista→',()=>selectedTrack&&setDialog('trackmotion')],['Efectos de vídeo→',()=>selectedEvent&&selectedEvent.kind!=='audio'&&setDialog('effects')],null,['Quitar bandas negras (analizar los píxeles)',()=>void removeLetterboxing('detect')],['Encajar el contenido al fotograma (cubrir)',()=>void removeLetterboxing('cover')],['Ajustar el contenido al fotograma (encajar)',()=>void removeLetterboxing('fit')],null,['Exportar los marcadores (capítulos y subtítulos)…',openMarkerExport],['Renderizar como…',openExport]])}
   {menu('Configuración',[['Claves de API (Groq y Pexels)→',()=>{setDraftKeys(apiKeys);setDialog('keys')}],['Proyecto y almacenamiento→',()=>setDialog('project')],['Espacios de trabajo',()=>setDialog('workspaces')],['Restablecer interfaz',resetWorkspace],['Limpiar',()=>setDialog('clean')],['Activar/desactivar ajuste magnético',()=>setSnap(!snap)]])}
   {menu('Ayuda',[['Funciones y atajos',()=>setDialog('help')],['Ver la bienvenida',()=>{entraAlHub.current=false;setBienvenida(true);}]])}
  </nav></header>
  <div className="toolbar" role="toolbar" aria-label="Proyecto y captura"><Tool label="Nuevo proyecto" onClick={()=>setDialog('new')}><FilePlus/></Tool><Tool label={`Abrir proyecto (${shortcutLabel('open')})`} onClick={()=>void chooseProject()}><FolderOpen/></Tool><Tool label={`Guardar proyecto (${shortcutLabel('save')})`} onClick={save}><Save/></Tool><span className="separator"/><Tool label="Importar medios" onClick={()=>fileInput.current?.click()} disabled={busy||rendering}><Film/></Tool><Tool label={`Propiedades del proyecto (${shortcutLabel('properties')})`} onClick={()=>setDialog('project')}><Settings/></Tool><span className="separator"/><Tool label={`Deshacer (${shortcutLabel('undo')})`} onClick={undo} disabled={!history.current.past.length}><Undo2/></Tool><Tool label={`Rehacer (${shortcutLabel('redo')})`} onClick={redo} disabled={!history.current.future.length}><Redo2/></Tool><span className="separator"/><Tool label="Dividir (S)" onClick={doSplit}><Scissors/></Tool><Tool label={`Copiar (${shortcutLabel('copy')})`} onClick={()=>copy()} disabled={!selected.length}><Copy/></Tool><Tool label={`Pegar (${shortcutLabel('paste')})`} onClick={()=>paste()}><Clipboard/></Tool><button className="voice-launch" title="Grabar voz" onClick={openRecorder} disabled={busy||rendering}><Mic size={14}/> Grabar voz</button><button className="voice-launch screen-launch" title="Grabar pantalla" onClick={openScreenRecorder} disabled={busy||rendering}><ScreenShare size={14}/> Grabar pantalla</button><button className="voice-launch screen-launch" aria-label="Capturar región" onClick={()=>void captureRegion()} disabled={busy||rendering} title="Capturar región para añadirla a Medios de proyecto"><Scissors size={14}/> Capturar región</button><span className="grow"/><span className={!instalada&&instalacion?'install-attention':undefined} data-instalable={!instalada&&instalacion?'true':'false'}> <Tool label={instalada?'Sinaloa Pro ya está instalado en el escritorio':'Instalar Sinaloa Pro en el escritorio (ventana propia, sin las barras del navegador)'} onClick={()=>void instalar()} active={instalada}><IconoInstalar/></Tool></span><label className="wave-gain" title="Zoom visual de la onda: no altera el volumen ni la exportación">Ondas <select aria-label="Ampliación visual de las ondas" value={waveGain} onChange={e=>setWaveGain(Number(e.target.value))}>{[1,2,4,8,16,32].map(g=><option key={g} value={g}>×{g}</option>)}</select></label><button className="render-button" onClick={openExport} disabled={!p.events.length||busy}><Download size={14}/> Renderizar como…</button></div>
  {missing.length>0&&<p className="capability-warning" role="alert">Este navegador no expone {missing.join(', ')}. Importar, reproducir o exportar pueden fallar por ello. El editor comprueba estas APIs al arrancar en lugar del nombre del navegador; para editar, usa una versión actual de Chrome, Edge o Firefox.</p>}
  <DockWorkspace ref={workspace} tab={tab} select={setTab}
   toolbar={<div className="panel-toolbar"><Tool label="Importar medios" onClick={()=>fileInput.current?.click()} disabled={busy}><FolderOpen/></Tool><Tool label="Insertar medio seleccionado" onClick={()=>selectedMedia&&insertMedia(selectedMedia)} disabled={!selectedMedia}><Plus/></Tool><Tool label="Revincular medio seleccionado" onClick={()=>{setRelinkId(mediaSelected);relinkInput.current?.click();}} disabled={!selectedMedia}><Link/></Tool><Tool label="Abrir el trimmer del medio seleccionado" onClick={()=>setDialog('trimmer')} disabled={!selectedMedia}><Scissors/></Tool><span className="separator"/><Search size={13}/><input className="search" placeholder="Buscar medios" aria-label="Buscar medios" value={search} onChange={e=>setSearch(e.target.value)}/><button className="ai-button" onClick={()=>{setSubtitleScope('project');setDialog('subtitles');}} disabled={!!aiBusy||rendering||!p.events.length} title="Transcribe el audio del proyecto con Groq y crea el archivo .srt y los subtítulos en la línea de tiempo; antes pregunta cuántas palabras lleva cada uno"><Type size={13}/>{aiBusy.startsWith('Transcribiendo')||aiBusy.startsWith('Preparando')?'Generando→':'Generar subtítulos'}</button><button className="ai-button" aria-label="Transcribir la selección" onClick={()=>{setSubtitleScope('selection');setDialog('subtitles');}} disabled={!!aiBusy||rendering||!p.events.length} title="Transcribir la selección: solo el audio de lo que está seleccionado en la línea de tiempo —una pista de audio entera, si pulsas su cabecera, o los clips elegidos dentro de ella—. Los subtítulos aparecen en su sitio y el resto del audio no se envía"><Mic size={13}/></button><button className="ai-button" aria-label="Recursos Pexels" onClick={openPexels} disabled={!!aiBusy||rendering} title="Busca recursos en Pexels y colócalos en la línea de tiempo"><Film size={13}/>Recursos Pexels</button>{selectedMedia?.kind==='subtitle'&&<button className="ai-button" onClick={()=>downloadSubtitles(selectedMedia)} title="Descargar el archivo .srt de los subtítulos seleccionados"><Download size={13}/>Descargar .srt</button>}<span className="grow"/><span className="meta">{p.media.length} {p.media.length===1?'archivo':'archivos'}</span></div>}
   meta={<div className="media-meta">{selectedMedia?`${selectedMedia.name} · ${selectedMedia.width?`${selectedMedia.width} × ${selectedMedia.height} · `:''}${selectedMedia.mime}`:'Selecciona o importa un medio para ver sus propiedades.'}</div>}
   preview={
   <section className="preview-panel"><div className="panel-toolbar"><Tool label={`Propiedades del proyecto (${shortcutLabel('properties')})`} onClick={()=>setDialog('project')}><Settings/></Tool><span className="preview-panel-name">Vista previa de video</span><span className="grow"/>
 <button type="button" className="guide-toggle" aria-label="Guías e imán" aria-pressed={previewGuides}
   title={(previewGuides?'Desactivar':'Activar')+' guías e imán. Mantén Ctrl al arrastrar para mover libremente.'}
   onClick={togglePreviewGuides}><Grid3x3 size={14}/><span>Guías</span></button><span className="preview-zoom" role="group" aria-label="Zoom de la vista previa"><Tool label="Alejar la vista previa" onClick={()=>setPreviewZoom(current=>Math.max(PREVIEW_MIN_ZOOM,Number((current/1.25).toFixed(4))))}><ZoomOut/></Tool><Tool label="Acercar la vista previa" onClick={()=>setPreviewZoom(current=>Math.min(PREVIEW_MAX_ZOOM,Number((current*1.25).toFixed(4))))}><ZoomIn/></Tool><button className="range-button" aria-label="Ajustar la vista previa al panel" title="Ajustar la vista previa al panel (vuelve al 100 %)" onClick={()=>setPreviewZoom(1)}>{Math.round(previewZoom*100)} %</button></span><Choice label="Calidad de vista previa" value={quality} onChange={setQuality} items={[["quarter","Borrador (cuarto)"],["half","Buena (mitad)"],["full","La mejor (total)"]]}/><Tool label="Guardar fotograma como imagen (PNG)" disabled={capturingFrame||rendering||busy} onClick={()=>void captureFrame()}><Camera/></Tool></div><div className="monitor" ref={attachMonitor} data-zoomed={previewZoom>1} data-monitor-width={monitorSize.width} data-monitor-height={monitorSize.height} title="Rueda del ratón: acerca o aleja la vista previa"><div className="monitor-frame" data-fit-width={previewFit.width} data-fit-height={previewFit.height} style={{width:previewFrame.width,height:previewFrame.height}}><canvas ref={canvas} aria-label="Composición del proyecto" style={{aspectRatio:`${p.width}/${p.height}`}}/><PreviewOverlay guides={previewGuides} project={p} event={selectedEvent??null} track={selectedEvent?null:(selectedTrack??null)} pose={selectedEvent?pose(selectedEvent,cursor):(selectedTrack?trackPose(selectedTrack,cursor):NEUTRAL_POSE)} source={selectedEvent?previewSource(selectedEvent):null} onBegin={beginPreviewDrag} onEnd={endPreviewDrag} onPose={updatePreviewPose} onMask={selectedEvent?updatePreviewMask:undefined} onStatus={setStatus} extraSelected={Math.max(0,selected.length-1)}/></div></div><div className="preview-transport"><Tool label={playing?'Pausa':'Reproducir'} onClick={()=>playing?pause():void beginPlayback()}>{playing?<Pause/>:<Play/>}</Tool><Tool label="Detener" onClick={()=>{pause();seek(startPosition.current);}}><Square/></Tool><Tool label="Fotograma anterior" onClick={()=>seek(quantize(cursor-frameTicks(p.fps),p.fps))}><StepBack/></Tool><Tool label="Fotograma siguiente" onClick={()=>seek(quantize(cursor+frameTicks(p.fps),p.fps))}><StepForward/></Tool><span>{tc(cursor)}</span><label title="Solo afecta a la previsualización; no cambia los clips ni la exportación">Velocidad <select aria-label="Velocidad de reproducción" value={previewSpeed} onChange={e=>{const rate=Number(e.target.value);audio.current.setRate(rate);setPreviewSpeed(rate);}}>{PREVIEW_SPEEDS.map(rate=><option key={rate} value={rate}>{rate}×</option>)}</select></label></div><div className="preview-meta"><span>Proyecto: {p.width}×{p.height}, {(p.fps.num/p.fps.den).toFixed(3)}p<br/>Audio: {p.sampleRate} Hz · estéreo</span><span>Fotograma: {Math.floor(cursor/frameTicks(p.fps))}<br/>Vista: {quality==='full'?'total':quality==='half'?'1/2':'1/4'}</span></div></section>
   } meters={<Meters store={meterStore.current}/>} timeline={<>
  <TransportToolbar playing={playing} loop={loop} canPlay={p.events.length>0} tool={tool} snap={snap} crossfades={crossfades} ripple={ripple} lockEnvelopes={lockEnvelopes} ignoreGrouping={ignoreGrouping} quantize={quantizeFrames} hasLoopRegion={Boolean(p.loopRegion)} recordNote={recordNote} toolMenuOpen={toolMenuOpen} onToggleToolMenu={setToolMenuOpen} onRecord={openRecorder} onToggleLoop={toggleLoop} onPlayFromStart={playFromStart} onPlay={()=>void beginPlayback()} onPause={pause} onStop={stopPlayback} onStart={()=>seek(0)} onEnd={()=>seek(endTime(p))} onPreviousFrame={()=>stepFrame(-1)} onNextFrame={()=>stepFrame(1)} onTool={chooseTool} onToggleSnap={()=>setSnap(!snap)} onToggleCrossfades={toggleCrossfades} onRipple={setRipple} onToggleLockEnvelopes={toggleLockEnvelopes} onToggleIgnoreGrouping={toggleIgnoreGrouping} onToggleQuantize={toggleQuantizeFrames} onAddMarker={marker} onAddRegion={addRegion}>
    <div className="goto-timecode"><label className="field"><span>Ir a</span><input aria-label="Ir a timecode" placeholder={tc(0)} value={gotoText} onChange={e=>setGotoText(e.target.value)} onKeyDown={e=>{if(e.key!=='Enter')return;e.preventDefault();const value=parseTimecode(gotoText,p.fps);if(value===null){setStatus(`No se entiende «${gotoText}». Prueba con HH:MM:SS:FF, HH:MM:SS;FF o segundos (por ejemplo 12.5).`);return;}seek(quantize(value,p.fps));setStatus(`Cursor en ${tc(value)}.`);setGotoText('');}}/></label></div>
  </TransportToolbar>
   <section className="timeline-section" aria-label="Línea de tiempo" onDragOver={e=>dragOverTimeline(e,null)} onDragLeave={()=>setDropLane(null)} onDrop={e=>dropOnTimeline(e,null)}><div className="timeline-side"><div className="big-timecode" title="Posición del cursor en la línea de tiempo" ref={timecodeRef}>{tc(cursorRef.current)}</div><div className="track-header-scroll" id="track-headers">{p.tracks.map((track,i)=><div key={track.id} className={`track-header ${track.kind} ${trackId===track.id?'selected':''} ${trackDropIndex===i?'drop-target':''}`} data-track={track.id} data-track-color={resolveTrackColor(track,p.tracks,p.events)} data-tight={track.height<76} data-compact={track.height<=32} style={{height:track.height}} onPointerDown={ev=>{if(trackIdRef.current!==track.id){setStatus(`Pista «${track.name}» seleccionada · arrastra para moverla de sitio, clic derecho o Supr para eliminarla.`);}trackIdRef.current=track.id;setTrackId(track.id);setSelected([]);dragTrackOrder(ev,track.id);}}><div className="track-label">{track.kind==='video'&&<button className="track-menu-button" aria-label={`Menú de pista ${track.name}`} onPointerDown={e=>e.stopPropagation()} onClick={e=>openContextMenu(e,videoTrackMenu(track.id),track.name)}>☰</button>}<span>{track.parentId?'↳ ':''}{i+1}</span>{track.kind==='video'?<Film size={14}/>:<Music size={14}/>}<button title={`Propiedades de ${track.name}`} onClick={()=>{setTrackId(track.id);setDialog('track');}}>{track.name}</button><span className="grow"/><button aria-pressed={track.mute} className={track.mute?'lit-mute':''} title="Silenciar pista" aria-label={`Silenciar ${track.name}`} onClick={()=>edit(d=>{d.tracks.find(t=>t.id===track.id)!.mute=!track.mute;})}>M</button><button aria-pressed={track.solo} className={track.solo?'lit-solo':''} title="Solo" aria-label={`Solo ${track.name}`} onClick={()=>edit(d=>{d.tracks.find(t=>t.id===track.id)!.solo=!track.solo;})}>S</button></div><div className="track-level"><span>{track.kind==='audio'?'Volumen':'Nivel'}</span><Range label={`Nivel ${track.name}`} value={track.kind==='audio'?track.gain:trackPose(track,cursor).opacity} max={track.kind==='audio'?2:1} onChange={v=>setTrackLevel(track.id,v)}/><small>{Math.round((track.kind==='audio'?track.gain:trackPose(track,cursor).opacity)*100)} %</small></div>{track.kind==='video'&&<div className="track-video-buttons" onPointerDown={e=>e.stopPropagation()}>
 {(track.visibleButtons??DEFAULT_TRACK_BUTTONS).map(kind=><button key={kind} title={TRACK_BUTTONS.find(b=>b[0]===kind)![1]} aria-label={`${TRACK_BUTTONS.find(b=>b[0]===kind)![1]} · ${track.name}`} className={kind==='blur'&&track.bypassMotionBlur||kind==='automation'&&track.showAutomation?'active':''} onClick={e=>{
  if(kind==='composite'){openContextMenu(e,videoTrackMenu(track.id).find(item=>item.label==='Modo de composición')?.items??[],'Modo de composición');return;}
  if(kind==='blur'||kind==='automation'){edit(d=>{const t=d.tracks.find(t=>t.id===track.id)!;if(kind==='blur')t.bypassMotionBlur=!t.bypassMotionBlur;else{t.showAutomation=!t.showAutomation;if(t.showAutomation)t.height=Math.max(120,t.height);}});return;}
  setTrackId(track.id);setSelected([]);setDialog(kind==='motion'?'trackmotion':'trackeffects');
 }}>{({motion:'↔',effects:'ƒx',composite:'◧',automation:'◆',blur:'≋'})[kind]}</button>)}
 </div>}
 {track.kind==='video'&&track.showAutomation&&<div className="track-automation-controls" onPointerDown={e=>e.stopPropagation()}>
 <span>{track.automationMode==='off'?'Automatización desactivada':'Leer / editar en cursor'} · {track.keys?.length??0} claves</span>
 <button title="Añadir clave de movimiento y nivel en el cursor" onClick={()=>edit(d=>{const t=d.tracks.find(t=>t.id===track.id)!,at=quantize(cursorRef.current,d.fps);t.keys=upsertKey(t.keys??[],at,{...trackPose(t,at),time:at});})}>+◆</button>
 <button title="Quitar clave del cursor" onClick={()=>edit(d=>{const t=d.tracks.find(t=>t.id===track.id)!;t.keys=(t.keys??[]).filter(k=>Math.abs(k.time-cursorRef.current)>frameTicks(d.fps)/2);})}>−◆</button>
 <label>Desenfoque <input aria-label={`Desenfoque de movimiento de ${track.name}`} type="number" min="0" max="1" step=".1" value={track.motionBlurFrames??0} onChange={e=>{const value=Number(e.target.value);if(Number.isFinite(value))edit(d=>{d.tracks.find(t=>t.id===track.id)!.motionBlurFrames=Math.max(0,Math.min(1,value));});}}/></label>
 </div>}
 {track.kind==='audio'&&<div className="pan-label">Panoramización: {track.pan===0?'Centro':track.pan.toFixed(2)}</div>}<div className="track-resize" onPointerDown={e=>resizeTrack(e,track.id)}/></div>)}</div><div className="add-track"><button onClick={()=>edit(d=>d.tracks.unshift(newTrack('video')))}><Plus size={12}/> Video</button><button onClick={()=>edit(d=>d.tracks.push(newTrack('audio')))}><Plus size={12}/> Audio</button></div></div>
   <div className="timeline-viewport"><div className="timeline-scroll" ref={bindTimeline} onScroll={e=>{const headers=e.currentTarget.ownerDocument.getElementById('track-headers');if(headers)headers.scrollTop=e.currentTarget.scrollTop;}}>{/* La herramienta activa decide qué hace el clic sobre el contenido: rectángulo, zoom o lo de siempre. */}<div className={`timeline-content ${fitTimeline?'fit-project':''} ${tool==='selection'?'tool-selection':''} ${tool==='zoom'?'tool-zoom':''} ${tool==='envelope'&&envelopeMode!=='off'?'tool-envelope':''}`} style={{width:timelineWidth,minHeight:'100%'}} onPointerDown={tool==='selection'?marquesina:tool==='zoom'?zoomPointer:undefined} onDragOver={e=>dragOverTimeline(e,null)} onDragLeave={()=>setDropLane(null)} onDrop={e=>dropOnTimeline(e,null)}><div className="ruler" onPointerDown={rulerPointer} title="Clic: cursor · arrastrar: tramo de renderizado · Ctrl/Comando y arrastrar: región de bucle">{Array.from({length:Math.ceil(length/tickStep)+1},(_,i)=><span key={i} className="ruler-tick" style={{left:i*tickStep*zoom}}>{tcShort(ticks(i*tickStep))}</span>)}{p.markers.map(m=><button className="marker" key={m.id} style={{left:seconds(m.time)*zoom}} title={`${m.name} · arrastra con imán (F8) · doble clic para cambiar nombre · clic derecho: opciones`} onPointerDown={e=>dragMarker(e,m.id)} onClick={e=>{if(e.detail===0)seek(m.time,true);}} onDoubleClick={e=>{e.preventDefault();e.stopPropagation();renameMarker(m.id);}} onContextMenu={e=>openContextMenu(e,[{label:'Cambiar nombre del marcador',onSelect:()=>renameMarker(m.id)},{label:'Eliminar marcador',onSelect:()=>edit(d=>{d.markers=d.markers.filter(x=>x.id!==m.id);})}],m.name)}><Flag size={12}/>{m.name}</button>)}{p.region&&<div className="region" title={`Tramo ${tc(p.region.start)} → ${tc(p.region.end)} · arrastra los bordes para ajustarlo · doble clic para quitarlo`} onPointerDown={e=>e.stopPropagation()} onDoubleClick={()=>clearRange()} onContextMenu={e=>{e.preventDefault();clearRange();}} style={{left:seconds(p.region.start)*zoom,width:Math.max(2,seconds(p.region.end-p.region.start)*zoom)}}><span>{seconds(p.region.end-p.region.start).toFixed(2)} s</span><i className="region-handle start" onPointerDown={e=>dragRegion(e,'start')} title="Ajustar el inicio del tramo"/><i className="region-handle end" onPointerDown={e=>dragRegion(e,'end')} title="Ajustar el fin del tramo"/></div>}{p.loopRegion&&<div className={`loop-region ${loop?'active':''}`} title={`Región de bucle ${tc(p.loopRegion.start)} → ${tc(p.loopRegion.end)} · doble clic para quitarla · Mayús+B activa o desactiva la repetición`} onPointerDown={e=>e.stopPropagation()} onDoubleClick={()=>clearLoop()} onContextMenu={e=>{e.preventDefault();clearLoop();}} style={{left:seconds(p.loopRegion.start)*zoom,width:Math.max(2,seconds(p.loopRegion.end-p.loopRegion.start)*zoom)}}><span>{seconds(p.loopRegion.end-p.loopRegion.start).toFixed(2)} s</span><i className="loop-handle start" onPointerDown={e=>dragLoopRegion(e,'start')} title="Ajustar el inicio del bucle"/><i className="loop-handle end" onPointerDown={e=>dragLoopRegion(e,'end')} title="Ajustar el fin del bucle"/></div>}</div>
    {p.tracks.map(track=><div key={track.id} className={`track-lane ${track.kind} ${trackId===track.id?'selected':''} ${dropLane===track.id?'drop-target':''}`} data-track={track.id} data-track-color={resolveTrackColor(track,p.tracks,p.events)} data-compact={track.height<=32} style={{height:track.height,backgroundSize:`${tickStep*zoom}px 100%`}} onPointerDownCapture={playheadGrab} onPointerDown={e=>{if(e.target!==e.currentTarget)return;setTrackId(null);setSelected([]);beginRegionDrag(e,e.currentTarget.getBoundingClientRect());}} onDragOver={e=>dragOverTimeline(e,track.id)} onDragLeave={e=>{if(!(e.relatedTarget instanceof Node)||!e.currentTarget.contains(e.relatedTarget))clearEffectDrop();}} onDrop={e=>dropOnTimeline(e,track.id)}>{track.kind==='video'&&transitionJunctions(p.events.filter(e=>e.trackId===track.id),p.fps).map(({previous,next})=><button key={`${previous.id}:${next.id}`} className={`transition-junction ${next.transition?'has-transition':''} ${junctionTarget===next.id?'selected-junction':''}`} aria-pressed={junctionTarget===next.id} style={{left:seconds(next.start)*zoom,...(junctionTarget===next.id?{background:'#246fa8',borderColor:'#8dcaff',color:'#fff'}:{})}} aria-label={`Transición entre ${previous.name} y ${next.name}`} title={next.transition?`${TRANSITION_LABEL[next.transition]} · clic para cambiar o quitar`:'Agregar transición: clic o arrastra aquí'} onPointerDown={e=>e.stopPropagation()} onClick={()=>{setJunctionTarget(next.id);setSelected([next.id]);setTab('transitions');}} onContextMenu={ev=>openContextMenu(ev,[{label:'Quitar transición',disabled:!next.transition||!!next.locked,onSelect:()=>{const current=pRef.current?.events.find(e=>e.id===next.id);if(!current?.transition||current.locked)return;edit(d=>{const clip=d.events.find(e=>e.id===next.id);if(clip&&!clip.locked){clip.transition=undefined;clip.fadeIn=0;}});setJunctionTarget(null);setStatus('Transición eliminada. Puedes recuperarla con Deshacer.');}}],'Transición entre clips')} onDragOver={e=>{if(e.dataTransfer.types.includes(TRANSITION_DRAG)){e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='copy';e.currentTarget.classList.add('drop-active');}}} onDragLeave={e=>e.currentTarget.classList.remove('drop-active')} onDrop={e=>{if(!e.dataTransfer.types.includes(TRANSITION_DRAG))return;e.preventDefault();e.stopPropagation();e.currentTarget.classList.remove('drop-active');const kind=e.dataTransfer.getData(TRANSITION_DRAG) as TransitionKind;if(TRANSITION_KINDS.includes(kind)){applyTransition(kind,{eventId:next.id,edge:'in',fade:Math.min(ticks(.5),next.duration/2),junction:true});setDropLane(null);}}}>+</button>)}{track.kind==='audio'&&envelopeMode!=='off'&&<EnvelopeLane track={track} mode={envelopeMode} zoom={zoom} height={track.height} onStart={beginEnvelope} onPlayheadPress={playheadPress} onUpdate={(points:AudioPoint[])=>updateEnvelope(track.id,envelopeMode==='volume'?{volumeCurve:points}:{panCurve:points})} onCommit={commitEnvelope}/>}
     {p.events.filter(e=>e.trackId===track.id).map(e=>{const m=mediaById.get(e.mediaId??'');return <TimelineEventRow key={e.id} event={e} media={m} crossfadeIn={crossfadeOverlaps.get(e.id)??0} waveSource={waveformSource(library.current.items.get(e.mediaId??"")?.pcm)} zoom={zoom} trackKind={track.kind} eventColor={resolveEventColor(e,track,p.tracks)} selected={selectedSet.has(e.id)} groupMember={!selectedSet.has(e.id)&&highlighted.has(e.id)} locked={lockedSet.has(e.id)} rendering={rendering} label={`${e.name}, ${tc(e.start)}`} actions={timelineActions.current}/>;})}
    </div>)}{p.region&&(['start','end'] as const).map(edge=><div key={edge} className={`timeline-render-line ${edge}`} data-render-edge={edge} style={{left:seconds(p.region![edge])*zoom}} aria-hidden="true"/>)}{p.markers.map(m=><div key={m.id} className="timeline-marker-line" data-marker-id={m.id} style={{left:seconds(m.time)*zoom}} aria-hidden="true"/>)}<div ref={playheadRef} aria-label="Aguja de edición" className={`playhead ${draggingPlayhead?'dragging':''}`} style={{left:seconds(cursorRef.current)*zoom}} onPointerDown={dragPlayhead} title="Arrastra la aguja para moverla manteniendo el clic: su cabeza, la franja de abajo de la regla, la propia aguja en la regla o la línea sobre los carriles (a menos de unos píxeles de ella)"><i/></div>{playing&&<div ref={playbackHeadRef} className="playback-head" aria-label="Aguja de reproducción" style={{left:seconds(playbackPosition.current)*zoom}}><i/></div>}{marquee&&<div className="marquee-box" style={{left:marquee.left,top:marquee.top,width:marquee.width,height:marquee.height}}/>}</div></div>
   <TimelineScrollbar target={timeline} width={timelineWidth}/></div>
  </section>
  <div className="bottom-toolbar" role="toolbar" aria-label="Controles de la línea de tiempo"><div className="transport"><Tool label="Ir al inicio" onClick={()=>seek(0)}><SkipBack/></Tool><Tool label="Reproducir / detener (Espacio)" onClick={transport}>{playing?<Pause/>:<Play/>}</Tool><Tool label="Pausa (Enter)" onClick={pause}><Pause/></Tool><Tool label="Detener" onClick={()=>seek(startPosition.current)}><Square/></Tool><Tool label="Ir al final" onClick={()=>seek(endTime(p))}><SkipForward/></Tool><Tool label={`Bucle de reproducción (${shortcutLabel('loop')})`} onClick={toggleLoop} active={loop}><Repeat2/></Tool></div><span className="separator"/><Tool label="Dividir (S)" onClick={doSplit}><Scissors/></Tool><Tool label="Eliminar seleccionados" onClick={()=>{edit(d=>removeEvents(d,selected,ripple));setSelected([]);}} disabled={!selected.length}><Trash2/></Tool><Tool label="Ajuste magnético" onClick={()=>setSnap(!snap)} active={snap}><Magnet/></Tool><Tool label="Añadir marcador (M)" onClick={marker}><Flag/></Tool><span className="ripple-label" title="Desplaza los clips posteriores al insertar o eliminar">Rizo</span><Choice label="Modo ripple" value={ripple} onChange={v=>setRipple(v as Ripple)} items={[["off","Desactivado"],["track","Pistas afectadas"],["all","Todas + marcadores"]]}/><span className="ripple-label">Envolvente:</span><span className="button-row">{[['off','Ninguna'],['volume','Volumen'],['pan','Panorámica']].map(([value,label])=><button key={value} className={envelopeMode===value?'active':''} aria-pressed={envelopeMode===value} title={`Mostrar la envolvente de ${label.toLowerCase()} en las pistas de audio`} onClick={()=>setEnvelopeMode(value as EnvelopeMode)}>{label}</button>)}</span><button className="range-button wide" title="Abrir el mezclador" onClick={()=>setDialog('mixer')}>Mezclador</button><span className="range-group" title="Tramo que se puede renderizar por separado"><span className="range-label">Tramo</span><button className="range-button render-snap" aria-label="Imán del tramo de renderizado" aria-pressed={snap} title="Ajustar tramo a clips, cursor y marcadores (F8)" onClick={()=>setSnap(v=>!v)}><Magnet size={12}/></button><button className="range-button" title="Marcar el inicio del tramo en el cursor" aria-label="Marcar inicio del tramo" onClick={markRangeStart}>[</button><button className="range-button" title="Marcar el fin del tramo en el cursor" aria-label="Marcar fin del tramo" onClick={markRangeEnd}>]</button><span className="range-value">{p.region?`${tc(p.region.start)} — ${tc(p.region.end)}`:'arrastra sobre la regla'}</span><button className="range-button wide" title="Ajustar el tramo al conjunto de eventos seleccionados" onClick={rangeFromSelection} disabled={!selected.length}>Desde selección</button><button className="range-button wide" title="Quitar el tramo" onClick={clearRange} disabled={!p.region}>Quitar</button></span><span className="range-group loop-group" title="Región de bucle: la parte que se repite al reproducir. Es independiente del tramo de renderizado."><span className="range-label">Bucle</span><button className="range-button" title="Marcar el inicio del bucle en el cursor (L)" aria-label="Marcar inicio del bucle" onClick={markLoopStart}>Inicio</button><button className="range-button" title="Marcar el fin del bucle en el cursor (Mayús+L)" aria-label="Marcar fin del bucle" onClick={markLoopEnd}>Fin</button><span className="range-value">{p.loopRegion?`${tc(p.loopRegion.start)} → ${tc(p.loopRegion.end)}`:'Ctrl/Comando y arrastrar'}</span><button className="range-button wide" title="Copiar el tramo de renderizado a la región de bucle (menú Insertar)" aria-label="Copiar el tramo al bucle" onClick={loopFromRegion} disabled={!p.region}>Desde tramo</button><button className={`range-button wide ${loop?'loop-live':''}`} title="Activar o desactivar la repetición (Mayús+B)" aria-pressed={loop} aria-label="Activar el bucle" onClick={toggleLoop}>{loop?'Repitiendo':'Repetir'}</button><button className="range-button wide" title="Quitar la región de bucle (Mayús+U)" aria-label="Quitar el bucle" onClick={clearLoop} disabled={!p.loopRegion}>Quitar</button></span><span className="grow"/><div className="workspace-zoom"><Tool label="Alejar" onClick={()=>zoomAt(1/1.3)}><ZoomOut/></Tool><Range label="Zoom horizontal" value={zoom} min={minimumTimelineZoom(timelineSpan,timelineViewport)} max={400} step={minimumTimelineZoom(timelineSpan,timelineViewport)/100} onChange={zoomTo}/><Tool label="Acercar" onClick={()=>zoomAt(1.3)}><ZoomIn/></Tool><Tool label="Ayuda" onClick={()=>setDialog('help')}><HelpCircle/></Tool></div></div>
   </>}>
     <TabsContent value="media" className="media-content"><aside className="media-tree">{mediaCategories.map(([v,label,Icon])=><button key={v} aria-pressed={filter===v} className={filter===v?'selected':''} onClick={()=>setFilter(v)}><Icon size={15}/>{label}</button>)}{filter==='missing'&&<button className="media-retry" title="Vuelve a importar los medios que tengan copia guardada en este equipo, sin pedirte los archivos" onClick={()=>void restoreMissingMedia()}>Reintentar copias guardadas</button>}</aside><div className="media-grid" tabIndex={0} aria-label="Medios de proyecto">{visibleMedia.map(m=><button key={m.id} className={`media-item ${mediaSelected===m.id?'selected':''} ${!restoringMedia&&!library.current.items.has(m.id)&&m.kind!=='subtitle'?'missing':''}`} data-media-id={m.id} onClick={()=>setMediaSelected(m.id)} onDoubleClick={()=>insertMedia(m)} draggable onDragStart={e=>e.dataTransfer.setData('application/corte15-media',m.id)} title={`${m.name}\n${m.kind==='subtitle'?'Subtítulos · doble clic para llevarlos a la línea de tiempo':m.mime}\n${m.kind==='subtitle'?`${m.text?.split('\n\n').length??0} líneas`:`${m.width}×${m.height} · ${seconds(m.duration).toFixed(2)} s`}${m.sourcePath?`\nOrigen: ${m.sourcePath}`:''}`}><div className="thumb">{m.kind==='subtitle'?<Type size={36}/>:m.thumbnail?<img src={m.thumbnail} alt=""/>:m.kind==='video'?<Film size={36}/>:m.kind==='image'?<Palette size={36}/>:<Music size={36}/>}<small>{tc(m.duration)}</small></div><span>{m.name}</span>{!library.current.items.has(m.id)&&m.kind!=='subtitle'&&<em>{restoringMedia?'Cargando…':'Revincular'}</em>}{m.kind==='subtitle'&&<em className="subtitle-badge">{m.textTemplate?'Texto generado':'Subtítulos'}</em>}</button>)}{!p.media.length?<div className="empty-library"><Import size={26} aria-hidden="true"/><p>Arrastra tus archivos aquí</p><small>Vídeo, audio, imágenes o subtítulos</small><button onClick={()=>{setFilter('all');setSearch('');fileInput.current?.click();}}><Plus size={15}/>Importar medios</button></div>:!visibleMedia.length&&<div className="empty-library"><Search size={22}/><p>{filter==='missing'&&!search?'No faltan archivos':'No hay medios que coincidan'}</p><button onClick={()=>{setFilter('all');setSearch('');}}>Mostrar todos los medios</button></div>}</div></TabsContent>
     <TabsContent value="explorer" className="catalog"><h3>Explorador local</h3><p>El navegador permite acceder a los archivos que selecciones.</p><button onClick={()=>fileInput.current?.click()}>Seleccionar archivos→</button><p>También puedes arrastrar archivos desde el explorador de tu sistema.</p></TabsContent>
     <TabsContent value="transitions" className="catalog"><h3>Transiciones</h3><div className="transition-targets" role="group" aria-label="Destino de la transición"><button aria-pressed={!junctionTarget} onClick={()=>setJunctionTarget(null)}>Afectar a la entrada del vídeo</button><button aria-pressed={!!junctionTarget} onClick={chooseTransitionJunction}>Afectar a &lt;+&gt; (línea del tiempo)</button></div>{junctionTarget&&<div className="junction-settings"><strong>Transición en el corte seleccionado</strong><label> Duración (s) <input type="number" min="0.05" max="5" step="0.05" value={junctionSeconds} onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n))setJunctionSeconds(Math.max(.05,Math.min(5,n)));}}/></label><button onClick={()=>{edit(d=>{const e=d.events.find(e=>e.id===junctionTarget);if(e&&!e.locked){e.transition=undefined;e.fadeIn=0;}});setJunctionTarget(null);}}>Quitar transición</button><button onClick={()=>setJunctionTarget(null)}>Salir del corte</button><small>Elige un efecto. Mantiene el último fotograma saliente durante la entrada; no desplaza el audio.</small></div>}{['Premium',...TRANSITION_GROUPS.filter(g=>g!=='Premium')].map(group=><div key={group}><h4>{group}</h4><div className="preset-list">{TRANSITION_KINDS.filter(kind=>TRANSITION_GROUP[kind]===group).map(kind=><button key={kind} draggable title={`${TRANSITION_NOTE[kind]??''}\nArrástrala sobre un clip: su mitad izquierda la pone de entrada y su mitad derecha, en el corte con el siguiente o como salida.`} onDragStart={e=>{e.dataTransfer.setData(TRANSITION_DRAG,kind);e.dataTransfer.effectAllowed='copy';}} onClick={()=>applyTransition(kind)}><PresetPreview kind="transition" id={kind}/><span>{TRANSITION_LABEL[kind]}</span></button>)}</div></div>)}<p>{selectedEvent&&selectedEvent.kind!=='audio'?`Clic: se aplica a «${selectedEvent.name}» como su entrada y dura lo que su fundido de entrada (${seconds(selectedEvent.fadeIn).toFixed(2)} s). Arrastre: suéltala sobre la mitad izquierda de un clip para su entrada, o sobre la mitad derecha para el corte con el siguiente (o su salida si no hay ninguno).`:'Arrastra una transición sobre un clip de la línea de tiempo, o selecciona un evento de vídeo, imagen, texto o color para aplicarla con un clic.'}</p><button disabled={!selectedEvent} onClick={()=>edit(d=>{const e=d.events.find(x=>x.id===selected[0]);if(e){e.fadeIn=Math.min(ticks(1),e.duration/2);e.fadeOut=Math.min(ticks(1),e.duration/2);}})}>Aplicar entrada y salida de 1 s (fundido cruzado)</button></TabsContent>
     <TabsContent value="animations" className="catalog"><AnimationsPanel onApply={applyMotion}/></TabsContent>
     <TabsContent value="audio-presets" className="catalog audio-preset-panel">
      <header className="audio-preset-heading"><h3>Presets de audio</h3><p>Mejora tu voz en un paso. Arrastra un preset al audio o selecciona tus clips y pulsa una tarjeta.</p></header>
      <div className="audio-preset-grid">{AUDIO_PRESETS.map((preset,index)=><button key={preset.id} className="voice-preset-card" draggable={voiceProgress===null} onDragStart={e=>{e.dataTransfer.setData(VOICE_DRAG,preset.id);e.dataTransfer.effectAllowed='copy';}} onDragEnd={clearEffectDrop} onClick={()=>{if(preset.id!=='sound-removal-v1')void applyVoicePreset(selected,preset.id);}} onDoubleClick={()=>{if(preset.id==='sound-removal-v1')void applyVoicePreset(selected,preset.id);}} disabled={busy||rendering}>
       <span className="audio-preset-category">{preset.id==='sound-removal-v1'?'ELIMINACIÓN POR MUESTRA':preset.id===VOICE_PRESET_ID?'COLOR Y PRESENCIA':'LIMPIEZA DE VOZ'}</span><strong>{preset.name}</strong><span className="audio-preset-description">{preset.description}</span><small>{preset.detail}</small><span className="audio-preset-action">{preset.id==='sound-removal-v1'?'Arrastrar al audio · Doble clic para abrir':'Arrastrar al audio · Clic para aplicar'}</span>
      </button>)}</div>
      {voiceProgress!==null&&<div className="audio-preset-progress" role="status"><span>Procesando audio · {Math.round(voiceProgress*100)} %</span><progress max={1} value={voiceProgress}/><button onClick={()=>voiceAbort.current?.abort()}>Cancelar</button></div>}
      <footer className="audio-preset-footer"><button disabled={!p.events.some(e=>selected.includes(e.id)&&e.audioPreset)||busy} onClick={removeVoicePreset}>Quitar todos los presets de la selección</button><span>Se conservan los recortes, fundidos y volumen.</span></footer>
      <details className="audio-preset-help"><summary>Cómo se procesa tu audio</summary><p>Los presets se acumulan en el orden de aplicación. En Propiedades del recurso → Presets de audio puedes quitar cada uno. Al quitarlo, se recalculan los restantes desde el original.</p><p>Voz Andrés utiliza tu curva personalizada. Voz limpia atenúa ruido constante y respiraciones suaves; no separa otras voces ni garantiza eliminar sonidos superpuestos.</p></details>
     </TabsContent>
     <TabsContent value="effects" className="catalog"><h3>Efectos de video</h3><div className="preset-list">{EFFECT_KINDS.map(kind=><button key={kind} draggable title={`${EFFECT_DESCRIPTION[kind]} · Arrastra sobre un clip para aplicar.`} onDragStart={e=>{e.dataTransfer.setData(EFFECT_DRAG,kind);e.dataTransfer.effectAllowed='copy';}} onDragEnd={clearEffectDrop} onClick={()=>applyEffectToSelected(kind)}><PresetPreview kind="effect" id={kind}/><span>{EFFECT_LABEL[kind]}</span></button>)}</div><p>{selectedEvent&&selectedEvent.kind!=='audio'?`Se añaden al evento «${selectedEvent.name}»; se ordenan y se ajustan en su ventana de efectos.`:'Arrastra un efecto sobre un clip de vídeo, imagen, texto o color; también puedes seleccionar un clip y hacer clic en el efecto.'}</p></TabsContent>
     <TabsContent value="generators" className="catalog"><div className="preset-list"><button draggable onDragStart={e=>{e.dataTransfer.setData(GENERATOR_DRAG,'adjustment');e.dataTransfer.effectAllowed='copy';}} onDragEnd={()=>setDropLane(null)} onClick={addAdjustmentLayer} title="Afecta a las pistas inferiores durante su duración. Añade efectos o usa Panoramización y recorte."><span style={{fontSize:32,color:"#8ed8ff"}}>ƒx</span><span>Capa de efectos</span></button><button draggable onDragStart={e=>{e.dataTransfer.setData(GENERATOR_DRAG,'text');e.dataTransfer.effectAllowed='copy';}} onDragEnd={()=>setDropLane(null)} onClick={()=>generator('text')}><PresetPreview kind="text" id="tiktok-clasico"/><span>Títulos y texto</span></button>{GENERATOR_ITEMS.map(([kind,label])=><button key={kind} draggable onDragStart={e=>{e.dataTransfer.setData(GENERATOR_DRAG,kind);e.dataTransfer.effectAllowed='copy';}} onDragEnd={()=>setDropLane(null)} onClick={()=>addGenerator(kind as GeneratorKind)}><PresetPreview kind="generator" id={kind}/><span>{label}</span></button>)}</div></TabsContent>
  </DockWorkspace>
  <footer className="statusbar"><span role="status" title={status}>{busy?'\u2026 ':''}{status}</span><span>{p.events.length} eventos · {p.tracks.length} pistas · {tc(endTime(p))}</span><span className="range-status">{p.region?`Tramo ${tc(p.region.start)} → ${tc(p.region.end)}`:'Sin tramo'}</span><span className="loop-status">{p.loopRegion?`Bucle ${tc(p.loopRegion.start)} → ${tc(p.loopRegion.end)}${loop?' (activo)':''}`:loop?'Bucle activo sin zona: repite el proyecto entero':'Sin bucle'}</span></footer>
  <Dialog modal={false} open={closePrompt} onOpenChange={value=>{if(!closing)setClosePrompt(value);}}><DialogContent ref={restoreWorkspaceWindow} data-window="close-project" className="editor-dialog" showCloseButton={!closing}><DialogTitle>¿Guardar los cambios antes de cerrar?</DialogTitle><DialogDescription>Tu proyecto tiene cambios sin guardar. Guarda para actualizar tu archivo o cancela para seguir editando.</DialogDescription><div className="dialog-actions"><button disabled={closing} onClick={()=>setClosePrompt(false)}>Cancelar</button><button className="danger-action" disabled={closing} onClick={()=>void finishClose(false)}>Cerrar sin guardar</button><button className="primary-action" disabled={closing} onClick={()=>void finishClose(true)}>{closing?'Cerrando…':'Guardar y cerrar'}</button></div></DialogContent></Dialog>
  {recordingOpen&&<VoiceRecorder restoreKey={recorderRestore} onClose={closeRecorder} onInsert={insertRecording}/>}
   {desktopCaptureFrame&&<ScreenCaptureCrop file={desktopCaptureFrame} onInsert={addScreenCapture} onClose={()=>setDesktopCaptureFrame(null)}/>}
   {screenOpen&&<ScreenRecorder restoreKey={screenRestore} onClose={closeScreenRecorder} onInsert={insertScreenRecording}/>}
  <Dialog modal={false} open={!!mergeIds} onOpenChange={open=>{if(!open&&!rendering)setMergeIds(null);}}><DialogContent ref={restoreWorkspaceWindow} data-window="merge" className="editor-dialog" showCloseButton={!rendering} aria-describedby="merge-description">
   <DialogTitle>Unir en un solo vídeo</DialogTitle>
   <DialogDescription id="merge-description">Crea un archivo con los recursos seleccionados y su audio vinculado, respetando efectos, transiciones, solapamientos y huecos. Después podrás aplicar Panoramización y recorte a todo el conjunto.</DialogDescription>
   <label className="field">Nombre del vídeo<input aria-label="Nombre del vídeo unido" value={mergeName} disabled={rendering} onChange={e=>setMergeName(e.target.value)}/></label>
   <p>Los efectos quedan incorporados al vídeo. Se guardará una copia del proyecto anterior en «Tus proyectos» y podrás deshacer la unión. No se incluyen recursos sin seleccionar; las zonas transparentes se convierten en negro.</p>
   {progress&&<><progress aria-label="Progreso de la unión" max={Math.max(1,progress.total)} value={progress.done}/><p>{progress.done} / {progress.total} fotogramas · {Math.round(progress.elapsedMs/1000)} s</p></>}
   {mergeError&&<p role="alert">{mergeError}</p>}
   <div className="dialog-actions">{rendering?<button onClick={()=>abort.current?.abort()}>Cancelar unión</button>:<><button onClick={()=>setMergeIds(null)}>Cerrar</button><button className="primary-action" onClick={()=>void mergeSelectedVideo()}>Crear vídeo unido</button></>}</div>
  </DialogContent></Dialog>
  {soundTarget&&<SoundRemovalDialog {...soundTarget} applying={voiceProgress!==null} progress={voiceProgress} onCancel={()=>voiceAbort.current?.abort()} onClose={()=>setSoundTarget(null)} onApply={async settings=>{
   const event=pRef.current?.events.find(e=>e.id===soundTarget.id);
   if(event?.mediaId!==soundTarget.mediaId){setStatus('El recurso cambió. Vuelve a abrir el eliminador.');return false;}
   return await changeVoicePresets([soundTarget.id],chain=>[...chain,{id:'sound-removal-v1',settings}]);
  }}/>}
  {fxOpen&&(panelEvent||panelTrack)&&<EffectsPanel track={!!panelTrack} onClose={()=>setDialog('')}>
    <EffectsWindow key={panelId} monitor={canvas.current} onPause={pause} project={p} library={library.current} time={cursor}
      scope={panelTrack?'track':'event'}
      event={panelEvent??{...newEvent(panelTrack!.id,'color'),id:panelTrack!.id,name:panelTrack!.name,effects:panelTrack!.effects??[]}}
      onChange={patch=>edit(d=>{
        const item=panelTrack?d.tracks.find(t=>t.id===panelId):d.events.find(e=>e.id===panelId);
        if(item)item.effects=patch.effects;
      })}
      onClose={()=>setDialog('')}/>
  </EffectsPanel>}
  <Dialog modal={false} open={!!dialog&&!fxOpen} onOpenChange={v=>{if(!v&&!rendering)setDialog('');}}><DialogContent ref={restoreWorkspaceWindow} key={dialog} data-window={dialog} className={`editor-dialog ${dialog==='event'||dialog==='titles'||dialog==='generator'?'wide-dialog':''} ${floating?'floating-dialog':''}`} showCloseButton={!rendering&&!floating} aria-describedby="dialog-description"><WindowHeading name={dialog} floating={floating}/>
   {dialog==='markerName'&&markerEdit&&<form onSubmit={e=>{e.preventDefault();saveMarkerName();}}><label className="field">Nombre del marcador<input autoFocus aria-label="Nombre del marcador" maxLength={200} value={markerEdit.name} onFocus={e=>e.currentTarget.select()} onChange={e=>setMarkerEdit({...markerEdit,name:e.target.value})}/></label><div className="dialog-actions"><button type="button" onClick={()=>setDialog('')}>Cancelar</button><button className="primary-action" type="submit" disabled={!markerEdit.name.trim()}>Guardar nombre</button></div></form>}
   {dialog==='workspaces'&&<WorkspacePresets workspace={workspace} onApplied={name=>{setDialog('');setStatus('Espacio de trabajo · '+name);}}/>}
   {dialog==='clean'&&<ProjectCleanup onClose={()=>setDialog('')} onClean={()=>{afterProjectCleanup();setDialog('');}}/>}
   {dialog==='new'&&<><p>Guarda el proyecto actual antes de continuar si quieres conservar los últimos cambios.</p><div className="dialog-actions"><button onClick={save}>Guardar actual</button><button className="primary-action" onClick={()=>{setDialog('');void startNewProject(true);}}>Crear proyecto vacío</button></div></>}
   {dialog==='project'&&<><section className="settings-section"><h3>Formato del proyecto</h3><label className="field"><span>Nombre</span><input value={p.name} onChange={e=>edit(d=>{d.name=e.target.value;})}/></label><div className="template-row"><span className="range-label">Plantilla</span><Choice label="Plantilla de proyecto" value={detectTemplate(p)} items={templateItems()} onChange={applyTemplate}/></div>{templateById(detectTemplate(p))?<p className="export-plan"><strong>{templateById(detectTemplate(p))!.name}</strong> · {describeFormat(p)}. {templateById(detectTemplate(p))!.note}</p>:<p className="export-plan">Formato personalizado: {describeFormat(p)}. Elige una plantilla para empezar con las medidas de TikTok, Reels, Shorts, YouTube, cine o audio.</p>}<div className="form-grid"><Field label="Ancho" value={p.width} min={16} max={7680} step={2} onChange={v=>edit(d=>{d.width=Math.round(v/2)*2;})}/><Field label="Alto" value={p.height} min={16} max={4320} step={2} onChange={v=>edit(d=>{d.height=Math.round(v/2)*2;})}/><label className="field">Fotogramas por segundo<Choice label="FPS del proyecto" value={fpsValue(p)} items={fpsOptions} onChange={v=>edit(d=>{d.fps=readFps(v);})}/></label><label className="field">Audio<Choice label="Frecuencia de audio" value={String(p.sampleRate)} items={[["48000","48 000 Hz"],["44100","44 100 Hz"]]} onChange={v=>edit(d=>{d.sampleRate=Number(v);})}/></label><label className="field">Formato de timecode<Choice label="Formato de timecode" value={p.timecodeFormat??'non-drop'} items={TIMECODE_FORMATS.map(format=>[format,TIMECODE_LABEL[format]])} onChange={v=>edit(d=>{d.timecodeFormat=v as TimecodeFormat;})}/></label></div><p><small>{TIMECODE_NOTE[p.timecodeFormat??'non-drop']}{effectiveNote(p)}</small></p></section><section className="settings-section"><h3>Guardado y recuperación</h3><Check checked={cacheMedia} onChange={setCacheMedia}>Conservar medios para recuperar y guardar proyectos</Check><p>Usa Guardar para actualizar «Tus proyectos». La copia temporal se borra al cerrar la app de escritorio normalmente. Conserva los vídeos originales para volver a vincularlos al archivo .SNLPRO.</p><small>{storageInfo}</small><div className="save-options"><button className="primary-action" onClick={save}>Guardar proyecto</button></div></section></>}
   {dialog==='event'&&panelEvent&&<><EventProperties audioPresets={<section className="property-group"><h3>Presets activos</h3><p className="resource-hint">Se aplican de arriba hacia abajo. Quitar un preset conserva los demás y el audio original.</p><ol className="active-audio-presets">{audioPresetChain(panelEvent).map((step,index)=><li key={`${index}-${audioPresetId(step)}`}><span><small>{index+1} · Activo</small><strong>{AUDIO_PRESETS.find(item=>item.id===audioPresetId(step))!.name}</strong></span><button disabled={busy||rendering||lockedIds(p).has(panelEvent.id)} aria-label={`Quitar ${AUDIO_PRESETS.find(item=>item.id===audioPresetId(step))!.name}`} onClick={()=>void changeVoicePresets([panelEvent.id],chain=>chain.filter((_,i)=>i!==index))}>Quitar</button></li>)}</ol>{!panelEvent.audioPreset&&<p>No hay presets activos. Añádelos desde la biblioteca de Presets de audio.</p>}{voiceProgress!==null&&<div role="status"><p>Actualizando audio · {Math.round(voiceProgress*100)} %</p><progress max={1} value={voiceProgress}/><button onClick={()=>voiceAbort.current?.abort()}>Cancelar procesamiento</button></div>}{panelEvent.audioPreset&&<button disabled={busy||rendering||lockedIds(p).has(panelEvent.id)} onClick={()=>void changeVoicePresets([panelEvent.id],()=>[])}>Quitar todos los presets</button>}{panelEvent.audioPreset&&<button disabled={busy||rendering||lockedIds(p).has(panelEvent.id)} onClick={()=>void changeVoicePresets([panelEvent.id],chain=>chain)}>Volver a procesar desde el original</button>}</section>} project={p} event={panelEvent} media={panelEvent.mediaId?p.media.find(m=>m.id===panelEvent.mediaId):undefined} onChange={updateEvent} onSwitch={(key,value)=>setSwitch(panelEvent,key,value)} onResample={mode=>setResample(panelEvent,mode)} onSpeed={v=>edit(d=>{for(const e of d.events.filter(e=>linkedIds(d,[panelEvent.id]).includes(e.id))){e.duration=Math.round(e.duration*e.speed/v);e.speed=v;e.fadeIn=Math.min(e.fadeIn,e.duration);e.fadeOut=Math.min(e.fadeOut,e.duration);}})} onAccept={()=>setDialog('')} onCancel={cancelEventDialog} timing={<section><h3>Evento</h3>{panelEvent.adjustmentLayer&&<p>Capa de efectos: modifica las pistas inferiores durante su duración. Usa Panoramización y recorte para animar el zoom; la opacidad controla la intensidad del ajuste.</p>}{panelEvent.kind==='text'&&<button className="wide-button" onClick={()=>setDialog('titles')}>Abrir el editor de títulos y texto→</button>}{panelEvent.kind!=='audio'&&<button className="wide-button" onClick={()=>setDialog('effects')}>Efectos de vídeo→ ({panelEvent.effects?.length??0} en la pila)</button>}{panelEvent.kind!=='audio'&&!panelEvent.adjustmentLayer&&<><label className="field">Transición de entrada<Choice label="Transición de entrada" value={panelEvent.transition??'none'} items={[['none','Ninguna'],...TRANSITION_KINDS.map(kind=>[kind,TRANSITION_LABEL[kind]] as [string,string])]} onChange={v=>updateEvent({transition:v==='none'?undefined:(v as TransitionKind)})}/></label>{panelEvent.transition&&!(panelEvent.fadeIn>0)&&<p className="export-warning" role="alert">La transición dura lo que el fundido de entrada: ponle entrada (más abajo) o se verá un corte seco.</p>}{panelEvent.transition&&TRANSITION_NOTE[panelEvent.transition]&&<p><small>{TRANSITION_NOTE[panelEvent.transition]}</small></p>}</>}{panelEvent.kind==='color'&&!panelEvent.adjustmentLayer&&<div className="form-grid"><label className="field">Color<input type="color" aria-label="Color del generador" value={panelEvent.color} onChange={e=>updateEvent({color:e.target.value})}/></label><label className="field">Generador<Choice label="Generador de medios" value={panelEvent.generator?.kind??'solid'} items={GENERATOR_ITEMS} onChange={v=>updateEvent({generator:{...(panelEvent.generator??mediaGenerator('solid',panelEvent.color)),kind:v as GeneratorKind}})}/></label><label className="field">Segundo color<input type="color" aria-label="Segundo color del generador" value={panelEvent.generator?.color2??'#101010'} onChange={e=>updateEvent({generator:{...(panelEvent.generator??mediaGenerator('solid',panelEvent.color)),color2:e.target.value}})}/></label><Field label="Ángulo del degradado (°)" value={panelEvent.generator?.angle??0} min={-360} max={360} step={5} onChange={v=>updateEvent({generator:{...(panelEvent.generator??mediaGenerator('solid',panelEvent.color)),angle:v}})}/><Field label="Tamaño de celda (px)" value={panelEvent.generator?.size??24} min={2} max={400} step={1} onChange={v=>updateEvent({generator:{...(panelEvent.generator??mediaGenerator('solid',panelEvent.color)),size:v}})}/></div>}<Field label="Inicio (s)" value={seconds(panelEvent.start)} min={0} step={.01} onChange={v=>edit(d=>{const ids=linkedIds(d,[panelEvent.id]);const delta=quantize(ticks(v),p.fps)-panelEvent.start;const safe=Math.max(delta,-Math.min(...d.events.filter(e=>ids.includes(e.id)).map(e=>e.start)));for(const e of d.events)if(ids.includes(e.id))e.start+=safe;})}/><Field label="Duración (s)" value={seconds(panelEvent.duration)} min={seconds(frameTicks(p.fps))} step={.01} onChange={v=>edit(d=>trim(d,panelEvent.id,'right',quantize(ticks(v),p.fps)-panelEvent.duration,ripple))}/><Field label="Entrada (s)" value={seconds(panelEvent.fadeIn)} min={0} max={seconds(panelEvent.duration)} step={.1} onChange={v=>updateEvent({fadeIn:ticks(v)})}/><Field label="Salida (s)" value={seconds(panelEvent.fadeOut)} min={0} max={seconds(panelEvent.duration)} step={.1} onChange={v=>updateEvent({fadeOut:ticks(v)})}/><Field label="Ganancia de audio" value={panelEvent.gain} min={0} max={2} step={.05} onChange={v=>updateEvent({gain:v})}/></section>} framing={<section><h3>Pan/Crop · transformación 2D</h3><button className="wide-button" onClick={()=>setDialog('pancrop')}>Abrir la ventana de Panoramización y recorte (con claves y asas)→</button>{(['x','y','scale','rotation','opacity','crop'] as const).map((key,i)=><Field key={key} label={['Posición X (fracción)','Posición Y (fracción)','Escala','Rotación °','Opacidad','Recorte uniforme'][i]} value={panelEvent.transform[key]} min={key==='scale'?.05:key==='opacity'||key==='crop'?0:undefined} max={key==='opacity'?1:key==='crop'?.45:undefined} step={key==='rotation'?1:.01} onChange={v=>updateEvent({transform:{...panelEvent.transform,[key]:v}})}/>)}<button onClick={()=>updateEvent({keys:[...panelEvent.keys.filter(k=>k.time!==Math.max(0,cursor-panelEvent.start)),{...panelEvent.transform,time:Math.max(0,Math.min(panelEvent.duration,cursor-panelEvent.start))}]})}>Añadir clave en cursor</button><small>{panelEvent.keys.length} claves · interpolación lineal</small>{panelEvent.keys.map((k,i)=><button key={i} className="key-chip" title="Eliminar clave" onClick={()=>updateEvent({keys:panelEvent.keys.filter((_,j)=>j!==i)})}>{seconds(k.time).toFixed(2)} s —</button>)}</section>} color={<section><h3>Color y contenido</h3><Field label="Brillo" value={panelEvent.brightness} min={0} max={3} step={.05} onChange={v=>updateEvent({brightness:v})}/><Field label="Contraste" value={panelEvent.contrast} min={0} max={3} step={.05} onChange={v=>updateEvent({contrast:v})}/><Field label="Saturación" value={panelEvent.saturation} min={0} max={3} step={.05} onChange={v=>updateEvent({saturation:v})}/><Field label="Tono °" value={panelEvent.hue} min={-180} max={180} onChange={v=>updateEvent({hue:v})}/>{(panelEvent.kind==='text'||panelEvent.kind==='color')&&!panelEvent.adjustmentLayer&&<label className="field">Color<input type="color" value={panelEvent.color} onChange={e=>updateEvent({color:e.target.value})}/></label>}{panelEvent.kind==='text'&&<><textarea aria-label="Texto del título" rows={3} value={panelEvent.text} onChange={e=>updateEvent({text:e.target.value})}/><label className="field">Fuente<Choice label="Fuente del texto" value={panelEvent.font} items={[["Arial","Arial"],["Georgia","Georgia"],["Verdana","Verdana"],["Courier New","Courier New"]]} onChange={v=>updateEvent({font:v})}/></label><Field label="Tamaño" value={panelEvent.fontSize} min={8} max={500} onChange={v=>updateEvent({fontSize:v})}/><Choice label="Alineación del texto" value={panelEvent.align} items={[["left","Izquierda"],["center","Centro"],["right","Derecha"]]} onChange={v=>updateEvent({align:v as Event['align']})}/></>}</section>} selectionActions={<div className="dialog-actions"><button onClick={()=>group()}>Agrupar selección</button><button onClick={()=>group(true)}>Desagrupar vinculados</button><button onClick={()=>{doSplit();setDialog('');}}>Dividir en cursor</button></div>}/></>}

   {dialog==='trackbuttons'&&panelTrack&&<><p>El menú ☰ siempre estará disponible.</p><div className="track-options">{TRACK_BUTTONS.map(([id,label])=><Check key={id} checked={(panelTrack.visibleButtons??DEFAULT_TRACK_BUTTONS).includes(id)} onChange={checked=>{const buttons=panelTrack.visibleButtons??DEFAULT_TRACK_BUTTONS;updateTrack({visibleButtons:checked?[...buttons.filter(b=>b!==id),id]:buttons.filter(b=>b!==id)});}}>{label}</Check>)}</div><div className="dialog-actions"><button onClick={()=>updateTrack({visibleButtons:[...DEFAULT_TRACK_BUTTONS]})}>Restablecer botones</button><button className="primary-action" onClick={()=>setDialog('')}>Cerrar</button></div></>}
   {dialog==='track'&&panelTrack&&<><label className="field">Nombre<input value={panelTrack.name} onChange={e=>updateTrack({name:e.target.value})}/></label><label className="field">Color en la línea de tiempo<Choice label="Color de la pista" value={panelTrack.color??'auto'} items={[['auto','Automático (según tipo)'],...TRACK_COLORS.map(item=>[item.id,item.label] as [string,string])]} onChange={v=>updateTrack({color:v==='auto'?undefined:(v as TrackColor)})}/></label>{panelTrack.kind==='audio'?<><Field label="Volumen" value={panelTrack.gain} min={0} max={2} step={.05} onChange={v=>updateTrack({gain:v})}/><Field label="Panorámica (−1 izquierda, +1 derecha)" value={panelTrack.pan} min={-1} max={1} step={.1} onChange={v=>updateTrack({pan:v})}/></>:<>{(['x','y','scale','rotation','opacity'] as const).map(key=><Field key={key} label={{x:'Posición horizontal (X)',y:'Posición vertical (Y)',scale:'Escala (1 = tamaño original)',rotation:'Rotación (°)',opacity:'Opacidad (0 a 1)'}[key]} value={panelTrack.transform[key]} min={key==='scale'?.05:key==='opacity'?0:undefined} max={key==='opacity'?1:undefined} step={.05} onChange={v=>updateTrack({transform:{...panelTrack.transform,[key]:v}})}/>)}</>}<button className="wide-button" onClick={()=>setDialog('trackmotion')}>Movimiento de pista →</button><div className="dialog-actions"><button onClick={()=>moveTrack(panelTrack.id,-1)}>Subir pista</button><button onClick={()=>moveTrack(panelTrack.id,1)}>Bajar pista</button></div><button className="danger-action" onClick={()=>{const id=panelTrack.id;edit(d=>{d.events=d.events.filter(e=>e.trackId!==id);d.tracks=d.tracks.filter(t=>t.id!==id);});setTrackId(null);setDialog('');setStatus('Pista eliminada con sus eventos. Puedes deshacerlo con Ctrl/Cmd+Z.');}}>Eliminar pista y eventos (se puede deshacer)</button></>}
   {dialog==='pancrop'&&panelEvent&&<PanCropWindow onEventChange={updateEvent} onPause={pause} eventId={panelEvent.id} project={p} library={library.current} time={cursor} duration={panelEvent.duration} eventStart={panelEvent.start} pose={pose(panelEvent,cursor)} mask={panelEvent.mask} keys={panelEvent.keys} source={cropSource} label={`${panelEvent.name} · ${tc(panelEvent.start)}`} maskPath={panelEvent.maskPath} presets={p.panCropPresets} onPresets={list=>edit(d=>{d.panCropPresets=list;})} stretchFill={panelEvent.stretchFill} onStretchFill={v=>updateEvent({stretchFill:v})} maintainAspect={panelEvent.maintainAspect} onMaintainAspect={v=>edit(d=>{for(const e of d.events)if(linkedIds(d,[panelEvent.id]).includes(e.id))e.maintainAspect=v;})} smoothness={panelEvent.keySmoothness??100} onSmoothness={v=>updateEvent({keySmoothness:v})} onBeginMask={beginMask} onMaskPath={changeMaskPath} onPose={next=>updateEvent({transform:next})} onMask={mask=>updateEvent({mask})} onKeys={keys=>updateEvent({keys})} onSeek={seek} onClose={()=>setDialog('')}/>}
   {dialog==='trackmotion'&&panelTrack&&<PanCropWindow project={p} library={library.current} time={cursor} duration={Math.max(1,endTime(p))} eventStart={0} pose={trackPose(panelTrack,cursor)} keys={panelTrack.keys??[]} source={null} label={`Movimiento de pista · ${panelTrack.name}`} allowCrop={false} onBeginMask={()=>{}} onMaskPath={()=>{}} onPose={next=>updateTrack({transform:next})} onMask={()=>{}} onKeys={keys=>updateTrack({keys})} onSeek={seek} onClose={()=>setDialog('')}/>}
   {dialog==='generator'&&panelEvent&&panelEvent.kind==='color'&&!panelEvent.adjustmentLayer&&<GeneratorEditor project={p} event={panelEvent} library={library.current} onChange={updateEvent} onClose={()=>setDialog('')}/>}
   {dialog==='titles'&&panelEvent&&<TitlesWindow project={p} library={library.current} event={panelEvent} onApplyPresetTrack={id=>edit(d=>{d.events=d.events.map(e=>e.kind==='text'&&e.trackId===panelEvent.trackId&&!e.locked?applyTextPreset(e,id):e);})} onChange={updateEvent} onClose={()=>setDialog('event')}/>}

   {dialog==='mixer'&&<Mixer project={p} onTrack={(id,change)=>updateEnvelope(id,change)} onBus={changeBus} onAddBus={()=>edit(d=>{d.buses=[...(d.buses??[]),newBus(`Bus ${String.fromCharCode(65+(d.buses?.length??0))}`)];})} onRemoveBus={removeBus} onMaster={changeMaster} onClose={()=>setDialog('')}/>}
   {dialog==='trimmer'&&panelMedia&&<Trimmer library={library.current} media={panelMedia} at={cursor} onEdit={spec=>{const media=panelMedia;const at=cursor;edit(d=>{const ids=threePointEdit(d,media,{inPoint:spec.inPoint,outPoint:spec.outPoint,at,mode:spec.mode,ripple,trackId:trackId??undefined});setSelected(ids);});setDialog('');setStatus(`${media.name}: ${spec.mode==='insert'?'insertado':'sobrescrito'} en ${tc(at)} (${seconds(spec.outPoint-spec.inPoint).toFixed(2)} s).`);}} onClose={()=>setDialog('')}/>}
   {dialog==='export'&&<RenderWorkspace previewRef={canvas} projectName={p.name} projectSize={{width:p.width,height:p.height}} projectFps={p.fps} settings={exportSettings} onSettings={patch=>{setPreset('custom');setExportSettings(s=>({...s,...patch}));}} preset={preset} onPreset={applyPreset} cap={cap} audioSupport={support?.audio??true} duration={seconds(exportRange().end-exportRange().start)} durationLabel={tc(exportRange().end-exportRange().start)} frames={plan.frames} sampleRate={p.sampleRate} name={exportName} onName={setExportName} hasRegion={!!p.region} formatTick={tc} snap={snap} onSnap={()=>setSnap(v=>!v)} progress={progress} rendering={rendering} status={status} jobs={batch} batchProblem={batchProblem} missingMedia={p.media.filter(m=>m.kind!=='subtitle'&&p.events.some(e=>e.mediaId===m.id)&&!library.current.items.has(m.id)).length} hasEvents={p.events.length>0} destination={currentRenderDestination()} canSaveFile={saveRenderToFile} onDestination={value=>setExportDestination(value)} onAddToBatch={addToBatch} onAddVariants={addVariantsToBatch} onAddAudioTracks={addAudioTracksToBatch} onClearBatch={()=>setBatch([])} onRemoveJob={id=>setBatch(list=>list.filter(job=>job.id!==id))} onRunBatch={()=>void runBatch()} onRender={()=>void exportNow()} onCancel={()=>abort.current?.abort()}/>}
    {dialog==='subtitles'&&(()=>{const pick=speechSelection(p,selected,trackId);return <><div className="form-grid subtitle-options"><label className="field alcance">Audio que se transcribe<Choice label="Audio que se transcribe" value={subtitleScope} items={[['project','Todo el audio del proyecto'],['selection','Solo lo seleccionado en la línea de tiempo']]} onChange={v=>setSubtitleScope(v as SubtitleScope)}/></label><label className="field">Palabras por subtítulo<Choice label="Palabras por subtítulo" value={String(subtitleWords)} items={[['1','1 palabra'],['2','2 palabras'],['3','3 palabras'],['4','4 palabras'],['5','5 palabras'],['6','6 palabras'],['8','8 palabras'],['0','Una línea por frase']]} onChange={v=>{const next=Number(v);setSubtitleWords(next);try{localStorage.setItem('corte15-subtitle-words',String(next));}catch{/* el navegador puede bloquear el almacenamiento */}}}/></label><label className="field">Estilo de subtítulo<Choice label="Estilo de subtítulo" value={subtitlePreset} items={SUBTITLE_PRESETS.map(([id,label])=>[id,label] as [string,string])} onChange={v=>chooseSubtitlePreset(v as SubtitlePresetId)}/></label></div>
    <section className="studio-captions" aria-label="Subtítulos premium">
      <strong>Subtítulos premium</strong>
      <div>{STUDIO_CAPTIONS.map(({id,name,note})=>
        <button type="button" key={id} title={note} aria-pressed={subtitlePreset===id} onClick={()=>chooseSubtitlePreset(id)}>
          <PresetPreview kind="text" id={id}/><span>{name}</span>
        </button>)}</div>
      <small>{STUDIO_CAPTIONS.find(style=>style.id===subtitlePreset)?.note??'Pasa el cursor sobre una muestra para ver su animación.'}</small>
    </section>{subtitleScope==='project'?<p className="export-plan">Se transcribe todo el audio audible del proyecto con Groq y se crean los subtítulos: el archivo <code>.srt</code> en Medios de proyecto y los textos de la pista «Subtítulos».</p>:<p className="export-plan">Se transcribe <strong>solo el audio seleccionado</strong> en la línea de tiempo, y los subtítulos se colocan en su instante: el resto del proyecto no se envía.{pick.ok?<> Son <strong>{(pick.scope.to-pick.scope.from).toFixed(1)} s</strong> de {pick.scope.label}, de {tc(ticks(pick.scope.from))} a {tc(ticks(pick.scope.to))}.</>:null} Para elegir, pulsa la cabecera de una pista de audio —se transcribe la pista entera— o selecciona uno o varios clips de esa pista; el archivo se guarda como <code>subtitulos-seleccion.srt</code>.</p>}{subtitleScope==='selection'&&!pick.ok&&<p className="export-warning" role="alert">{pick.reason}</p>}{subtitleScope==='selection'&&pick.ok&&pick.muted&&<p className="export-plan">La pista está silenciada para escuchar, pero se transcribe igual: lo que manda es lo que has seleccionado.</p>}<p className="export-plan">{subtitleWords>=1?`Cada línea llevará ${subtitleWords} palabra${subtitleWords===1?'':'s'}: empieza cuando se dice la primera y acaba cuando termina la última, y el reparto sale de los tiempos de la transcripción (lo que sobra al final va en una línea más corta).`:'Cada línea será una frase completa de la transcripción, tal y como la devuelve el servicio.'} El audio solo sale de tu equipo cuando pulses «Transcribir y crear subtítulos».</p><p role="status" className="export-status">{aiBusy||status}</p><div className="dialog-actions"><button className="primary-action" onClick={()=>void generateSubtitles(subtitleWords,subtitleScope)} disabled={!!aiBusy||(subtitleScope==='selection'&&!pick.ok)}>{aiBusy?'Generando→':'Transcribir y crear subtítulos'}</button><button onClick={()=>setDialog('')} disabled={!!aiBusy}>Cancelar</button></div></>;})()}
    {dialog==='pexels'&&<><label className="field">Modo<Choice label="Modo de búsqueda en Pexels" value={pexelsMode} items={[["transcript","Según la transcripción"],["query","Buscar por texto"]]} onChange={v=>setPexelsMode(v as 'query'|'transcript')}/></label>{pexelsMode==='query'?<><label className="field">Búsqueda<input value={pexelsQuery} aria-label="Búsqueda en Pexels" placeholder="p. ej. ciudad nocturna" onChange={e=>setPexelsQuery(e.target.value)}/></label><p className="export-plan">Los clips se descargan a este equipo, se añaden a Medios de proyecto (carpetas Videos y Todos los medios) y se colocan uno tras otro en una pista «Pexels» a partir del cursor. Autoría: Pexels.</p></>:<><p className="export-plan">Se lee la transcripción <strong>palabra a palabra</strong>: cada palabra recibe su propio clip de Pexels, colocado <strong>justo en el momento en que se dice</strong> y con la duración hasta la palabra siguiente, así que la pista queda continua. Si una palabra se repite se reutiliza el mismo clip, y las que no tienen búsqueda propia (muletillas, números) usan el recurso principal de su frase. Máximo {Math.min(24,Math.max(4,pexelsCount*4))} clips distintos por tanda. Autoría: Pexels.</p>{transcriptCues().length===0?<p className="export-warning" role="alert">Todavía no hay transcripción: pulsa «Generar subtítulos» o abre un proyecto que ya tenga su archivo .srt.</p>:<p>Frases disponibles: <strong>{transcriptCues().length}</strong> · palabras: <strong>{wordCuesOf(transcriptCues()).length}</strong> · búsquedas propias: {[...new Set(wordCuesOf(transcriptCues()).map(word=>searchableWord(word.text)).filter((term):term is string=>Boolean(term)))].slice(0,12).join(', ')||'ninguna'}.</p>}</>}<div className="form-grid"><label className="field">Cantidad<Choice label="Cantidad de recursos" value={String(pexelsCount)} items={[['2','2 clips'],['4','4 clips'],['6','6 clips'],['10','10 clips']]} onChange={v=>setPexelsCount(Number(v))}/></label><label className="field">Orientación<Choice label="Orientación de los recursos" value={pexelsOrientation} items={[['landscape','Horizontal'],['portrait','Vertical'],['any','Cualquiera']]} onChange={v=>setPexelsOrientation(v as 'landscape'|'portrait'|'any')}/></label></div><p role="status" className="export-status">{aiBusy||status}</p><div className="dialog-actions">{pexelsMode==='query'?<button className="primary-action" onClick={()=>void runPexels()} disabled={!!aiBusy||!pexelsQuery.trim()}>{aiBusy?'Buscando y descargando→':'Buscar y colocar'}</button>:<button className="primary-action" onClick={()=>void runPexelsFromTranscript()} disabled={!!aiBusy||!transcriptCues().length}>{aiBusy?'Buscando y descargando→':'Colocar recursos según la transcripción'}</button>}<button onClick={()=>setDialog('')} disabled={!!aiBusy}>Cancelar</button></div></>}{dialog==='keys'&&<><label className="field">Groq · transcripción<input type="password" aria-label="Clave de Groq" value={draftKeys.groq} onChange={e=>setDraftKeys(keys=>({...keys,groq:e.target.value}))}/></label><label className="field">Pexels · recursos<input type="password" aria-label="Clave de Pexels" value={draftKeys.pexels} onChange={e=>setDraftKeys(keys=>({...keys,pexels:e.target.value}))}/></label><p className="export-plan">Las claves se guardan en este equipo y quedan fuera del archivo del proyecto. Al transcribir, el audio se envía a Groq.</p><div className="dialog-actions"><button className="primary-action" onClick={()=>{saveKeys(draftKeys);setDialog('');}}>Guardar claves</button><button onClick={()=>setDialog('')}>Cancelar</button></div></>}
    {dialog==='import'&&importReport&&<div className="import-report"><p>Se importó <strong>{importReport.format}</strong> desde <code>{importReport.source}</code> a {importReport.fps} fps: {importReport.tracks} pistas, {importReport.events} eventos y {importReport.media} medios referenciados.</p><p className="export-plan">El proyecto exportado no contiene los archivos de video ni de audio: aparecen como medios faltantes hasta que los revincules desde el panel de medios.</p>{importReport.warnings.length>0&&<><h4>Avisos</h4><ul>{importReport.warnings.map((warning,index)=><li key={index}>{warning}</li>)}</ul></>}{importReport.ignored.length>0&&<><h4>No importado</h4><ul>{importReport.ignored.map((warning,index)=><li key={index}>{warning}</li>)}</ul></>}<div className="dialog-actions"><button onClick={()=>setDialog('')}>Entendido</button></div></div>}
   {dialog==='markers'&&(()=>{const format=markerFormatById(markerFormat);const text=buildMarkerExport(p.markers,format.value,p.fps,p.timecodeFormat??'non-drop',endTime(p));const preview=text.split('\n').slice(0,8).join('\n');return <><p>Se exportan los <strong>{p.markers.length}</strong> marcador(es) de la línea de tiempo como <strong>{format.label.toLowerCase()}</strong>.</p><label className="field">Formato<Choice label="Formato de exportación" value={markerFormat} items={MARKER_FORMATS.map(item=>[item.value,item.label])} onChange={v=>setMarkerFormat(v as MarkerExportFormat)}/></label><p><small>{format.note}</small></p>{p.markers.length?<pre className="marker-preview" aria-label="Vista previa de la exportación">{preview}{(text.split('\n').length>8)?'\n…':''}</pre>:<p className="export-warning" role="alert">Todavía no hay marcadores: ponlos con «M» o desde el menú Insertar y vuelve a abrir esta ventana.</p>}<div className="dialog-actions"><button className="primary-action" onClick={downloadMarkers} disabled={!p.markers.length}>Descargar {format.extension.toUpperCase()}</button><button onClick={()=>setDialog('')}>Cancelar</button></div></>;})()}
   {dialog==='attributes'&&copiedAttributes&&attributeTarget&&(()=>{const target=p.events.find(item=>item.id===attributeTarget.id);const kind=target?.kind??'video';const chosen=attributeTarget.groups;const toggle=(id:AttributeGroupId)=>setAttributeTarget(current=>current?{...current,groups:current.groups.includes(id)?current.groups.filter(other=>other!==id):[...current.groups,id]}:current);return <><p>Atributos copiados de <strong>{copiedAttributes.from}</strong>. Se pegarán en <strong>{target?.name??'el evento'}</strong>; desmarca los grupos que quieras omitir.</p><div className="attribute-groups">{groupsFor(kind).map(group=>{const copyable=group.keys.some(key=>key in copiedAttributes.patch);const fits=groupFits(group,kind);const available=copyable&&fits;return <label className={available?'check':'check disabled'} key={group.id}><input type="checkbox" aria-label={group.label} checked={chosen.includes(group.id)} disabled={!available} onChange={()=>toggle(group.id)}/>{group.label}<small>{available?group.note:!fits?'No se puede pegar en este tipo de evento.':'El evento copiado no tenía esto.'}</small></label>;})}</div><div className="dialog-actions"><button className="primary-action" onClick={()=>{pasteEventAttributes(attributeTarget.id,chosen);setDialog('');}} disabled={!chosen.length}>Pegar {chosen.length} {chosen.length===1?'grupo':'grupos'}</button><button onClick={()=>setDialog('')}>Cancelar</button></div></>;})()}
   {dialog==='help'&&<ShortcutGuide/>}
  </DialogContent></Dialog>
  <WorkspaceMenu menu={contextMenu} onClose={()=>setContextMenu(null)}/>
  {hub&&<ProjectHub current={p} currentId={projectId.current} onClose={cerrarHub} onNew={()=>void startNewProject(false)} onOpenProject={openSavedProject} onOpenFile={openProjectFromHub}/>}
  {bienvenida&&<WelcomeSplash onClose={cerrarBienvenida}/>}
  {renderDone&&<RenderSuccess outcome={renderDone.outcome} onDownloadAgain={renderDone.blob&&renderDone.blob.size>0?()=>download(renderDone.blob!,renderDone.outcome.fileName):undefined} onClose={()=>setRenderDone(null)}/>}
  {/* Soltar archivos vale en toda la ventana, también encima de diálogos y de la bienvenida. */}
  <DropFilesAnywhere onArchivos={archivos=>void importFiles(archivos)} onArrastrando={setArrastrandoArchivos}/>
  {arrastrandoArchivos&&<div className="drop-overlay" role="status" aria-live="polite">Suelta los archivos para importarlos<small>Vídeo, audio, imágenes, subtítulos… · también sobre un diálogo</small></div>}
 </main></WaveformDisplayContext.Provider>;
}

