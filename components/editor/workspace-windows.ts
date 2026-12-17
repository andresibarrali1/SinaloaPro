'use client';
import {fitFrame,readFrame,writeFrame} from '../../lib/editor/window-frame';
import {rememberEditorPopup} from '../../lib/editor/window-session';
import {useEffect} from 'react';

// Los dos editores de recorte gestionan sus propios tiradores y coordenadas.
const windows = '.editor-dialog:not(.floating-dialog),.tracking-dialog,.project-hub-panel,.welcome-card,.render-success-card';
const headers = '[data-slot="dialog-title"],.render-hero,.tracking-dialog h2,.hub-header,.welcome-title,.welcome-brand,.render-success-title,.render-success-check';
const controls = 'button,input,select,textarea,a,[role="button"]';
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(value,max));

function place(node:HTMLElement,left:number,top:number){
  const style=node.style;
  style.setProperty('position','fixed','important');
  style.setProperty('translate','none','important');
  style.setProperty('transform','none','important');
  style.left=clamp(left,0,window.innerWidth-node.offsetWidth)+'px';
  style.top=clamp(top,0,window.innerHeight-node.offsetHeight)+'px';
  node.dataset.placed='true';
}

// El ref se ejecuta al montar la ventana, antes de que aparezca en pantalla.
export function restoreWorkspaceWindow(node:HTMLElement|null){
  if(!node||!node.dataset.window||!node.matches(windows))return;
  const saved=readFrame(node.dataset.window);
  if(!saved)return;
  const frame=fitFrame(saved);
  node.dataset.resized='true';
  node.style.setProperty('width',frame.width+'px','important');
  node.style.setProperty('height',frame.height+'px','important');
  place(node,frame.x,frame.y);
}

function reset(node:HTMLElement){
  if(node.dataset.window)writeFrame(node.dataset.window,null);
  for(const key of ['position','translate','transform','left','top','width','height'])node.style.removeProperty(key);
  delete node.dataset.placed;
  delete node.dataset.resized;
}

export function useWorkspaceWindows(){
  useEffect(rememberEditorPopup,[]);
  useEffect(()=>{
    let active:{node:HTMLElement; rect:DOMRect; x:number; y:number; id:number; resize:boolean}|undefined;
    function start(e:PointerEvent){
      if(e.button!==0||!e.isPrimary||!(e.target instanceof Element))return;
      const node=e.target.closest<HTMLElement>(windows);
      if(!node)return;
      const rect=node.getBoundingClientRect();
      const resize=e.clientX>=rect.right-18&&e.clientY>=rect.bottom-18;
      const handle=e.target.closest(headers);
      if(!resize&&(!handle||e.target.closest(controls)))return;
      e.preventDefault();
      e.stopPropagation();
      (resize?node:handle!).setPointerCapture(e.pointerId);
      active={node,rect,x:e.clientX,y:e.clientY,id:e.pointerId,resize};
    }
    function move(e:PointerEvent){
      if(!active||active.id!==e.pointerId)return;
      const {node,rect,x,y,resize}=active;
      if(!node.isConnected){active=undefined;return;}
      if(resize){
        node.dataset.resized='true';
        node.style.setProperty('width',clamp(rect.width+e.clientX-x,340,innerWidth-rect.left)+'px','important');
        node.style.setProperty('height',clamp(rect.height+e.clientY-y,170,innerHeight-rect.top)+'px','important');
        place(node,rect.left,rect.top);
      }else place(node,rect.left+e.clientX-x,rect.top+e.clientY-y);
    }
    function finish(e:PointerEvent){
      if(active?.id!==e.pointerId)return;
      const {node}=active;
      active=undefined;
      if(node.isConnected&&node.dataset.window&&node.dataset.placed){
        writeFrame(node.dataset.window,node.getBoundingClientRect());
      }
    }
    function restore(e:MouseEvent){
      if(!(e.target instanceof Element)||!e.target.closest(headers)||e.target.closest(controls))return;
      const node=e.target.closest<HTMLElement>(windows);
      if(node)reset(node);
    }
    function fit(){
      document.querySelectorAll<HTMLElement>('[data-placed=true]').forEach(node=>{
        if(node.dataset.window)restoreWorkspaceWindow(node);
      });
    }
    document.addEventListener('pointerdown',start,true);
    document.addEventListener('pointermove',move,true);
    document.addEventListener('pointerup',finish,true);
    document.addEventListener('pointercancel',finish,true);
    document.addEventListener('dblclick',restore,true);
    window.addEventListener('resize',fit);
    return()=>{
      document.removeEventListener('pointerdown',start,true);
      document.removeEventListener('pointermove',move,true);
      document.removeEventListener('pointerup',finish,true);
      document.removeEventListener('pointercancel',finish,true);
      document.removeEventListener('dblclick',restore,true);
      window.removeEventListener('resize',fit);
    };
  },[]);
}
