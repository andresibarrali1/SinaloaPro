import type { PointerEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import { neutralCorrection, type ColorCorrection, type WheelPoint } from '@/lib/editor/color-correction';
import './color-controls.css';

const groups = [
  ['Luz', [['exposure','Exposición (EV)'], ['contrast','Contraste'], ['shadows','Sombras'], ['highlights','Altas luces']]],
  ['Color', [['temperature','Temperatura'], ['tint','Matiz'], ['saturation','Saturación']]],
] as const;

const presets: [string, Partial<ColorCorrection>][] = [
  ['Natural', {contrast: 8, shadows: 10, highlights: -10, saturation: 8}],
  ['Cálido', {temperature: 32, tint: 5, saturation: 10}],
  ['Frío', {temperature: -32, contrast: 10, saturation: -8}],
  ['Contraluz', {exposure: .3, shadows: 40, highlights: -35}],
];

const wheels = [
  ['shadowWheel', 'Sombras'], ['midtoneWheel', 'Tonos medios'], ['highlightWheel', 'Altas luces'],
] as const;

function ColorWheel({label, point = {x:0,y:0}, onChange}: {
  label: string; point?: WheelPoint; onChange: (point: WheelPoint) => void;
}) {
  const {x,y} = point;
  const strength = Math.round(100 * Math.hypot(x,y));
  const angle = (Math.round(Math.atan2(x,-y) * 180 / Math.PI) + 360) % 360;
  const readout = strength ? angle + '° · ' + strength + '%' : 'Neutro';
  const reset = () => onChange({x:0, y:0});
  function move(dx:number, dy:number) {
    const scale = Math.max(1, Math.hypot(dx, dy));
    onChange({x:dx/scale, y:dy/scale});
  }
  function pick(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = 2 * (e.clientX - rect.left) / rect.width - 1;
    const dy = 2 * (e.clientY - rect.top) / rect.height - 1;
    if (Math.hypot(dx, dy) < .035) reset();
    else move(dx,dy);
  }
  return <div className="wheel-channel">
    <strong>{label}</strong>
    <div className="wheel-disc" role="group" tabIndex={0} aria-label={'Rueda de ' + label + ', ' + readout}
      title="Arrastra o usa las flechas. Doble clic para centrar."
      onPointerDown={e=>{
        if (!e.isPrimary || e.button!==0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.focus({preventScroll:true});
        pick(e);
      }}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)) pick(e);}}
      onDoubleClick={reset}
      onKeyDown={e=>{
        const step = e.shiftKey ? .1 : .01;
        switch(e.key){
          case 'ArrowUp': move(x,y-step); break;
          case 'ArrowDown': move(x,y+step); break;
          case 'ArrowLeft': move(x-step,y); break;
          case 'ArrowRight': move(x+step,y); break;
          case 'Home': reset(); break;
          default: return;
        }
        e.preventDefault(); e.stopPropagation();
      }}>
      <i style={{left:(x+1)*50+'%', top:(y+1)*50+'%'}}/>
    </div>
    <div className="wheel-readout">
      <span>{readout}</span>
      <button type="button" aria-label={'Centrar rueda de ' + label} title="Centrar rueda" onClick={reset}>
        <RotateCcw size={13}/>
      </button>
    </div>
  </div>;
}

export function ColorControls({value = neutralCorrection, onChange}: {
  value?: ColorCorrection; onChange: (settings: ColorCorrection) => void;
}) {
  return <div className="color-correction">
    <fieldset className="wheel-panel">
      <legend>Ruedas cromáticas</legend>
      <div className="wheel-grid">
        {wheels.map(([key,label]) => <ColorWheel key={key} label={label} point={value[key]}
          onChange={point=>onChange({...value,[key]:point})}/>)}
      </div>
      <p>Arrastra hacia un color. Cuanto más lejos del centro, mayor intensidad.</p>
    </fieldset>
    <div className="color-presets" role="group" aria-label="Ajustes predefinidos de color">
      {presets.map(([name, settings]) => <button key={name} type="button"
        onClick={() => onChange({...neutralCorrection, ...settings})}>{name}</button>)}
    </div>
    {groups.map(([title, controls]) => <fieldset key={title}>
      <legend>{title}</legend>
      {controls.map(([key, label]) => {
        const max = key === 'exposure' ? 3 : 100;
        const step = key === 'exposure' ? .1 : 1;
        const change = (v: number) => {
          if (Number.isFinite(v)) onChange({...value, [key]: Math.min(max, Math.max(-max, v))});
        };
        return <div key={key} className="correction-row">
          <span>{label}</span>
          <input type="range" className={key} aria-label={label} min={-max} max={max} step={step}
            value={value[key]} onDoubleClick={() => change(0)} onChange={e => change(e.target.valueAsNumber)}/>
          <input type="number" aria-label={'Valor de ' + label} min={-max} max={max} step={step}
            value={value[key]} onChange={e => change(e.target.valueAsNumber)}/>
        </div>;
      })}
    </fieldset>)}
  </div>;
}
