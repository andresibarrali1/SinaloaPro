import type {ReactNode} from 'react';
import type {Event} from '@/lib/editor/project';
import {styleOf} from '@/lib/editor/titles';
import {Field} from './controls';
function StyleSlider({label,value,min,max,step=1,unit='',onChange}:{label:string;value:number;min:number;max:number;step?:number;unit?:string;onChange:(value:number)=>void}){
 return <div className="text-style-slider"><div><Field label={label} value={value} min={min} max={max} step={step} onChange={onChange}/>{unit&&<span className="text-style-unit">{unit}</span>}</div><input type="range" aria-label={`Ajustar ${label.toLowerCase()}`} min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.target.value))}/></div>;
}
function Toggle({label,checked,onChange}:{label:string;checked:boolean;onChange:(value:boolean)=>void}){return <label className="text-style-toggle"><span>{label}</span><input type="checkbox" role="switch" checked={checked} onChange={e=>onChange(e.target.checked)}/></label>;}
function Color({label,value,onChange}:{label:string;value:string;onChange:(value:string)=>void}){return <label className="text-style-color"><span>{label}</span><input type="color" aria-label={label} value={/^#[0-9a-f]{6}$/i.test(value)?value:'#000000'} onChange={e=>onChange(e.target.value)}/><code>{value.toUpperCase()}</code></label>;}
function Card({title,note,badge,open=false,children}:{title:string;note:string;badge?:string;open?:boolean;children:ReactNode}){return <details className="text-style-card" open={open||undefined}><summary><span><strong>{title}</strong><small>{note}</small></span>{badge&&<em>{badge}</em>}</summary><div className="text-style-card-body">{children}</div></details>;}
export function TextStylePanel({event,onChange}:{event:Event;onChange:(patch:Partial<Event>)=>void}){
 const s=styleOf(event);
 const shadow=(patch:Partial<typeof s.shadow>)=>onChange({shadow:{...s.shadow,...patch}});
 const background=(patch:Partial<typeof s.background>)=>onChange({background:{...s.background,...patch}});
 const gradient=(patch:Partial<typeof s.gradient>)=>onChange({gradient:{...s.gradient,...patch}});
 return <div className="text-style-panel"><h3>Diseña tu texto</h3><p className="titles-hint">Desliza para probar. Escribe un valor si necesitas más precisión.</p>
 <Card title="Tamaño y espaciado" note="Ajusta cómo se distribuye el texto" open>
  <StyleSlider label="Tamaño de letra" value={event.fontSize} min={8} max={500} unit="px" onChange={fontSize=>onChange({fontSize})}/>
  <StyleSlider label="Espacio entre líneas" value={s.lineSpacing} min={.5} max={4} step={.05} unit="×" onChange={lineSpacing=>onChange({lineSpacing})}/>
  <StyleSlider label="Espacio entre letras" value={s.tracking} min={-50} max={200} unit="px" onChange={tracking=>onChange({tracking})}/>
  <StyleSlider label="Ancho del texto" value={Math.round(s.wrap*100)} min={10} max={100} unit="%" onChange={v=>onChange({wrap:v/100})}/>
  <Toggle label="Usar mayúsculas" checked={s.uppercase} onChange={uppercase=>onChange({uppercase})}/>
 </Card>
 <Card title="Contorno" note="Separa las letras del vídeo" badge={s.outlineWidth?`${s.outlineWidth} px`:'Sin contorno'} open>
  <StyleSlider label="Grosor del contorno" value={s.outlineWidth} min={0} max={60} unit="px" onChange={outlineWidth=>onChange({outlineWidth})}/>
  <Color label="Color del contorno" value={s.outlineColor} onChange={outlineColor=>onChange({outlineColor})}/>
  <Toggle label="Solo contorno, sin relleno" checked={s.hollow} onChange={hollow=>onChange({hollow})}/>
 </Card>
 <Card title="Sombra" note="Añade profundidad y mejora la lectura" badge={s.shadow.enabled?'Activada':'Desactivada'}>
  <Toggle label="Activar sombra" checked={s.shadow.enabled} onChange={enabled=>shadow({enabled})}/>
  <fieldset disabled={!s.shadow.enabled}><Color label="Color de la sombra" value={s.shadow.color} onChange={color=>shadow({color})}/>
  <StyleSlider label="Mover sombra horizontalmente" value={s.shadow.offsetX} min={-400} max={400} unit="px" onChange={offsetX=>shadow({offsetX})}/>
  <StyleSlider label="Mover sombra verticalmente" value={s.shadow.offsetY} min={-400} max={400} unit="px" onChange={offsetY=>shadow({offsetY})}/>
  <StyleSlider label="Suavidad de la sombra" value={s.shadow.blur} min={0} max={200} unit="px" onChange={blur=>shadow({blur})}/></fieldset>
 </Card>
 <Card title="Fondo del texto" note="Una caja detrás de las palabras" badge={`${Math.round(s.background.opacity*100)} %`}>
  <StyleSlider label="Opacidad del fondo" value={Math.round(s.background.opacity*100)} min={0} max={100} unit="%" onChange={v=>background({opacity:v/100})}/>
  <Color label="Color del fondo" value={s.background.color} onChange={color=>background({color})}/>
  <StyleSlider label="Espacio alrededor del texto" value={s.background.padding} min={0} max={400} unit="px" onChange={padding=>background({padding})}/>
  <StyleSlider label="Esquinas redondeadas" value={s.background.radius??0} min={0} max={200} unit="px" onChange={radius=>background({radius})}/>
  <label className="text-style-select">Forma de la caja<select aria-label="Forma de la caja" value={s.background.fit??'block'} onChange={e=>background({fit:e.target.value as 'block'|'line'})}><option value="block">Una caja para todo el texto</option><option value="line">Una caja por línea</option></select></label>
 </Card>
 <Card title="Degradado de las letras" note="Combina dos colores en el relleno" badge={s.gradient.enabled?'Activado':'Desactivado'}>
  <Toggle label="Activar degradado" checked={s.gradient.enabled} onChange={enabled=>gradient({enabled})}/>
  <fieldset disabled={!s.gradient.enabled}><Color label="Color inicial del degradado" value={s.gradient.from} onChange={from=>gradient({from})}/><Color label="Color final del degradado" value={s.gradient.to} onChange={to=>gradient({to})}/>
  <StyleSlider label="Dirección del degradado" value={s.gradient.angle} min={-360} max={360} unit="°" onChange={angle=>gradient({angle})}/></fieldset>
 </Card>
 <Card title="Resaltado de palabras" note="Caja animada para el efecto karaoke" badge={s.highlightBox?'Activado':'Desactivado'}>
  <Toggle label="Caja en la palabra activa" checked={s.highlightBox} onChange={highlightBox=>onChange({highlightBox})}/>
  <fieldset disabled={!s.highlightBox}><Color label="Color de la caja de palabra" value={s.highlightBoxColor} onChange={highlightBoxColor=>onChange({highlightBoxColor})}/><Color label="Color de acento de la palabra" value={s.highlightTextColor} onChange={highlightTextColor=>onChange({highlightTextColor})}/></fieldset>
  <p className="titles-hint">Selecciona la animación de karaoke para ver crecer la caja.</p>
 </Card></div>;
}
