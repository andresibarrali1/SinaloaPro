import {useState,type RefObject} from 'react';
import {Pencil,RefreshCw,Save,Trash2} from 'lucide-react';
import {catalogs,geometry,panels,validLayout} from '@/lib/editor/dock-layout';
import type {WorkspaceActions,WorkspaceSnapshot} from './dock-workspace';
import './workspace-presets.css';

type Preset=WorkspaceSnapshot & {id:string;name:string};
type Action={id:string;kind:'rename'|'replace'|'delete'};
const key='sinaloa-workspaces-v1';
const normalize=(name:string)=>name.trim().normalize().toLocaleLowerCase('es');
function read():Preset[]{
  const list=JSON.parse(localStorage.getItem(key)??'[]');
  if(!Array.isArray(list))throw new Error('Lista no válida');
  return list.filter((p:Preset)=>p&&typeof p.id==='string'&&typeof p.name==='string'&&validLayout(p.layout)
    &&catalogs.some(([id])=>p.tab===id)&&Array.isArray(p.external)&&p.external.every(item=>item&&panels.includes(item.id)));
}

function Preview({item}:{item:Preset}){
  const hidden=new Set(item.external.map(p=>p.id));
  const {boxes}=geometry(item.layout.root,{left:0,top:0,width:1200,height:760},hidden);
  return <svg className="space-preview" viewBox="0 0 1200 760" aria-hidden="true">
    {Object.entries(boxes).map(([id,r])=><rect key={id} x={r.left+10} y={r.top+10} width={Math.max(1,r.width-20)} height={Math.max(1,r.height-20)}
      rx="22" fill={id==='preview'?'#559de0':id==='timeline'?'#385e81':'#43505d'}/>)}
    {Object.keys(item.layout.floating).filter(id=>!item.external.some(p=>p.id===id)).slice(0,3).map((id,i)=>
      <rect key={id} x={180+120*i} y={130+85*i} width="540" height="330" rx="28" fill="#34485b" stroke="#98ccff" strokeWidth="18"/>)}
    {item.external.length>0&&<rect x="684" y="384" width="463" height="302" rx="20" fill="#192d43" stroke="#90ccff" strokeWidth="28"/>}
  </svg>;
}

export function WorkspacePresets({workspace,onApplied}:{
  workspace:RefObject<WorkspaceActions|null>;onApplied:(name:string)=>void;
}){
  const [items,setItems]=useState<Preset[]|null>(()=>{try{return read();}catch{return null;}});
  const [name,setName]=useState('');
  const [action,setAction]=useState<Action|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const renaming=action?.kind==='rename';
  function cancel(){
    setAction(null);setName('');setError('');setMessage('');
  }
  function start(item:Preset,kind:Action['kind']){
    cancel();
    setAction({id:item.id,kind});
    if(kind==='rename')setName(item.name);
  }
  async function save(){
    if(!workspace.current||busy)return;
    setBusy(true);setError('');setMessage('');
    try{
      const kind=action?.kind??'create';
      const snapshot=kind==='create'||kind==='replace'?await workspace.current.capture():null;
      const latest=read();
      const old=latest.find(p=>p.id===action?.id);
      if(action&&!old){cancel();setItems(latest);setError('Ese espacio ya no existe.');return;}
      const title=kind==='rename'||kind==='create'?name.trim():old!.name;
      if(!title){setError('Escribe un nombre para el espacio.');return;}
      if(kind!=='delete'&&latest.some(p=>p.id!==old?.id&&normalize(p.name)===normalize(title))){
        setError('Ese nombre ya existe. Usa otro nombre o actualiza el espacio guardado.');return;
      }
      const next=old?latest.filter(p=>p.id!==old.id):latest;
      if(kind!=='delete')next.unshift({...(snapshot??old!),id:old?.id??crypto.randomUUID(),name:title});
      localStorage.setItem(key,JSON.stringify(next));
      setItems(next);cancel();
      setMessage('«'+title+'» '+({create:'guardado',replace:'actualizado',rename:'renombrado',delete:'eliminado'}[kind])+'.');
    }catch{setError('No se pudo guardar el cambio. Revisa el almacenamiento local disponible.');}
    finally{setBusy(false);}
  }
  if(!items)return <p role="alert">No se pudieron leer los espacios guardados en este dispositivo.</p>;
  return <section className="space-manager">
    <form onSubmit={e=>{e.preventDefault();void save();}}>
      <label htmlFor="workspace-name">{renaming?'Nuevo nombre':'Guardar la distribución actual'}</label>
      <div className="space-row">
        <input id="workspace-name" autoFocus maxLength={64} placeholder="Ej. Edición con dos monitores" value={name}
          disabled={busy||!!action&&!renaming} onChange={e=>{setName(e.target.value);setError('');setMessage('');}}/>
        <button className="primary-action" disabled={busy||!name.trim()}><Save size={14}/>{renaming?'Guardar nombre':'Guardar'}</button>
        {renaming&&<button type="button" onClick={cancel}>Cancelar</button>}
      </div>
    </form>
    {error&&<div role="alert">{error}</div>}
    {message&&<div role="status">{message}</div>}
    <strong>Mis espacios · {items.length}</strong>
    {items.length===0&&<p>Organiza los paneles del editor y guarda tu primer espacio arriba.</p>}
    <div className="space-list">{items.map(item=>{
      const ask=action?.id===item.id&&!renaming;
      const count=item.external.length;
      const monitors=new Set(item.external.map(p=>p.native?.monitor||p.display?.label).filter(Boolean));
      const floating=Object.keys(item.layout.floating).filter(id=>!item.external.some(p=>p.id===id)).length;
      return <article key={item.id} aria-label={item.name}>
        <div className="space-row">
          <Preview item={item}/>
          <div className="space-name"><strong>{item.name}</strong>
            <small>{count===1?'1 panel externo':count+' paneles externos'}{monitors.size?' · '+monitors.size+(monitors.size===1?' monitor':' monitores'):''}{floating?' · '+floating+(floating===1?' flotante':' flotantes'):''}</small>
          </div>
          {!ask&&<div className="space-tools">
            <button className="space-use" disabled={busy} onClick={()=>{
              try{workspace.current!.apply(item);onApplied(item.name);}
              catch{setError('No se pudo aplicar la distribución. Revisa los permisos de almacenamiento.');}
            }}>Aplicar</button>
            {([['replace','Actualizar',RefreshCw],['rename','Renombrar',Pencil],['delete','Eliminar',Trash2]] as const).map(([kind,label,Icon])=>
              <button key={kind} title={label} aria-label={label+' '+item.name} disabled={busy} onClick={()=>start(item,kind)}><Icon size={15}/></button>)}
          </div>}
        </div>
        {ask&&<div className="space-row space-confirm">
          <span>{action.kind==='delete'?'¿Eliminar este espacio guardado?':'¿Reemplazarlo por la distribución actual?'}</span>
          <button disabled={busy} onClick={cancel}>Cancelar</button>
          <button disabled={busy} onClick={()=>void save()}>{action.kind==='delete'?'Eliminar':'Actualizar'}</button>
        </div>}
      </article>;
    })}</div>
    <small>Los espacios se guardan en este dispositivo. Usa Actualizar para guardar cambios en un espacio existente.</small>
  </section>;
}
