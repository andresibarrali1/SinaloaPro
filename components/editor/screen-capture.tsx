import {restoreWorkspaceWindow} from './workspace-windows';
import {useEffect,useRef,useState} from 'react';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
export const captureName=()=>`Captura ${new Date().toISOString().replace(/[:.]/g,'-')}.png`;
export async function captureDesktopFrame():Promise<File>{
 if(!navigator.mediaDevices?.getDisplayMedia)throw new Error('La captura de pantalla no está disponible en este navegador.');
 const stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});
 const video=document.createElement('video');video.muted=true;video.srcObject=stream;
 try{
  await video.play();
  if(!video.videoWidth)await new Promise<void>((resolve,reject)=>{video.onloadeddata=()=>resolve();video.onerror=()=>reject(new Error('No se pudo leer la pantalla.'));});
  const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;canvas.getContext('2d')!.drawImage(video,0,0);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('No se pudo capturar la imagen.')),'image/png'));
  return new File([blob],captureName(),{type:'image/png'});
 }finally{stream.getTracks().forEach(track=>track.stop());video.srcObject=null;}
}
type Point={x:number;y:number};
export function ScreenCaptureCrop({file,onInsert,onClose}:{file:File;onInsert:(file:File)=>Promise<void>;onClose:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),bitmap=useRef<ImageBitmap|null>(null),anchor=useRef<Point|null>(null);
 const [rect,setRect]=useState<{x:number;y:number;w:number;h:number}|null>(null),[saving,setSaving]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let closed=false;void createImageBitmap(file).then(image=>{if(closed){image.close();return;}bitmap.current=image;if(canvas.current){canvas.current.width=image.width;canvas.current.height=image.height;canvas.current.getContext('2d')?.drawImage(image,0,0);}}).catch(e=>setError(String(e)));return()=>{closed=true;bitmap.current?.close();bitmap.current=null;};},[file]);
 useEffect(()=>{const c=canvas.current,image=bitmap.current;if(!c||!image)return;const ctx=c.getContext('2d')!;ctx.drawImage(image,0,0);if(rect){ctx.fillStyle='#0007';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,rect.x,rect.y,rect.w,rect.h,rect.x,rect.y,rect.w,rect.h);ctx.strokeStyle='#67b9ff';ctx.lineWidth=Math.max(2,c.width/500);ctx.strokeRect(rect.x,rect.y,rect.w,rect.h);}},[rect]);
 const point=(e:React.PointerEvent<HTMLCanvasElement>)=>{const c=e.currentTarget,r=c.getBoundingClientRect();return {x:Math.round(Math.max(0,Math.min(c.width,(e.clientX-r.left)*c.width/r.width))),y:Math.round(Math.max(0,Math.min(c.height,(e.clientY-r.top)*c.height/r.height)))};};
 async function insert(){if(!rect||!bitmap.current)return;setSaving(true);try{const c=document.createElement('canvas');c.width=rect.w;c.height=rect.h;c.getContext('2d')!.drawImage(bitmap.current,rect.x,rect.y,rect.w,rect.h,0,0,rect.w,rect.h);const blob=await new Promise<Blob>((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error('No se pudo crear el recorte.')),'image/png'));await onInsert(new File([blob],file.name,{type:'image/png'}));onClose();}catch(e){setError(String(e));}finally{setSaving(false);}}
 return <Dialog modal={false} open onOpenChange={open=>{if(!open&&!saving)onClose();}}><DialogContent ref={restoreWorkspaceWindow} data-window="screen-capture" className="editor-dialog wide-dialog screen-capture-dialog"><DialogTitle>Capturar una zona</DialogTitle><DialogDescription>Arrastra sobre la imagen para marcar el área que quieres añadir al proyecto.</DialogDescription><div className="screen-capture-stage"><canvas ref={canvas} aria-label="Seleccionar región de captura" onPointerDown={e=>{if(saving||!bitmap.current)return;anchor.current=point(e);setRect(null);e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(!anchor.current)return;const p=point(e),a=anchor.current;setRect({x:Math.min(a.x,p.x),y:Math.min(a.y,p.y),w:Math.abs(p.x-a.x),h:Math.abs(p.y-a.y)});}} onPointerUp={()=>anchor.current=null} onPointerCancel={()=>{anchor.current=null;setRect(null);}}/></div>{error&&<p role="alert">{error}</p>}<div className="dialog-actions"><span>{rect?`${rect.w} × ${rect.h} px`:'Selecciona una zona'}</span><button disabled={saving} onClick={onClose}>Cancelar</button><button disabled={saving||!rect||rect.w<4||rect.h<4} onClick={()=>void insert()}>{saving?'Guardando…':'Añadir captura'}</button></div></DialogContent></Dialog>;
}
