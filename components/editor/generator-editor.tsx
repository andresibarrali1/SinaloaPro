import {useEffect,useRef} from 'react';
import {compose} from '@/lib/editor/compositor';
import {generator,newProject,type Event,type GeneratorKind,type Project} from '@/lib/editor/project';
import type {MediaLibrary} from '@/lib/editor/media';
import {Field} from './controls';
const kinds:[GeneratorKind,string][]=[['solid','Color sólido'],['gradient','Degradado'],['checkerboard','Tablero'],['bars','Barras de color'],['noise','Ruido']];
const swatches=['#ffffff','#000000','#28688d','#2563eb','#7c3aed','#e11d48','#f97316','#ffd600','#22c55e'];
export function GeneratorEditor({event,project,library,onChange,onClose}:{event:Event;project:Project;library:MediaLibrary;onChange:(patch:Partial<Event>)=>void;onClose:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const settings=event.generator??generator('solid',event.color);
 const patch=(value:Partial<typeof settings>)=>onChange({generator:{...settings,...value},...(value.color?{color:value.color}:{})});
 useEffect(()=>{
  let cancelled=false;const frame=document.createElement('canvas');frame.width=640;frame.height=Math.max(1,Math.round(640*project.height/project.width));
  const preview=newProject();preview.width=project.width;preview.height=project.height;
  preview.events=[{...event,trackId:preview.tracks[0].id,start:0,fadeIn:0,fadeOut:0,keys:[]}];
  void compose(frame,preview,library,0).then(()=>{if(!cancelled&&canvas.current){canvas.current.width=frame.width;canvas.current.height=frame.height;canvas.current.getContext('2d')?.drawImage(frame,0,0);}});
  return()=>{cancelled=true;};
 },[event,project.width,project.height,library]);
 const colors=settings.kind==='solid'||settings.kind==='gradient'||settings.kind==='checkerboard';
 return <div className="generator-editor"><div className="generator-layout"><section className="generator-preview"><div><strong>Vista previa</strong><small>{project.width} × {project.height}</small></div><canvas ref={canvas} aria-label="Vista previa del generador"/><p>Los cambios se aplican al recurso seleccionado.</p></section><section className="generator-settings">
  <label>Nombre del recurso<input value={event.name} onChange={e=>onChange({name:e.target.value})}/></label>
  <label>Tipo de generador<select aria-label="Tipo de generador" value={settings.kind} onChange={e=>patch({kind:e.target.value as GeneratorKind})}>{kinds.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
  {colors&&<><label className="generator-color">Color principal<input aria-label="Color principal" type="color" value={event.color} onChange={e=>patch({color:e.target.value})}/><span>{event.color.toUpperCase()}</span></label><div className="generator-swatches">{swatches.map(color=><button key={color} aria-label={`Usar color ${color}`} title={color} style={{background:color}} onClick={()=>patch({color})}/>)}</div></>}
  {(settings.kind==='gradient'||settings.kind==='checkerboard')&&<label className="generator-color">Segundo color<input aria-label="Segundo color" type="color" value={settings.color2} onChange={e=>patch({color2:e.target.value})}/><span>{settings.color2.toUpperCase()}</span></label>}
  {settings.kind==='gradient'&&<Field label="Dirección del degradado (°)" value={settings.angle} min={-360} max={360} step={1} onChange={angle=>patch({angle})}/>}
  {settings.kind==='checkerboard'&&<Field label="Tamaño de los cuadros (px)" value={settings.size} min={2} max={400} onChange={size=>patch({size})}/>}
  {settings.kind==='bars'&&<p>Patrón de barras de color para fondos y pruebas de imagen.</p>}
  {settings.kind==='noise'&&<p>Textura de ruido en escala de grises. Ajusta la opacidad para combinarla con las pistas inferiores.</p>}
  <label>Opacidad · {Math.round(event.transform.opacity*100)} %<input type="range" min="0" max="100" value={event.transform.opacity*100} onChange={e=>onChange({transform:{...event.transform,opacity:Number(e.target.value)/100}})}/></label>
 </section></div><footer><span>Cambios aplicados · Ctrl/Comando+Z para deshacer</span><button onClick={onClose}>Listo</button></footer></div>;
}
