import {trackingNative} from './tracking-native';
export type CaptureMonitor={name:string;x:number;y:number;width:number;height:number};
export function cursorCrop(width:number,height:number,monitor:CaptureMonitor,point:{x:number;y:number},zoom:number){
 const z=Math.max(1,Math.min(4,Number.isFinite(zoom)?zoom:1));
 const w=width/z,h=height/z;
 const x=(point.x-monitor.x)/monitor.width*width,y=(point.y-monitor.y)/monitor.height*height;
 return {x:Math.max(0,Math.min(width-w,x-w/2)),y:Math.max(0,Math.min(height-h,y-h/2)),w,h};
}
/** Stable framing: central dead zone, damped motion, bounded pan speed and gradual zoom. */
export function createCursorFollower(width:number,height:number,monitor:CaptureMonitor,point:{x:number;y:number},zoom:number){
 const initial=cursorCrop(width,height,monitor,point,zoom);
 let cx=initial.x+initial.w/2,cy=initial.y+initial.h/2,z=width/initial.w,vx=0,vy=0;
 return (point:{x:number;y:number},requestedZoom:number,seconds:number)=>{
  // Never jump forward after a delayed frame or a suspended window.
  const dt=Math.min(.05,Math.max(0,seconds));
  const targetZoom=Math.min(4,Math.max(1,Number.isFinite(requestedZoom)?requestedZoom:1));
  z+=(targetZoom-z)*(1-Math.exp(-dt/.45));
  const w=width/z,h=height/z;
  const px=Math.min(width,Math.max(0,(point.x-monitor.x)/monitor.width*width));
  const py=Math.min(height,Math.max(0,(point.y-monitor.y)/monitor.height*height));
  const excess=(d:number,margin:number)=>Math.sign(d)*Math.max(0,Math.abs(d)-margin);
  const tx=Math.max(w/2,Math.min(width-w/2,cx+excess(px-cx,w*.2)));
  const ty=Math.max(h/2,Math.min(height-h/2,cy+excess(py-cy,h*.2)));
  const step=(value:number,target:number,velocity:number)=>{
   const omega=5,decay=Math.exp(-omega*dt),error=value-target,temp=(velocity+omega*error)*dt;
   return [target+(error+temp)*decay,(velocity-omega*temp)*decay];
  };
  let [nx,nvx]=step(cx,tx,vx),[ny,nvy]=step(cy,ty,vy);
  const speed=Math.hypot((nx-cx)/w,(ny-cy)/h),limit=.65*dt;
  if(speed>limit&&speed>0){const scale=limit/speed;nx=cx+(nx-cx)*scale;ny=cy+(ny-cy)*scale;nvx*=scale;nvy*=scale;}
  cx=Math.max(w/2,Math.min(width-w/2,nx));cy=Math.max(h/2,Math.min(height-h/2,ny));
  vx=cx===nx?nvx:0;vy=cy===ny?nvy:0;
  return {x:cx-w/2,y:cy-h/2,w,h};
 };
}
/** Produces the actual cropped video track; audio remains in the recorder's existing mix. */
export async function followCursor(source:MediaStream,monitor:CaptureMonitor,fps:number,getZoom:()=>number,onError:(message:string)=>void,enabled=()=>true){
 const native=trackingNative();if(!native)throw new Error('El seguimiento global requiere Sinaloa Pro de escritorio.');
 let point=enabled()?await native.core.invoke<{x:number;y:number}>('recording_cursor_position'):{x:monitor.x,y:monitor.y};
 const video=document.createElement('video');video.muted=true;video.playsInline=true;video.srcObject=source;
 let worker:Worker|undefined,stream:MediaStream|undefined,stopped=false,busy=false;
 const stop=()=>{if(stopped)return;stopped=true;worker?.terminate();stream?.getTracks().forEach(t=>t.stop());video.pause();video.srcObject=null;};
 try{
  await video.play();
  const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;
  if(!canvas.width||!canvas.height)throw new Error('No se pudo leer el tamaño de la pantalla. Vuelve a compartirla.');
  const ctx=canvas.getContext('2d')!;
  let advance:ReturnType<typeof createCursorFollower>|undefined;
  let lastDraw=performance.now();
  // Keep the same video track for MediaRecorder throughout the take.
  const draw=()=>{
   if(!enabled()){
    advance=undefined;
    ctx.drawImage(video,0,0,canvas.width,canvas.height);
    return;
   }
   advance??=createCursorFollower(canvas.width,canvas.height,monitor,point,getZoom());
   const now=performance.now(),r=advance(point,getZoom(),(now-lastDraw)/1000);
   lastDraw=now;
   ctx.drawImage(video,r.x,r.y,r.w,r.h,0,0,canvas.width,canvas.height);
  };
  draw();stream=canvas.captureStream(fps);
  worker=new Worker('/worklets/cursor-follow.js');
  worker.onmessage=()=>{
   if(stopped)return;
   if(!enabled()){draw();return;}
   if(busy)return;busy=true;
   void native.core.invoke<{x:number;y:number}>('recording_cursor_position').then(value=>{
    if(stopped)return;point=value;draw();
   }).catch(()=>{if(!stopped&&enabled()){stop();onError('Se perdió el seguimiento del cursor. La toma se ha detenido; vuelve a elegir la pantalla.');}}).finally(()=>{busy=false;});
  };
  worker.onerror=()=>{if(!stopped){stop();onError('No se pudo actualizar el seguimiento del cursor.');}};
  worker.postMessage(fps);
  return {stream,stop};
 }catch(error){stop();throw error;}
}
