 'use client';
import {restoreWorkspaceWindow} from './workspace-windows';
import {useEffect,useState} from 'react';
import {TrackingModal} from './tracking-modal';
import {adjustmentTrackingProject,adjustmentTrackingSeconds,adjustmentInputFraming} from '@/lib/editor/adjustment-tracking';
import {renderProject} from '@/lib/editor/export';
import {ticks,seconds,sourceTime,type Project,type Event,type TrackingData} from '@/lib/editor/project';
import type {MediaLibrary} from '@/lib/editor/media';
type Props={project:Project;event:Event;library:MediaLibrary;time:number;onDone:(data:TrackingData)=>void;onCancel:()=>void};
export function EventTrackingModal({project,event,library,time,onDone,onCancel}:Props){
 const [input,setInput]=useState<{file:File;sourceSeconds:number}|null>(null),[progress,setProgress]=useState(0),[error,setError]=useState('');
 // Freeze the input once per selection. Parameter edits must not restart the render.
 const [snapshot]=useState(()=>({project,event,time}));
 useEffect(()=>{const controller=new AbortController();const {project,event,time}=snapshot;
  const local=Math.max(0,Math.min(event.duration-1,time-event.start));
  void (async()=>{try{
   if(!event.adjustmentLayer){const media=library.items.get(event.mediaId??'');if(!media)throw new Error('Revincula el vídeo antes de hacer seguimiento.');setInput({file:media.file,sourceSeconds:sourceTime(event,local,seconds(project.media.find(m=>m.id===event.mediaId)?.duration??0),project.fps)});return;}
   const source=adjustmentTrackingProject(project,event);
   const result=await renderProject(source,library,{width:project.width,height:project.height,fps:project.fps,format:'mp4',quality:'high',scope:'range',start:event.start,end:event.start+event.duration,includeVideo:true,includeAudio:false,bitrateMbps:null},controller.signal,p=>{if(!controller.signal.aborted)setProgress(p.total?p.done/p.total:0);},undefined,at=>({adjustmentFraming:adjustmentInputFraming(event,at)}));
   if(!controller.signal.aborted&&result.blob)setInput({file:new File([result.blob],'seguimiento-composicion.mp4',{type:'video/mp4'}),sourceSeconds:seconds(local)});
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:String(e));}})();
  return()=>controller.abort();
 },[snapshot,library]);
 if(input)return <TrackingModal {...input} onCancel={onCancel} onDone={data=>onDone(snapshot.event.adjustmentLayer?{...data,fps:data.fps/snapshot.event.speed,points:data.points.map(p=>({...p,time:adjustmentTrackingSeconds(snapshot.event,ticks(p.time))}))}:data)}/>;
 return <div className="tracking-overlay"><section role="dialog" ref={restoreWorkspaceWindow} data-window="tracking" aria-modal="false" aria-label="¿A quién quieres seguir?" className="tracking-dialog"><h2>¿A quién quieres seguir?</h2><p>Preparando las pistas inferiores con sus efectos y transiciones…</p><progress max={1} value={progress}/><p>Después podrás señalar la persona u objeto. El análisis se guardará en la capa de efectos.</p>{error&&<p role="alert">{error}</p>}<footer><button onClick={onCancel}>Cancelar</button></footer></section></div>;
}
