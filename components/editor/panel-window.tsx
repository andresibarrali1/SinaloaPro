import {useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {readFrame,writeFrame,type WindowFrame} from '@/lib/editor/window-frame';
import {trackingNative} from '@/lib/editor/tracking-native';
import {windowSessionKey} from '@/lib/editor/window-session';
import type {Panel} from '@/lib/editor/dock-layout';

export type PanelWindow={root:HTMLElement;close:()=>void;focus:()=>void;snapshot:()=>Promise<void>};
type NativeFrame={rect:{x:number;y:number;width:number;height:number};monitor:string|null;origin:[number,number];maximized:boolean};

type Display={label:string;availLeft:number;availTop:number;availWidth:number;availHeight:number};
export type PanelPlacement={
  id:Panel;frame:WindowFrame|null;native:NativeFrame|null;
  display:Pick<Display,'label'|'availLeft'|'availTop'>|null;
};

export function capturePlacement(id:Panel):PanelPlacement{
  const key=windowSessionKey('panel-'+id);
  const get=(prefix:string)=>JSON.parse(localStorage.getItem(prefix+key)??'null');
  return {id,frame:readFrame(key),native:get('sinaloa-native-frame:'),display:get('sinaloa-display:')};
}
export function restorePlacement({id,frame,native,display}:PanelPlacement){
  const key=windowSessionKey('panel-'+id);
  writeFrame(key,frame);
  function put(prefix:string,value:unknown){
    if(value)localStorage.setItem(prefix+key,JSON.stringify(value));
    else localStorage.removeItem(prefix+key);
  }
  put('sinaloa-native-frame:',native);
  put('sinaloa-display:',display);
}
type Screens={screens:Display[];currentScreen:Display};
const browser=()=>window as Window & {getScreenDetails?:()=>Promise<Screens>};
let screens:Screens|undefined;
export function supportsDisplays(){
  return !trackingNative()&&!!browser().getScreenDetails&&!!(screen as Screen & {isExtended?:boolean}).isExtended;
}
export async function enableDisplays(ask=false){
  if(screens)return true;
  if(trackingNative()||!browser().getScreenDetails)return false;
  try{
    if(!ask&&(await navigator.permissions.query({name:'window-management' as PermissionName})).state!=='granted')return false;
    screens=await browser().getScreenDetails!();
    return true;
  }catch{return false;}
}
function webPlacement(key:string,popup:Window,saved:WindowFrame|null){
  const storage='sinaloa-display:'+key;
  let previous:Display|undefined;
  try{previous=JSON.parse(localStorage.getItem(storage)??'null');}catch{/* Sin monitor guardado */}
  if(saved&&screens){
    const contains=(s:Display)=>saved.x+saved.width/2>=s.availLeft&&saved.x+saved.width/2<s.availLeft+s.availWidth
      &&saved.y+saved.height/2>=s.availTop&&saved.y+saved.height/2<s.availTop+s.availHeight;
    const target=screens.screens.find(s=>s.label&&s.label===previous?.label)??screens.screens.find(contains)??screens.currentScreen;
    const x=saved.x+(previous?target.availLeft-previous.availLeft:0);
    const y=saved.y+(previous?target.availTop-previous.availTop:0);
    const width=Math.min(target.availWidth,saved.width+Math.max(0,popup.outerWidth-popup.innerWidth));
    const height=Math.min(target.availHeight,saved.height+Math.max(0,popup.outerHeight-popup.innerHeight));
    try{
      popup.moveTo(target.availLeft+Math.max(0,Math.min(target.availWidth-width,x-target.availLeft)),
        target.availTop+Math.max(0,Math.min(target.availHeight-height,y-target.availTop)));
      popup.resizeTo(width,height);
    }catch{/* El navegador puede limitar el movimiento de ventanas. */}
  }
  return (frame:WindowFrame)=>{
    if(!screens)return;
    const x=frame.x+frame.width/2,y=frame.y+frame.height/2;
    const display=screens.screens.find(s=>x>=s.availLeft&&x<s.availLeft+s.availWidth&&y>=s.availTop&&y<s.availTop+s.availHeight);
    if(display&&display!==previous){
      const {label,availLeft,availTop}=display;
      try{localStorage.setItem(storage,JSON.stringify({label,availLeft,availTop}));}catch{/* Opcional */}
      previous=display;
    }
  };
}

function nativePlacement(key:string,title:string,restore:boolean,closed:()=>boolean){
  const native=trackingNative();
  if(!native)return;
  const storage='sinaloa-native-frame:'+key;
  let previous='';
  try{previous=localStorage.getItem(storage)??'';}catch{/* Preferencias opcionales */}
  async function position(){
    if(!previous||!restore)return;
    // El título del documento se propaga a la ventana nativa después de abrirla.
    for(const delay of [0,100,350]){
      if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
      if(closed())return;
      try{
        await native!.core.invoke('panel_frame',{title,restore:JSON.parse(previous)});
        return;
      }catch{/* Si el panel aún no está listo se intenta de nuevo. */}
    }
  }
  const ready=position();
  let pending:Promise<void>|undefined;
  return function save(){
    return pending??=ready.then(async()=>{
      const frame=await native!.core.invoke<NativeFrame|null>('panel_frame',{title,restore:null});
      if(closed()||!frame||!frame.rect.width||!frame.rect.height)return;
      const value=JSON.stringify(frame);
      if(value!==previous){
        localStorage.setItem(storage,value);
        previous=value;
      }
    }).catch(()=>{}).finally(()=>{pending=undefined;});
  };
}

export function openPanelWindow(id:Panel,label:string,width:number,height:number,onClose:()=>void,drop?:{x:number;y:number}):PanelWindow {
  const key=windowSessionKey('panel-'+id);
  const saved=readFrame(key);
  const w=saved?.width??Math.min(1200,Math.max(id==='meters'?270:500,width));
  const h=saved?.height??Math.min(850,Math.max(350,height));
  const left=drop?drop.x-w/2:saved?.x??window.screenX+65;
  const top=drop?drop.y-16:saved?.y??window.screenY+75;
  const popup=window.open('about:blank','_blank',[
    'popup=yes','resizable=yes','width='+Math.round(w),'height='+Math.round(h),
    'left='+Math.round(left),'top='+Math.round(top),
  ].join(','));
  if(!popup)throw new Error('Permite las ventanas emergentes de Sinaloa Pro y vuelve a intentarlo.');
  try{
    const doc=popup.document;
    doc.title=label+' · Sinaloa Pro';
    let done=false,previous='';
    const saveNative=nativePlacement(key,doc.title,!drop,()=>done);
    const saveDisplay=saveNative?undefined:webPlacement(key,popup,drop?null:saved);
    doc.documentElement.lang='es';
    doc.documentElement.className=document.documentElement.className;
    doc.body.className=document.body.className;
    const base=doc.createElement('base');
    base.href=document.baseURI;
    doc.head.appendChild(base);
    for(const sheet of Array.from(document.styleSheets)){
      try{
        const copy=doc.createElement('style');
        copy.textContent=Array.from(sheet.cssRules,r=>r.cssText).join('\n');
        doc.head.appendChild(copy);
      }catch{
        if(sheet.href){
          const link=doc.createElement('link');
          link.rel='stylesheet';link.href=sheet.href;doc.head.appendChild(link);
        }
      }
    }
    const root=doc.createElement('main');
    root.className='editor dock-external';
    doc.body.appendChild(root);
    function remember(){
      if(!popup||popup.closed||popup.innerWidth<100||popup.innerHeight<100||popup.screenX<=-30000||popup.screenY<=-30000)return;
      const frame={x:popup.screenX,y:popup.screenY,width:popup.innerWidth,height:popup.innerHeight};
      saveDisplay?.(frame);
      const signature=JSON.stringify(frame);
      if(signature!==previous){writeFrame(key,frame);previous=signature;}
    }
    function keydown(e:KeyboardEvent){
      if(e.defaultPrevented||e.repeat&&e.key===' '||(e.target as Element)?.closest?.('input,textarea,select,[contenteditable]'))return;
      if(!window.dispatchEvent(new KeyboardEvent('keydown',e)))e.preventDefault();
    }
    function close(){
      if(done)return;
      done=true;
      window.clearInterval(poll);
      window.removeEventListener('pagehide',close);
      try{
        remember();
        popup?.removeEventListener('pagehide',close);
        popup?.removeEventListener('keydown',keydown);
        popup?.close();
      }catch{/* La ventana puede haberse cerrado desde el sistema. */}
      onClose();
    }
    async function snapshot(){
      if(done)return;
      remember();
      await saveNative?.();
    }
    const poll=window.setInterval(()=>{
      try{
        if(popup.closed||popup.document!==doc||!root.isConnected)close();
        else void snapshot();
      }catch{close();}
    },650);
    popup.addEventListener('pagehide',close);
    popup.addEventListener('keydown',keydown);
    window.addEventListener('pagehide',close);
    void snapshot();
    popup.focus();
    return {root,close,focus:()=>popup.focus(),snapshot};
  }catch{
    popup.close();
    throw new Error('No se pudo abrir el panel en otra ventana. El panel sigue en el editor.');
  }
}

// Mantener el destino del portal al moverlo de documento evita recrear el lienzo,
// perder la posición de desplazamiento o desmontar los controles de reproducción.
export function PanelSurface({external,children}:{external?:PanelWindow;children:ReactNode}){
  const home=useRef<HTMLDivElement>(null);
  const [surface]=useState(()=>{
    const node=document.createElement('div');
    node.style.display='contents';
    return node;
  });
  useLayoutEffect(()=>{
    const scroll=Array.from(surface.querySelectorAll('*')).filter(n=>n.scrollLeft||n.scrollTop)
      .map(n=>({n,x:n.scrollLeft,y:n.scrollTop}));
    (external?.root??home.current!).appendChild(surface);
    for(const {n,x,y} of scroll)n.scrollTo(x,y);
  },[external,surface]);
  useLayoutEffect(()=>()=>{surface.remove();},[surface]);
  return <><div ref={home} style={{display:'contents'}}/>{createPortal(children,surface)}</>;
}
