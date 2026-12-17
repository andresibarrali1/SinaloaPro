import {frameTicks,linkedIds,lockedIds,quantize,rippleMove,type Project,type Ripple} from './project';
/** Scale a group around its opposite outer edge, preserving source intervals and sync. */
export function stretchEvent(p:Project,id:string,edge:'left'|'right',delta:number,ripple:Ripple='off'){
 const base=p.events.find(e=>e.id===id);
 if(!base||!['video','audio'].includes(base.kind)||base.duration<=0||!Number.isFinite(delta))return;
 const ids=linkedIds(p,[id]),targets=p.events.filter(e=>ids.includes(e.id));
 const locked=lockedIds(p);if(targets.some(e=>locked.has(e.id)))return;
 const groupStart=Math.min(...targets.map(e=>e.start));
 const oldEnd=Math.max(...targets.map(e=>e.start+e.duration));
 const anchor=edge==='right'?groupStart:oldEnd;
 // Using the clicked clip's start as anchor prevented slowing down when an earlier
 // group member began at zero. Measure from the group's opposite edge instead.
 const distance=edge==='right'?base.start+base.duration-anchor:anchor-base.start;
 if(distance<=0)return;
 let low=0,high=Infinity;
 for(const e of targets){
  low=Math.max(low,e.speed/4,frameTicks(p.fps)/e.duration);
  high=Math.min(high,e.speed/.25);
  if(e.start<anchor)high=Math.min(high,anchor/(anchor-e.start));
 }
 if(low>high)return;
 const duration=quantize(distance+(edge==='right'?delta:-delta),p.fps);
 const ratio=Math.max(low,Math.min(high,duration/distance));
 for(const e of targets){
  const oldDuration=e.duration,newDuration=Math.max(1,Math.round(oldDuration*ratio));
  e.start=Math.max(0,Math.round(anchor+(e.start-anchor)*ratio));
  e.duration=newDuration;e.speed=e.speed*oldDuration/newDuration;
  const scale=newDuration/oldDuration;
  e.fadeIn=Math.min(newDuration,Math.round(e.fadeIn*scale));
  e.fadeOut=Math.min(newDuration,Math.round(e.fadeOut*scale));
  e.keys=e.keys.map(key=>({...key,time:Math.round(key.time*scale)}));
  if(e.gainCurve)e.gainCurve=e.gainCurve.map(key=>({...key,time:Math.round(key.time*scale)}));
 }
 if(edge==='right'){
  const newEnd=Math.max(...targets.map(e=>e.start+e.duration));
  rippleMove(p,ids,newEnd-oldEnd,ripple,oldEnd);
 }
}
