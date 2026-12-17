 'use client';
import {readFrame,writeFrame} from '../../lib/editor/window-frame';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Mic,Monitor,Maximize2,Pause,Play,Square} from 'lucide-react';
type Props={cursorControl?:React.ReactNode;kind:'voice'|'screen';elapsed:number;recording:boolean;paused:boolean;status:string;onRestore:()=>void;onPause:()=>void;onStop:()=>void};
type Point={x:number;y:number};

/** Only the dialog is hidden. Capture and processing stay owned by the mounted recorder. */
export function RecorderDock({cursorControl,kind,elapsed,recording,paused,status,onRestore,onPause,onStop}:Props){
 const dock=useRef<HTMLElement>(null),drag=useRef<{x:number;y:number;left:number;top:number}|null>(null);
 const [host,setHost]=useState<HTMLElement|null>(null),[position,setPosition]=useState<Point|null>(()=>readFrame('dock-'+kind));
 // Keep the controls inside the active modal's focus/accessibility boundary. A manual
 // popover puts them in the browser top layer, outside its clipping and transforms.
 useEffect(()=>{
  const update=()=>{const dialogs=Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]')).filter(el=>el.dataset.state!=='closed'&&el.getClientRects().length>0&&!el.closest('[aria-hidden="true"]'));
   const next=dialogs.at(-1)??document.body;setHost(current=>current===next?current:next);};
  update();const observer=new MutationObserver(update);observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-state','aria-hidden']});
  return()=>observer.disconnect();
 },[]);
 const move=(x:number,y:number,save=true)=>{const rect=dock.current?.getBoundingClientRect();const next={x:Math.max(8,Math.min(window.innerWidth-(rect?.width??340)-8,x)),y:Math.max(8,Math.min(window.innerHeight-(rect?.height??120)-8,y))};if(save&&rect)writeFrame('dock-'+kind,{...next,width:rect.width,height:rect.height});setPosition(next);};
 useLayoutEffect(()=>{const node=dock.current;if(!node)return;
  if(node.showPopover&&!node.matches(':popover-open'))node.showPopover();
  const fit=()=>{const point=readFrame('dock-'+kind);move(point?.x??window.innerWidth-358,point?.y??window.innerHeight-node.getBoundingClientRect().height-(kind==='voice'?18:150),false);};fit();
  const observer=new ResizeObserver(fit);observer.observe(node);window.addEventListener('resize',fit);
  return()=>{observer.disconnect();window.removeEventListener('resize',fit);};
 },[host,kind]);
 const title=kind==='voice'?'Grabación de voz':'Grabación de pantalla';
 const stamp=`${Math.floor(elapsed/60).toString().padStart(2,'0')}:${Math.floor(elapsed%60).toString().padStart(2,'0')}`;
 if(!host)return null;
 return createPortal(<section ref={dock} popover="manual" style={position?{left:position.x,top:position.y}:undefined} className={`recorder-dock recorder-dock-${kind}`} role="region" aria-label={`${title} minimizada`} onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
 <header tabIndex={0} aria-label={`Mover ${title.toLowerCase()}`} title="Arrastra para mover; también puedes usar las flechas" onKeyDown={e=>{const step=e.shiftKey?30:10;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();move((position?.x??0)+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),(position?.y??0)+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0));}}} onPointerDown={e=>{if(e.button!==0||(e.target as HTMLElement).closest('button'))return;e.preventDefault();const rect=dock.current!.getBoundingClientRect();drag.current={x:e.clientX,y:e.clientY,left:rect.left,top:rect.top};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(drag.current)move(drag.current.left+e.clientX-drag.current.x,drag.current.top+e.clientY-drag.current.y);}} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}} onLostPointerCapture={()=>{drag.current=null;}}>{kind==='voice'?<Mic size={17}/>:<Monitor size={17}/>}<strong>{title}</strong><button type="button" onClick={onRestore} aria-label={`Restaurar ${title.toLowerCase()}`} title="Restaurar ventana"><Maximize2 size={16}/></button></header>
 <div className="recorder-dock-body"><span className={recording&&!paused?'recording-indicator':''}/><output aria-label="Duración de la grabación">{stamp}</output><span>{status}</span></div>
 {cursorControl}
 <footer>{recording&&<><button type="button" onClick={onPause}>{paused?<Play size={14}/>:<Pause size={14}/>} {paused?'Reanudar':'Pausar'}</button><button type="button" onClick={onStop}><Square size={14}/> Detener grabación</button></>}<button type="button" onClick={onRestore}>Abrir grabador</button></footer>
 </section>,host);
}
