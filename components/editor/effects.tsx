'use client';
import {EventTrackingModal} from './event-tracking';
import {trackingNative} from '@/lib/editor/tracking-native';
import {ChromaControls, ChromaSample, MonitorPicker} from './chroma-controls';
import {useState,useRef,useEffect} from 'react';
import {compose} from '@/lib/editor/compositor';
import type {MediaLibrary} from '@/lib/editor/media';
import type {Project} from '@/lib/editor/project';
import {PresetPreview} from './preset-preview';
// Pila de efectos de vídeo de un evento: catálogo para añadir, orden, encendido/apagado y parámetros.
// Los efectos se aplican en este orden sobre el evento (sobre sus propios píxeles, en su capa) y el monitor
// del editor muestra el resultado al instante, igual que la exportación.
import type { Event, VideoEffect, VideoEffectKind } from '@/lib/editor/project';
import { uid } from '@/lib/editor/project';
import { EFFECT_DESCRIPTION, EFFECT_KINDS, EFFECT_LABEL, EFFECT_LOOKS, EFFECT_PARAMS, activeEffects, defaultEffect, type EffectLook } from '@/lib/editor/effects';
import { ColorControls } from './color-controls';
import { Choice, Field } from './controls';

export type EffectsWindowProps = { monitor?:HTMLCanvasElement|null; onPause?:()=>void;project?:Project;library?:MediaLibrary;time?:number;scope?: 'event'|'track'; event: Event; onChange: (patch: Partial<Event>) => void; onClose: () => void };

const AMOUNT_LABEL: Partial<Record<VideoEffectKind, string>> = {
  colorCorrection: 'Intensidad', blur: 'Radio (px)', blackAndWhite: 'Cantidad de fusión', sepia: 'Cantidad de fusión',
  invert: 'Cantidad de inversión', chromaKey: 'Tolerancia de color', vignette: 'Intensidad', glow: 'Cantidad',
  chromaticAberration: 'Separación de color', filmGrain: 'Intensidad', posterize: 'Mezcla', tealOrange: 'Intensidad',
  bleachBypass: 'Intensidad', vhs: 'Intensidad', lightLeak: 'Intensidad', halation: 'Intensidad',
};
const SIZE_LABEL: Partial<Record<VideoEffectKind, string>> = {
  pixelate: 'Tamaño del bloque (px)', border: 'Grosor (px)', glow: 'Radio (px)',
  chromaticAberration: 'Desplazamiento (px)', filmGrain: 'Tamaño del grano', posterize: 'Niveles',
  lightLeak: 'Ángulo (°)', halation: 'Radio (px)',
};
const HEX = /^#[0-9a-f]{6}$/i;

export function EffectsWindow({ monitor, scope='event', event, onChange, onClose,onPause,project,library,time=0 }: EffectsWindowProps) {
  const effects = event.effects ?? [];
  const [trackingId,setTrackingId]=useState<string|null>(null);
  const asked=useRef(new Set<string>());
  const runtime=library?.items.get(event.mediaId??'');
  const canTrack=scope==='event'&&(!!event.adjustmentLayer||(event.kind==='video'&&!!runtime))&&!!trackingNative();
  useEffect(()=>{const pending=effects.find(f=>f.kind==='tracking'&&!f.trackingData&&!asked.current.has(f.id));if(pending&&canTrack){asked.current.add(pending.id);onPause?.();setTrackingId(pending.id);}},[effects,canTrack,onPause]);
  const [view,setView]=useState(effects.length?'adjust':'catalog');
  const [query,setQuery]=useState('');
  const lastEffect=effects.at(-1);
  const [selected,setSelected]=useState(lastEffect?.kind==='chromaKey'||lastEffect?.kind==='colorCorrection'?lastEffect.id:effects[0]?.id??'');
  const [before,setBefore]=useState(false);
  const selectedId=effects.some(fx=>fx.id===selected)?selected:effects[0]?.id;
  const preview=useRef<HTMLCanvasElement>(null);
  const [pickerId,setPickerId]=useState('');
  const [source,setSource]=useState<HTMLCanvasElement|null>(null);
  const [previewError,setPreviewError]=useState('');
  const target=effects.find(fx=>fx.id===selectedId&&fx.kind==='chromaKey');
  const picking=!!target&&pickerId===target.id&&view==='adjust';
  useEffect(()=>{
    if(!picking)return;
    const cancel=(e:KeyboardEvent)=>{
      if(e.key!=='Escape')return;
      e.preventDefault();
      e.stopPropagation();
      setPickerId('');
    };
    window.addEventListener('keydown',cancel,true);
    return()=>window.removeEventListener('keydown',cancel,true);
  },[picking]);
  useEffect(()=>{
    if(!project||!library||!preview.current)return;
    let cancelled=false;
    const canvas=preview.current,buffer=document.createElement('canvas');
    const scale=Math.min((picking?960:480)/project.width,720/project.height);
    buffer.width=Math.max(2,Math.round(project.width*scale));
    buffer.height=Math.max(2,Math.round(project.height*scale));
    const inClip=time>=event.start&&time<event.start+event.duration;
    const sample=scope==='track'||inClip?time:event.start+Math.floor(Math.max(0,event.duration-1)/2);
    const scene=before&&!picking?{...project,
      events:scope==='event'?project.events.map(e=>e.id===event.id?{...e,effects:[]}:e):project.events,
      tracks:scope==='track'?project.tracks.map(t=>t.id===event.trackId?{...t,effects:[]}:t):project.tracks
    }:project;
    let captured:HTMLCanvasElement|null=null;
    setSource(null);
    setPreviewError('');
    void compose(buffer,scene,library,sample,{
      cancelled:()=>cancelled,
      // La capa se reutiliza al componer. Copiarla aquí evita muestrear el fondo o los efectos posteriores.
      beforeEffect:picking?(fx,layer)=>{
        if(cancelled||captured||fx!==target)return;
        captured=document.createElement('canvas');
        captured.width=layer.width;
        captured.height=layer.height;
        captured.getContext('2d')?.drawImage(layer,0,0);
      }:undefined,
    }).then(()=>{
      if(cancelled)return;
      if(picking){
        if(captured)setSource(captured);
        else setPreviewError('No hay imagen en este punto. Comprueba la pista y la posición del cursor.');
        return;
      }
      canvas.width=buffer.width;
      canvas.height=buffer.height;
      canvas.getContext('2d')?.drawImage(buffer,0,0);
    }).catch(()=>{if(!cancelled)setPreviewError('No se pudo cargar la vista previa. Comprueba el archivo original.');});
    return()=>{cancelled=true;};
  },[project,library,time,event.id,event.start,event.duration,event.trackId,scope,before,picking,target]);
  const update = (id: string, change: Partial<VideoEffect>) => {setPickerId('');onChange({ effects: effects.map(effect => effect.id === id ? { ...effect, ...change } : effect) });};
  const add = (kind: VideoEffectKind) => {if(kind==='tracking'&&!canTrack)return;if(effects.length>=24)return;if(kind==='colorCorrection')onPause?.();const effect=defaultEffect(kind,uid());onChange({effects:[...effects,effect]});setSelected(effect.id);setView('adjust');setBefore(false);};
  // Un look es una pila preparada: se añade entera y luego se ajusta como cualquier otro efecto.
  const addLook = (look: EffectLook) => {
    if(event.kind==='audio'||effects.length>=24)return;
    const room=24-effects.length;
    const added:VideoEffect[]=look.effects.slice(0,room).map(part=>({...defaultEffect(part.kind,uid()),...part}));
    if(!added.length)return;
    onChange({effects:[...effects,...added]});
    setSelected(added[0].id);setView('adjust');setBefore(false);
  };
  const remove = (id: string) => onChange({ effects: effects.filter(effect => effect.id !== id) });
  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= effects.length) return;
    const next = [...effects];
    [next[index], next[target]] = [next[target], next[index]];
    onChange({ effects: next });
  };
  const safe = (value: string) => HEX.test(value) ? value : '#000000';

  function chooseColor(color:string){
    if(!target)return;
    update(target.id,{color});
    setBefore(false);
    setPickerId('');
  }

  return (
    <div className="effects-window effects-modern">
      {picking&&monitor&&<MonitorPicker canvas={monitor} onPick={chooseColor}/>}
      <div className="fx-heading"><strong>{event.name}</strong><span>Efectos activos · {activeEffects(effects).length} de {effects.length}</span></div>
      <div className="fx-workspace">
      <aside className="fx-preview-pane">
        <div className="fx-preview-label"><span>{picking?'Cuentagotas · antes de la clave':before?'Antes · sin esta pila':'Después · efectos aplicados'}</span><button aria-pressed={before} onClick={()=>setBefore(!before)} disabled={picking||!project||!effects.length}>{before?'Ver después':'Ver antes'}</button></div>
        <div className="fx-preview-stage" data-picking={picking}>
          <canvas ref={preview} hidden={picking} aria-label="Vista previa de los efectos"/>
          {picking&&source&&<ChromaSample frame={source} onPick={chooseColor}/>}
        </div>
        <p role="status">{previewError||(picking?(source?'Elige el color en la vista previa principal o aquí. Esc cancela.':'Preparando la imagen…'):target&&!target.enabled?'Activa la clave cromática para usar el cuentagotas.':target?'La zona transparente deja ver las pistas inferiores. Sin fondo se verá negra.':'Compara el resultado sin modificar tus efectos.')}</p>
        <h3>Efectos aplicados</h3>
        <div className="fx-stack">{effects.map((fx,index)=><button key={fx.id} className={selectedId===fx.id?'active':''} aria-pressed={selectedId===fx.id} onClick={()=>{setPickerId('');setSelected(fx.id);setView('adjust');}}><span>{index+1}</span><strong>{EFFECT_LABEL[fx.kind]}</strong><small>{fx.enabled?'Activo':'Desactivado'}</small></button>)}{!effects.length&&<p>Añade tu primer efecto desde la biblioteca.</p>}</div>
        <small>Se aplican de arriba abajo. Cambia el orden con las flechas.</small>
      </aside>
      <div className="fx-inspector">
      <div className="fx-navigation"><button aria-pressed={view==='adjust'} onClick={()=>setView('adjust')}>Ajustar efectos</button><button aria-pressed={view==='catalog'} onClick={()=>{setPickerId('');setView('catalog');}}>＋ Añadir efecto</button></div>
      <div className="fx-scroll">
      {view==='catalog'&&<><h3>Biblioteca de efectos</h3><input className="fx-search" type="search" aria-label="Buscar efectos" placeholder="Buscar: desenfoque, color, espejo…" value={query} onChange={e=>setQuery(e.target.value)}/>
      {effects.length>=24&&<p role="status">Máximo de 24 efectos por recurso.</p>}
      <h3>Looks de un clic</h3>
      <p className="fx-looks-hint">Añaden una pila completa de efectos de tendencia; después puedes ajustar, reordenar o quitar cada uno.</p>
      <div className="fx-looks" role="group" aria-label="Looks premium">
        {EFFECT_LOOKS.map(look => (
          <button key={look.id} disabled={event.kind === 'audio' || effects.length >= 24} title={look.note} onClick={() => addLook(look)}>
            <PresetPreview kind="look" id={look.id} />
            <span><strong>{look.label}</strong><small>{look.note}</small></span>
          </button>
        ))}
      </div>
      <div className="preset-list effects-catalog">
        {EFFECT_KINDS.filter(kind=>(EFFECT_LABEL[kind]+' '+EFFECT_DESCRIPTION[kind]).toLocaleLowerCase().includes(query.toLocaleLowerCase())).map(kind => (
          <button key={kind} disabled={event.kind === 'audio'||effects.length>=24||(kind==='tracking'&&!canTrack)} title={EFFECT_DESCRIPTION[kind]} onClick={() => add(kind)}><PresetPreview kind="effect" id={kind}/><span>{EFFECT_LABEL[kind]}</span></button>
        ))}
      </div>
      {!EFFECT_KINDS.some(kind=>(EFFECT_LABEL[kind]+' '+EFFECT_DESCRIPTION[kind]).toLocaleLowerCase().includes(query.toLocaleLowerCase()))&&<p role="status">No se encontraron efectos.</p>}</>}
      {event.kind === 'audio' && <p className="export-warning" role="alert">Los efectos de vídeo no se aplican a los eventos de audio.</p>}
      {view==='adjust'&&!effects.length&&<div className="fx-empty"><h3>Empieza con un efecto</h3><p>Explora las muestras y añade el acabado que buscas.</p><button onClick={()=>setView('catalog')}>Explorar efectos</button></div>}
      {view==='adjust'&&effects.map((effect, index) => selectedId===effect.id&&(
        <section key={effect.id} className="effect-card">
          <header>
            <strong>{EFFECT_LABEL[effect.kind]}</strong>
            <span className="button-row">
              <button aria-label={`Subir ${EFFECT_LABEL[effect.kind]}`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
              <button aria-label={`Bajar ${EFFECT_LABEL[effect.kind]}`} disabled={index === effects.length - 1} onClick={() => move(index, 1)}>↓</button>
              <button aria-label={`Quitar ${EFFECT_LABEL[effect.kind]}`} onClick={() => remove(effect.id)}>✕</button>
            </span>
          </header>
          <p><small>{EFFECT_DESCRIPTION[effect.kind]}</small></p>
          {effect.kind==='chromaKey'&&<ChromaControls color={safe(effect.color)} picking={picking}
            disabled={!project||!library||!effect.enabled}
            onToggle={()=>{onPause?.();setPickerId(picking?'':effect.id);}}
            onColor={chooseColor}/>}
          <div className="fx-quick-actions"><button onClick={()=>update(effect.id,defaultEffect(effect.kind,effect.id))}>Restablecer</button><button disabled={effects.length>=24} onClick={()=>{setPickerId('');const copy={...effect,id:uid()};onChange({effects:[...effects.slice(0,index+1),copy,...effects.slice(index+1)]});setSelected(copy.id);}}>Duplicar efecto</button></div>
          {effect.kind==='colorCorrection'&&<ColorControls value={effect.correction} onChange={correction=>update(effect.id,{correction})}/>}
          {effect.kind==='tracking'&&<div><p>{effect.trackingData?`${effect.trackingData.points.length} posiciones guardadas · ${effect.trackingData.points.filter(p=>!p.ok).length} fotogramas sin localizar`:'Selecciona una persona u objeto en la aplicación de escritorio.'}</p><label>Modo<Choice label="Modo de seguimiento" value={effect.trackingMode??'box'} items={[["box","Recuadro"],["camera","Autoencuadre de cámara"]]} onChange={mode=>update(effect.id,{trackingMode:mode as 'box'|'camera'})}/></label>{effect.trackingMode==='camera'&&<Field label="Zoom máximo de cámara" value={effect.trackingZoom??1.5} min={1} max={8} step={.1} onChange={trackingZoom=>update(effect.id,{trackingZoom})}/>}<Field label="Suavizado" value={effect.softness} min={0} max={.95} step={.05} onChange={softness=>update(effect.id,{softness})}/><button disabled={!canTrack} onClick={()=>{onPause?.();setTrackingId(effect.id);}}>Volver a seleccionar</button></div>}
          <div className="form-grid">
            <label className="field">Activar efecto<Choice label={`Aplicado: ${EFFECT_LABEL[effect.kind]}`} value={effect.enabled ? 'si' : 'no'} items={[['si', 'Sí'], ['no', 'No']]} onChange={v => update(effect.id, { enabled: v === 'si' })} /></label>
            {EFFECT_PARAMS[effect.kind].includes('amount') && (
<div className="fx-parameter"><Field label={AMOUNT_LABEL[effect.kind] ?? 'Cantidad'} value={effect.amount} min={0} max={effect.kind === 'blur' ? 60 : 1} step={effect.kind === 'blur' ? 1 : .05} onChange={v => update(effect.id, { amount: v })} /><input type="range" aria-label="Ajustar intensidad" min={0} max={effect.kind === 'blur' ? 60 : 1} step={effect.kind === 'blur' ? 1 : .05} value={effect.amount} onChange={e=>update(effect.id,{amount:Number(e.target.value)})}/></div>
            )}
            {EFFECT_PARAMS[effect.kind].includes('size') && (
<div className="fx-parameter"><Field label={SIZE_LABEL[effect.kind] ?? 'Tamaño (px)'} value={effect.size} min={effect.kind === 'pixelate' ? 2 : 1} max={200} step={1} onChange={v => update(effect.id, { size: v })} /><input type="range" aria-label="Ajustar tamaño" min={effect.kind === 'pixelate' ? 2 : 1} max={200} step={1} value={effect.size} onChange={e=>update(effect.id,{size:Number(e.target.value)})}/></div>
            )}
            {EFFECT_PARAMS[effect.kind].includes('softness') && (
<div className="fx-parameter"><Field label="Suavidad del borde" value={effect.softness} min={0} max={1} step={.05} onChange={v => update(effect.id, { softness: v })} /><input type="range" aria-label="Ajustar suavidad" min={0} max={1} step={.05} value={effect.softness} onChange={e=>update(effect.id,{softness:Number(e.target.value)})}/></div>
            )}
            {effect.kind!=='chromaKey' && EFFECT_PARAMS[effect.kind].includes('color') && (
              <label className="field">Color<input type="color" aria-label={`Color: ${EFFECT_LABEL[effect.kind]}`} value={safe(effect.color)} onChange={e => update(effect.id, { color: e.target.value })} /></label>
            )}
            {EFFECT_PARAMS[effect.kind].includes('horizontal') && (
              <label className="field">Eje horizontal<Choice label="Espejo horizontal" value={effect.horizontal ? 'si' : 'no'} items={[['si', 'Sí'], ['no', 'No']]} onChange={v => update(effect.id, { horizontal: v === 'si' })} /></label>
            )}
            {EFFECT_PARAMS[effect.kind].includes('vertical') && (
              <label className="field">Eje vertical<Choice label="Espejo vertical" value={effect.vertical ? 'si' : 'no'} items={[['si', 'Sí'], ['no', 'No']]} onChange={v => update(effect.id, { vertical: v === 'si' })} /></label>
            )}
          </div>
        </section>
      ))}
      </div></div></div>
      {trackingId&&library&&project&&<EventTrackingModal project={project} event={event} library={library} time={time} onDone={trackingData=>{update(trackingId,{trackingData});setTrackingId(null);}} onCancel={()=>{if(!effects.find(f=>f.id===trackingId)?.trackingData)remove(trackingId);setTrackingId(null);}}/>}
      <div className="dialog-actions fx-actions">
        <button onClick={() => onChange({ effects: [] })} disabled={!effects.length}>Quitar todos</button>
        <span>Los cambios se aplican al proyecto.</span><button className="fx-done" onClick={onClose}>Listo</button>
      </div>

    </div>
  );
}
