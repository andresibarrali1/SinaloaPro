'use client';
import {trackingNative} from '@/lib/editor/tracking-native';
import {useEffect,useRef,useSyncExternalStore} from 'react';

type RecordingState='idle'|'recording'|'paused';
const recorders=new Map<symbol,RecordingState>();
const listeners=new Set<()=>void>();
let current:RecordingState='idle';
let restoreIcons:(()=>void)|undefined;
let nativeUpdate:Promise<unknown>=Promise.resolve();
const subscribe=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};};
const snapshot=()=>current;
const serverSnapshot=():RecordingState=>'idle';
const icon=(state:RecordingState)=>state==='idle'?'/favicon-s-pro-v3.svg':`/icons/sinaloa-${state}.png`;

function syncNative(next:RecordingState){
 // Keep native updates ordered when pause/resume/stop happen in quick succession.
 const native=(window as unknown as {__TAURI__?:{core:{invoke:(command:string,args:unknown)=>Promise<unknown>}}}).__TAURI__;
 if(native)nativeUpdate=nativeUpdate.catch(()=>{}).then(()=>native.core.invoke('set_recording_indicator',{state:next})).catch(error=>console.warn('No se pudo actualizar el icono de grabación.',error));
}

function refresh(){
 // One paused recorder must not hide another recorder that is still capturing.
 const states=[...recorders.values()];
 const next=states.includes('recording')?'recording':states.includes('paused')?'paused':'idle';
 if(next===current)return;
 current=next;
 if(next==='idle'){restoreIcons?.();restoreIcons=undefined;}
 else{
  if(!restoreIcons){
   const links=Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'));
   const original=links.map(link=>({link,href:link.getAttribute('href'),type:link.getAttribute('type'),sizes:link.getAttribute('sizes')}));
   restoreIcons=()=>{for(const {link,...attrs} of original)for(const [key,value] of Object.entries(attrs))value===null?link.removeAttribute(key):link.setAttribute(key,value);};
  }
  for(const link of document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')){link.href=icon(next);link.type='image/png';link.sizes='64x64';}
 }
 syncNative(next);
 for(const listener of listeners)listener();
}

export function useRecordingIndicator(recording:boolean,paused:boolean,kind:'voice'|'screen',pause:()=>void,resume:()=>void,stop:()=>void,follow?:boolean,setFollow?:(enabled:boolean)=>void){
 const controls=useRef({pause,resume,stop,follow,setFollow});
 controls.current={pause,resume,stop,follow,setFollow};
 const session=useRef<string|null>(null);
 useEffect(()=>{
  const native=trackingNative();
  if(!recording||!native||!navigator.userAgent.includes('Windows'))return;
  const id=crypto.randomUUID();
  session.current=id;
  const listener=native.event.listen<[string,string]>('recording-control',({payload:[target,action]})=>{
   if(session.current!==id||target!==id)return;
   if(action==='pause'||action==='resume'||action==='stop')controls.current[action]();
   if(controls.current.follow!==undefined&&(action==='follow'||action==='unfollow'))controls.current.setFollow?.(action==='follow');
  });
  return()=>{
   session.current=null;
   void listener.then(remove=>remove()).catch(console.warn);
   void native.core.invoke('recording_tasks',{id,kind,active:false,paused:false}).catch(console.warn);
  };
 },[kind,recording]);
 useEffect(()=>{
  const id=session.current;
  if(id&&recording)void trackingNative()?.core.invoke('recording_tasks',{id,kind,active:true,paused,follow:follow??null}).catch(console.warn);
 },[kind,recording,paused,follow]);
 const id=useRef(Symbol('recorder'));
 useEffect(()=>{recorders.set(id.current,recording?(paused?'paused':'recording'):'idle');refresh();},[recording,paused]);
 useEffect(()=>{const key=id.current;return()=>{recorders.delete(key);refresh();};},[]);
}

export function RecordingLogo(){
 const state=useSyncExternalStore(subscribe,snapshot,serverSnapshot);
 useEffect(()=>{syncNative(current);},[]);
 const label=state==='recording'?'Sinaloa Pro · Grabando':state==='paused'?'Sinaloa Pro · Grabación en pausa':'Sinaloa Pro';
 return <img className="recording-brand" src={icon(state)} alt={label} title={label} data-recording-state={state} width={20} height={20}/>;
}
