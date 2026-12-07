import {useEffect,useState,type RefObject,type CSSProperties} from 'react';
/** Always-visible horizontal navigation, independent of OS overlay scrollbars. */
export function TimelineScrollbar({target,width}:{target:RefObject<HTMLDivElement|null>;width:number}){
 const [view,setView]=useState({left:0,max:0,fraction:1});
 useEffect(()=>{
  const el=target.current;if(!el)return;
  const sync=()=>setView({left:el.scrollLeft,max:Math.max(0,el.scrollWidth-el.clientWidth),fraction:Math.min(1,el.clientWidth/Math.max(1,el.scrollWidth))});
  const observer=new ResizeObserver(sync);observer.observe(el);if(el.firstElementChild)observer.observe(el.firstElementChild);
  el.addEventListener('scroll',sync,{passive:true});sync();
  return()=>{observer.disconnect();el.removeEventListener('scroll',sync);};
 },[target,width]);
 const move=(value:number)=>{if(target.current)target.current.scrollLeft=value;};
 return <div className="timeline-scrollbar" aria-label="Desplazamiento horizontal de la línea del tiempo">
  <button aria-label="Desplazar línea del tiempo a la izquierda" disabled={!view.max} onClick={()=>move(view.left-80)}>◀</button>
  <input type="range" aria-label="Desplazar línea del tiempo" min={0} max={view.max||1} step={1} value={Math.min(view.max,view.left)} disabled={!view.max} onChange={e=>move(Number(e.target.value))} style={{'--scroll-thumb':`${Math.max(3,view.fraction*100)}%`} as CSSProperties}/>
  <button aria-label="Desplazar línea del tiempo a la derecha" disabled={!view.max} onClick={()=>move(view.left+80)}>▶</button>
 </div>;
}
