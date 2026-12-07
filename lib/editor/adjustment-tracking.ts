import {clone,seconds,pose,type Project,type Event} from './project';
import {videoTracks} from './track-controls';
/** The same lower-track input used by adjustment composition; never track our own output. */
export function adjustmentTrackingProject(project:Project,event:Event):Project{
 const snapshot=clone(project),visible=videoTracks(snapshot);
 const index=visible.findIndex(t=>t.id===event.trackId);
 if(index<0)throw new Error('Activa la pista de la capa de efectos para seleccionar su contenido.');
 snapshot.tracks=visible.slice(index+1).map(t=>({...t,solo:false}));
 const ids=new Set(snapshot.tracks.map(t=>t.id));
 snapshot.events=snapshot.events.filter(e=>ids.has(e.trackId));
 if(!snapshot.events.some(e=>!e.muted&&e.start<event.start+event.duration&&e.start+e.duration>event.start))throw new Error('No hay contenido visible debajo de esta capa durante su duración.');
 snapshot.region={start:event.start,end:event.start+event.duration};
 return snapshot;
}
export function adjustmentTrackingSeconds(event:Event,local:number){return seconds(event.offset+local*event.speed);}

export function adjustmentInputFraming(event:Event,time:number){
 const camera=pose(event,time).cropFrame;
 return event.maintainAspect!==undefined||event.stretchFill!==undefined||camera
  ? {maintainAspect:event.maintainAspect??camera?.aspect??true,stretchFill:event.stretchFill??false}:undefined;
}
