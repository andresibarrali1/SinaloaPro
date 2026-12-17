'use client';
import { Pipette, X } from 'lucide-react';
import {createPortal} from 'react-dom';
import { useCallback, useEffect, useEffectEvent, useState, type MouseEvent } from 'react';

const COLORS = [
  ['Verde', '#00ff00'], ['Azul', '#0000ff'], ['Rojo', '#ff0000'],
  ['Magenta', '#ff00ff'], ['Blanco', '#ffffff'], ['Negro', '#000000'],
] as const;

export function ChromaControls({color, picking, onToggle, onColor, disabled}: {
  color: string;
  picking: boolean;
  onToggle: () => void;
  onColor: (color: string) => void;
  disabled: boolean;
}) {
  return <div className="chroma-controls">
    <div className="chroma-row">
      <label title="Elegir otro color">
        <input type="color" aria-label="Color: Clave cromática" value={color} onChange={e=>onColor(e.target.value)}/>
        <code>{color.toUpperCase()}</code>
      </label>
      <button type="button" className="chroma-picker" aria-pressed={picking} disabled={disabled} onClick={onToggle}>
        {picking?<X size={16}/>:<Pipette size={16}/>}
        {picking?'Cancelar cuentagotas':'Cuentagotas'}
      </button>
    </div>
    <div className="chroma-swatches" role="group" aria-label="Colores rápidos">
      {COLORS.map(([name,value])=><button key={value} type="button" title={name}
        aria-label={name} aria-pressed={color.toLowerCase()===value} onClick={()=>onColor(value)}>
        <span style={{backgroundColor:value}}/>
      </button>)}
    </div>
  </div>;
}

// El tamaño CSS de la vista previa y el tamaño del fotograma pueden diferir.
function pixelAt(canvas: HTMLCanvasElement,e: {clientX:number;clientY:number}) {
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return null;
  const x=Math.floor((e.clientX-rect.left)*canvas.width/rect.width);
  const y=Math.floor((e.clientY-rect.top)*canvas.height/rect.height);
  if(x<0||y<0||x>=canvas.width||y>=canvas.height)return null;
  const rgba=canvas.getContext('2d')?.getImageData(x,y,1,1).data;
  if(!rgba?.[3])return null;
  return '#'+Array.from(rgba.slice(0,3),v=>v.toString(16).padStart(2,'0')).join('');
}

export function ChromaSample({frame,onPick}: {frame: HTMLCanvasElement;onPick:(color:string)=>void}) {
  const [hover,setHover]=useState('');
  const paint=useCallback((node:HTMLCanvasElement|null)=>{
    if(node)node.getContext('2d',{willReadFrequently:true})?.drawImage(frame,0,0);
  },[frame]);
  function read(e:MouseEvent<HTMLCanvasElement>,pick=false){
    try {
      const color=pixelAt(e.currentTarget,e);
      if(color&&pick)onPick(color);
      else setHover(color??'Sin color');
    } catch {
      setHover('No se pudo leer el color');
    }
  }
  return <>
    <canvas className="chroma-source" width={frame.width} height={frame.height}
      ref={paint}
      aria-label="Seleccionar color en la vista previa" onMouseMove={e=>read(e)}
      onMouseLeave={()=>setHover('')} onClick={e=>read(e,true)}/>
    {hover&&<output className="chroma-readout">
      {hover.startsWith('#')&&<span style={{backgroundColor:hover}}/>}{hover.toUpperCase()}
    </output>}
  </>;
}

// El monitor sigue actualizándose al navegar por el proyecto. Leer el fotograma visible al hacer clic.
export function MonitorPicker({canvas,onPick}:{canvas:HTMLCanvasElement;onPick:(color:string)=>void}){
  const [hover,setHover]=useState('');
  const pick=useEffectEvent(onPick);
  useEffect(()=>{
    const frame=canvas.parentElement;
    if(!frame)return;
    const read=(e:globalThis.MouseEvent)=>{
      try{
        const color=pixelAt(canvas,e);
        if(color&&e.type==='click')pick(color);
        else setHover(color??'Sin color');
      }catch{setHover('No se pudo leer el color');}
    };
    const clear=()=>setHover('');
    frame.classList.add('monitor-picking');
    canvas.addEventListener('mousemove',read);
    canvas.addEventListener('mouseleave',clear);
    canvas.addEventListener('click',read);
    return()=>{
      frame.classList.remove('monitor-picking');
      canvas.removeEventListener('mousemove',read);
      canvas.removeEventListener('mouseleave',clear);
      canvas.removeEventListener('click',read);
    };
  },[canvas]);
  return canvas.parentElement&&hover?createPortal(<output className="chroma-readout">
    {hover.startsWith('#')&&<span style={{backgroundColor:hover}}/>}{hover.toUpperCase()}
  </output>,canvas.parentElement):null;
}
