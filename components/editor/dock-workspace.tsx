import {Children,forwardRef,isValidElement,useImperativeHandle,useLayoutEffect,useRef,useState,type PointerEvent,type ReactNode} from 'react';
import {GripHorizontal,PanelsTopLeft,PictureInPicture2,CornerDownLeft,ExternalLink} from 'lucide-react';
import {PanelSurface,openPanelWindow,type PanelWindow,enableDisplays,supportsDisplays,capturePlacement,restorePlacement,type PanelPlacement} from './panel-window';
import {windowSessionKey} from '@/lib/editor/window-session';
import {Tabs,TabsList,TabsTrigger} from '@/components/ui/tabs';
import {catalogs,panels,changeRatio,fitBox,geometry,initialLayout,insertPanel,isCatalog,removePanel,storageKey,validLayout,type Panel,type Box,type Layout,type Edge} from '@/lib/editor/dock-layout';
import './dock-workspace.css';

const names:Record<string,string>={...Object.fromEntries(catalogs.map(([id,name])=>[id,name])),
  media:'Medios y recursos',preview:'Vista previa',timeline:'Línea de tiempo',meters:'Medidores'};
const sides={left:'izquierda',right:'derecha',top:'arriba',bottom:'abajo'};
type Props={tab:string;select:(v:string)=>void;toolbar:ReactNode;meta:ReactNode;children:ReactNode;
  preview:ReactNode;meters:ReactNode;timeline:ReactNode};
type Hint={box:Box;text:string;dock:boolean};
export type WorkspaceSnapshot={layout:Layout;tab:string;front:Panel|null;external:PanelPlacement[]};
export type WorkspaceActions={
  reset:()=>void;recover:()=>void;beforeClose:()=>Promise<void>;cancelClose:()=>void;
  capture:()=>Promise<WorkspaceSnapshot>;apply:(snapshot:WorkspaceSnapshot)=>void;
};
const externalKey=()=>windowSessionKey('sinaloa-external-panels-v1');
function loadExternal():Set<Panel>{
  try{
    const ids=JSON.parse(localStorage.getItem(externalKey())??'[]');
    if(Array.isArray(ids))return new Set(ids.filter(id=>panels.includes(id)));
  }catch{/* Una preferencia dañada no debe impedir abrir el editor. */}
  return new Set();
}

function load(width:number,height:number){
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey)??'null');
    if(validLayout(saved))return saved as Layout;
    const old=JSON.parse(localStorage.getItem('corte15-layout')??'{}');
    if(Number.isFinite(old.upper)&&Number.isFinite(old.left))return initialLayout(width,height,old.upper,old.left);
  }catch{/* Preferences are optional. */}
  return initialLayout(width,height);
}

export const DockWorkspace=forwardRef<WorkspaceActions,Props>(function DockWorkspace(props,ref){
  const host=useRef<HTMLDivElement>(null);
  const [size,setSize]=useState({width:0,height:0});
  const [saved,setSaved]=useState<Layout|null>(null);
  const [draft,setDraft]=useState<Layout|null>(null);
  const [hint,setHint]=useState<Hint|null>(null);
  const [front,raise]=useState<Panel|null>(null);
  const windows=useRef(new Map<Panel,PanelWindow>());
  const wanted=useRef(new Set<Panel>());
  const leaving=useRef(false);
  const [blocked,setBlocked]=useState<Panel[]>([]);
  function persist(){
    if(leaving.current)return;
    try{localStorage.setItem(externalKey(),JSON.stringify([...wanted.current]));}catch{/* Almacenamiento bloqueado */}
    setBlocked([...wanted.current].filter(id=>!windows.current.has(id)));
  }
  const [external,setExternal]=useState(new Set<Panel>());
  const [notice,setNotice]=useState('');
  const [displayAccess,setDisplayAccess]=useState(false);
  const [displayDenied,setDisplayDenied]=useState(false);
  function recover(){
    wanted.current.clear();
    for(const window of [...windows.current.values()])window.close();
    persist();
    setNotice('');
  }
  function popOut(id:Panel,r:Box,drop?:{x:number;y:number}){
    const opened=windows.current;
    if(opened.has(id)){opened.get(id)!.focus();return;}
    try{
      const child=openPanelWindow(id,names[id],r.width,r.height,()=>{
        opened.delete(id);setExternal(new Set(opened.keys()));raise(id);
        if(!leaving.current){wanted.current.delete(id);persist();}
      },drop);
      opened.set(id,child);
      wanted.current.add(id);
      persist();
      setExternal(new Set(opened.keys()));
      setNotice('');
    }catch(error){
      if(!wanted.current.has(id))setNotice((error as Error).message);
      else persist();
    }
  }
  function restoreExternal(){
    setNotice('');
    for(const id of wanted.current){
      if(!windows.current.has(id))popOut(id,{left:0,top:0,width:id==='meters'?270:680,height:430});
    }
  }
  async function beforeClose(){
    persist();
    leaving.current=true;
    await Promise.allSettled([...windows.current.values()].map(w=>w.snapshot()));
  }
  const gesture=useRef<((cancel:boolean)=>void)|null>(null);
  const {width,height}=size;
  function commit(next:Layout){
    setSaved(next);
    try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{/* Private browsing */}
  }
  async function capture():Promise<WorkspaceSnapshot>{
    if(!saved)throw new Error('La interfaz aún se está preparando.');
    await Promise.all([...windows.current.values()].map(w=>w.snapshot()));
    return {layout:saved,tab:props.tab,front,external:[...wanted.current].map(capturePlacement)};
  }
  function apply(snapshot:WorkspaceSnapshot){
    gesture.current?.(true);
    recover();
    commit(snapshot.layout);
    props.select(snapshot.tab);
    raise(snapshot.front);
    for(const placement of snapshot.external){
      restorePlacement(placement);
      wanted.current.add(placement.id);
    }
    // Abrir en el mismo clic para conservar el permiso de ventanas emergentes.
    persist();
    restoreExternal();
  }
  useImperativeHandle(ref,()=>({recover,beforeClose,capture,apply,cancelClose(){leaving.current=false;},reset(){
    gesture.current?.(true);
    recover();
    commit(initialLayout(width,height));
    props.select('media');
    raise(null);
  }}),[width,height,props.select,props.tab,saved,front]);
  useLayoutEffect(()=>{
    const el=host.current!;
    const measure=()=>{
      const width=el.clientWidth,height=el.clientHeight;
      if(!width||!height)return;
      setSize({width,height});
      setSaved(prev=>prev??load(width,height));
    };
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(el);
    // La salida del editor no equivale a cerrar cada panel de forma individual.
    const hide=()=>{leaving.current=true;};
    const show=()=>{
      leaving.current=false;
      wanted.current=loadExternal();
      void enableDisplays().then(allowed=>{
        if(leaving.current)return;
        setDisplayAccess(allowed);
        restoreExternal();
      });
    };
    const resume=(event:PageTransitionEvent)=>{if(event.persisted)show();};
    window.addEventListener('pagehide',hide,true);
    window.addEventListener('pageshow',resume);
    const launch=window.setTimeout(show,0);
    return ()=>{
      window.clearTimeout(launch);
      window.removeEventListener('pagehide',hide,true);
      window.removeEventListener('pageshow',resume);
      observer.disconnect();gesture.current?.(true);hide();
      for(const panel of [...windows.current.values()])panel.close();
    };
  },[]);
  const layout=draft??saved;
  const {boxes,bars}=geometry(layout?.root??null,{left:0,top:0,width,height},external);
  const floating=layout?.floating??{};
  const detached=(id:Panel)=>isCatalog(id)&&!!(external.has(id)||boxes[id]||floating[id]);
  const active=detached(props.tab as Panel)?'media':props.tab;
  useLayoutEffect(()=>{
    if(detached(props.tab as Panel))raise(props.tab as Panel);
    windows.current.get(props.tab as Panel)?.focus();
  },[props.tab,saved]);
  const contents=Children.toArray(props.children).filter(isValidElement<{value:Panel}>);
  const slot=(id:Panel)=>contents.find(item=>item.props.value===id);
  function frame(id:Panel){return floating[id]?fitBox(floating[id]!,id,width,height):boxes[id]!;}

  // El puntero puede salir del tirador durante el cambio de tamaño.
  function track(e:PointerEvent,move:(dx:number,dy:number,ev:globalThis.PointerEvent)=>()=>void){
    if(e.button!==0||!e.isPrimary||gesture.current)return;
    const {clientX,clientY,pointerId}=e;
    let finish:(()=>void)|undefined;
    function update(ev:globalThis.PointerEvent){
      if(ev.pointerId!==pointerId)return;
      const dx=ev.clientX-clientX,dy=ev.clientY-clientY;
      if(!finish&&Math.hypot(dx,dy)<5)return;
      finish=move(dx,dy,ev);
    }
    function end(cancel:boolean){
      window.removeEventListener('pointermove',update);
      window.removeEventListener('pointerup',up);
      window.removeEventListener('pointercancel',abort);
      window.removeEventListener('blur',abort);
      window.removeEventListener('keydown',key,true);
      gesture.current=null;
      setDraft(null);setHint(null);
      if(!cancel)finish?.();
    }
    function up(ev:globalThis.PointerEvent){if(ev.pointerId===pointerId){update(ev);end(false);}}
    function abort(){end(true);}
    function key(ev:KeyboardEvent){if(ev.key==='Escape'){ev.stopPropagation();abort();}}
    gesture.current=end;
    window.addEventListener('pointermove',update);
    window.addEventListener('pointerup',up);
    window.addEventListener('pointercancel',abort);
    window.addEventListener('blur',abort);
    window.addEventListener('keydown',key,true);
  }
  function place(id:Panel,box:Box,target?:Panel,edge?:Edge){
    const rest={...floating};
    delete rest[id];
    const root=removePanel(layout!.root,id);
    if(edge){
      if(!root)commit({root:id,floating:rest});
      else if(!target)commit({root:{axis:'y',ratio:.52,a:root,b:id},floating:rest});
      else commit({root:insertPanel(root,id,target,edge),floating:rest});
    }
    else if(target==='media'&&isCatalog(id)){
      commit({root,floating:rest});props.select(id);raise('media');return;
    }else{
      commit({root,floating:{...rest,[id]:box}});raise(id);
    }
    if(isCatalog(id))props.select('media');
  }
  function drag(e:PointerEvent,id:Panel,fromTab=false){
    if(!layout||e.button!==0||!e.isPrimary)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect=host.current!.getBoundingClientRect();
    const start=frame(fromTab?'media':id);
    const startWidth=floating[id]?start.width:Math.min(start.width,id==='timeline'?1000:620);
    const grabX=fromTab?70:(e.clientX-rect.left-start.left)*startWidth/start.width;
    const grabY=fromTab?12:e.clientY-rect.top-start.top;
    track(e,(_dx,_dy,event)=>{
      const x=event.clientX-rect.left,y=event.clientY-rect.top;
      const box=fitBox({left:x-grabX,top:y-grabY,width:startWidth,height:floating[id]?start.height:Math.min(470,start.height)},id,width,height);
      if(event.clientX<0||event.clientY<0||event.clientX>=window.innerWidth||event.clientY>=window.innerHeight){
        setHint({box,text:'Abrir en otra ventana · '+names[id],dock:true});
        return ()=>popOut(id,box,{x:event.screenX,y:event.screenY});
      }
      if(!event.altKey){
        if(!layout.root&&Math.min(x,y,width-x,height-y)<65&&x>=0&&y>=0&&x<=width&&y<=height){
          setHint({box:{left:0,top:0,width,height},text:'Anclar en el editor',dock:true});
          return ()=>place(id,box,undefined,'bottom');
        }
        const target=panels.find(k=>{
          const r=boxes[k];
          return k!==id&&r&&x>=r.left&&x<=r.left+r.width&&y>=r.top&&y<=r.top+r.height;
        });
        if(target){
          const r=boxes[target]!;
          const distances={left:x-r.left,right:r.left+r.width-x,top:y-r.top,bottom:r.top+r.height-y};
          const edge=(Object.keys(distances) as Edge[]).sort((a,b)=>distances[a]-distances[b])[0];
          if(distances[edge]<Math.min(65,(edge==='top'||edge==='bottom'?r.height:r.width)*.26)){
            const root=insertPanel(removePanel(layout.root,id)!,id,target,edge);
            const preview=geometry(root,{left:0,top:0,width,height},external).boxes[id]!;
            setHint({box:preview,text:'Anclar '+sides[edge]+' · '+names[target],dock:true});
            return ()=>place(id,box,target,edge);
          }
          if(target==='media'&&isCatalog(id)&&!fromTab){
            setHint({box:r,text:'Volver a las pestañas',dock:true});
            return ()=>place(id,box,'media');
          }
        }
      }
      setHint({box,text:'Flotante · '+names[id],dock:false});
      return ()=>place(id,box);
    });
  }
  function renderContent(id:Panel){
    if(id==='preview'||id==='meters'||id==='timeline')return props[id];
    if(id!=='media')return <section className="media-panel"><Tabs value={id} className="media-tabs">{slot(id)}</Tabs></section>;
    return <section className="media-panel">{props.toolbar}
      <Tabs value={active} onValueChange={props.select} className="media-tabs">
        {contents.filter(item=>!detached(item.props.value))}
        {props.meta}
        <TabsList className="panel-tabs">
          {catalogs.map(([key,label,short])=>detached(key)?null:
            <TabsTrigger key={key} value={key} aria-label={label} title={label+' · Arrastra para mover'}
              onPointerDown={e=>{if(!external.has('media'))drag(e,key,key!=='media');}}>
              <span className="tab-full">{label}</span><span className="tab-short">{short}</span>
            </TabsTrigger>)}
        </TabsList>
      </Tabs>
    </section>;
  }
  return <div className="dock-space" ref={host}>
    {notice&&<div className="dock-notice" role="alert">{notice}<button onClick={()=>setNotice('')}>Cerrar</button></div>}
    {!notice&&blocked.length>0&&<div className="dock-notice" role="alert">
      <span>Quedan paneles por abrir. Permite las ventanas emergentes para restaurarlos automáticamente.</span>
      <button onClick={restoreExternal}>Restaurar paneles ({blocked.length})</button>
      <button onClick={()=>{for(const id of blocked)wanted.current.delete(id);persist();}}>Dejar en el editor</button>
    </div>}
    {external.size>0&&!Object.keys(boxes).length&&<button className="dock-recover" onClick={recover}>Recuperar paneles externos</button>}
    {layout&&panels.map(id=>{
      const child=windows.current.get(id);
      const r=child?{left:0,top:0,width:0,height:0}:frame(id);
      if(!r)return null;
      const loose=!!floating[id],tab=isCatalog(id);
      const label=names[id];
      const action=loose?'Anclar ':'Desprender ';
      function toggle(){
        if(loose){
          const target=id==='timeline'?undefined:panels.find(k=>boxes[k]);
          place(id,r,target,id==='timeline'?'bottom':id==='media'?'left':'right');
        }else place(id,fitBox({...r,width:Math.min(r.width,710),height:Math.min(r.height,460),left:r.left+26,top:r.top+32},id,width,height));
      }
      return <PanelSurface key={id} external={child}><div data-panel={id} data-floating={!child&&loose} className="dock-panel"
        style={child?undefined:{...r,zIndex:loose?(front===id?14:12):undefined}} onPointerDownCapture={()=>{if(loose&&!child)raise(id);}}>
        {child?<div className="dock-head"><strong>{label}</strong>
          {!displayAccess&&supportsDisplays()&&<button type="button" onClick={async()=>{
            const allowed=await enableDisplays(true);
            setDisplayAccess(allowed);setDisplayDenied(!allowed);
          }}>{displayDenied?'Permite gestionar ventanas en el navegador':'Recordar monitor'}</button>}
          <button type="button" onClick={child.close}><CornerDownLeft size={14}/>Volver al editor</button>
        </div>:
        <div className="dock-head">
          <div className="dock-grip" title="Arrastra fuera del editor para abrir otra ventana o al borde de un panel para anclar. Alt para dejar flotante."
            onPointerDown={e=>drag(e,id)} onDoubleClick={toggle}>
            <GripHorizontal size={14}/><span>{label}</span>
          </div>
          {tab&&<button type="button" title="Volver a Medios y recursos" aria-label={'Reintegrar '+label} onClick={()=>place(id,r,'media')}><CornerDownLeft size={14}/></button>}
          {id==='media'&&active!=='media'&&<button type="button" className="dock-open-tab"
            title={'Abrir solo '+names[active]+' en otra ventana'} aria-label={'Abrir '+names[active]+' en otra ventana'}
            onClick={()=>popOut(active as Panel,r)}>{names[active]}<ExternalLink size={12}/></button>}
          <button type="button" title={'Abrir '+label+' en otra ventana · Mover a otro monitor'} aria-label={'Abrir '+label+' en otra ventana'} onClick={()=>popOut(id,r)}><ExternalLink size={13}/></button>
          <button type="button" title={action+label} aria-label={action+label} onClick={toggle}>
            {loose?<PanelsTopLeft size={13}/>:<PictureInPicture2 size={14}/>}
          </button>
        </div>}
        {renderContent(id)}
        {loose&&!child&&<div className="dock-corner" title="Cambiar tamaño" onPointerDown={e=>track(e,(dx,dy)=>{
          const next={...layout,floating:{...floating,[id]:fitBox({...r,width:Math.min(width-r.left,r.width+dx),height:Math.min(height-r.top,r.height+dy)},id,width,height)}};
          setDraft(next);return ()=>commit(next);
        })}/>}
      </div></PanelSurface>;
    })}
    {layout&&bars.map(({split,rect,space,offset},i)=>{
      const x=split.axis==='x',meters=split.b==='meters'||split.a==='meters';
      return <div key={i} className={'splitter '+(x?'vertical':'horizontal')+(meters?' meters-splitter':'')}
        role="separator" aria-orientation={x?'vertical':'horizontal'} aria-label={meters?'Ajustar los medidores':'Ajustar paneles'}
        style={rect} onPointerDown={e=>track(e,(dx,dy)=>{
          const next={...layout,root:changeRatio(layout.root!,split,(offset+(x?dx:dy))/space)};
          setDraft(next);return ()=>commit(next);
        })}/>;
    })}
    {hint&&<div className="dock-hint" data-anchor={hint.dock} style={hint.box}><span>{hint.text}</span></div>}
  </div>;
});
