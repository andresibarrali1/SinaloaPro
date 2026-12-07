import {clone,linkedIds,newEvent,newTrack,uid,type Project,type Media} from './project';
export function mergeVideoPlan(project:Project,selected:string[]){
 const ids=new Set(linkedIds(project,selected));
 const events=project.events.filter(e=>ids.has(e.id));
 if(events.length<2||!events.some(e=>e.kind!=='audio'))throw new Error('Selecciona al menos dos recursos, incluyendo uno visual.');
 if(events.some(e=>e.locked))throw new Error('Desbloquea los recursos seleccionados antes de unirlos.');
 const start=Math.min(...events.map(e=>e.start)),end=Math.max(...events.map(e=>e.start+e.duration));
 const snapshot=clone(project);snapshot.events=snapshot.events.filter(e=>ids.has(e.id));snapshot.region={start,end};
 snapshot.media=snapshot.media.filter(m=>snapshot.events.some(e=>e.mediaId===m.id));
 // Bake track/bus processing, but keep the existing master applied once after reinsertion.
 snapshot.master={gain:1,pan:0};
 return {ids:[...ids],start,end,snapshot,hasAudio:events.some(e=>e.kind==='audio')};
}
export function replaceWithMergedVideo(project:Project,plan:ReturnType<typeof mergeVideoPlan>,media:Media){
 const next=clone(project),ids=new Set(plan.ids);
 const index=next.tracks.findIndex(t=>t.kind==='video'&&next.events.some(e=>ids.has(e.id)&&e.trackId===t.id));
 const videoTrack=newTrack('video','Vídeo unido');videoTrack.solo=next.tracks.some(t=>t.kind==='video'&&t.solo);
 next.tracks.splice(Math.max(0,index),0,videoTrack);
 const video={...newEvent(videoTrack.id,'video',plan.start,plan.end-plan.start),mediaId:media.id,name:media.name};
 next.events=next.events.filter(e=>!ids.has(e.id));next.media.push(media);next.events.push(video);
 if(plan.hasAudio){
  const audioTrack=newTrack('audio','Audio del vídeo unido');audioTrack.solo=next.tracks.some(t=>t.kind==='audio'&&t.solo);next.tracks.push(audioTrack);
  video.group=uid();next.events.push({...newEvent(audioTrack.id,'audio',plan.start,plan.end-plan.start),mediaId:media.id,name:media.name,group:video.group});
 }
 return {project:next,videoId:video.id};
}
