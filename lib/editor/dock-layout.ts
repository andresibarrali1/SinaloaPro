export const catalogs = [
  ['transitions','Transiciones','Trans.'], ['generators','Generadores de medios','Generar'],
  ['effects','Efectos de video','Efectos'], ['audio-presets','Presets de audio','Audio'],
  ['animations','Animaciones','Animar'], ['explorer','Explorador','Explorar'], ['media','Medios de proyecto','Medios'],
] as const;
export const panels = ['media','preview','meters','timeline', ...catalogs.slice(0,-1).map(c=>c[0])] as const;
export type Panel = typeof panels[number];
export type Box = {left:number;top:number;width:number;height:number};
export type Split = {axis:'x'|'y';ratio:number;a:Tree;b:Tree};
export type Tree = Panel|Split;
export type Layout = {root:Tree|null; floating:Partial<Record<Panel,Box>>};
export type Edge = 'left'|'right'|'top'|'bottom';
export const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
export const storageKey='sinaloa-dock-v1';
export const isCatalog=(id:Panel)=>panels.indexOf(id)>=4;

export function initialLayout(width:number,height:number,upper=45,left=48):Layout {
  const mainWidth=Math.max(1,width-138);
  return {root:{axis:'y',ratio:clamp(upper/100*window.innerHeight/height,.25,.72),
    a:{axis:'x',ratio:clamp(mainWidth/(width-6),.5,.99),b:'meters',
      a:{axis:'x',ratio:clamp(left/100*width/mainWidth,.28,.78),a:'media',b:'preview'}},
    b:'timeline'},floating:{}};
}

export function validLayout(value:Layout):boolean {
  const seen=new Set<string>();
  function visit(t:Tree,depth=0):boolean {
    if(typeof t==='string'){
      if(!panels.includes(t)||seen.has(t))return false;
      seen.add(t);
      return true;
    }
    return !!t && depth<panels.length && (t.axis==='x'||t.axis==='y') && Number.isFinite(t.ratio)
      && t.ratio>0 && t.ratio<1 && visit(t.a,depth+1) && visit(t.b,depth+1);
  }
  if(!value||!value.floating||(value.root!==null&&!visit(value.root)))return false;
  for(const [id,r] of Object.entries(value.floating)){
    if(!visit(id as Panel)||!r||![r.left,r.top,r.width,r.height].every(Number.isFinite)||r.width<=0||r.height<=0)return false;
  }
  return panels.slice(0,4).every(id=>seen.has(id));
}

export function removePanel(t:Tree|null,id:Panel):Tree|null {
  if(!t)return null;
  if(typeof t==='string')return t===id?null:t;
  const a=removePanel(t.a,id),b=removePanel(t.b,id);
  return a&&b?{...t,a,b}:a||b;
}

export function insertPanel(t:Tree,id:Panel,target:Panel,edge:Edge):Tree {
  if(typeof t!=='string')return {...t,a:insertPanel(t.a,id,target,edge),b:insertPanel(t.b,id,target,edge)};
  if(t!==target)return t;
  const first=edge==='left'||edge==='top';
  const share=id==='meters'?.18:target==='meters'?.82:.5;
  return {axis:edge==='left'||edge==='right'?'x':'y',ratio:first?share:1-share,a:first?id:t,b:first?t:id};
}

export function changeRatio(t:Tree,split:Split,ratio:number):Tree {
  if(typeof t==='string')return t;
  if(t===split)return {...t,ratio:clamp(ratio,.02,.98)};
  return {...t,a:changeRatio(t.a,split,ratio),b:changeRatio(t.b,split,ratio)};
}

export function fitBox(r:Box,id:Panel,w:number,h:number):Box {
  const width=clamp(r.width,id==='meters'?95:id==='timeline'?480:300,w),height=clamp(r.height,id==='timeline'?290:215,h);
  return {width,height,left:clamp(r.left,0,w-width),top:clamp(r.top,0,h-height)};
}

const gap=6;
function minimum(t:Tree,axis:Split['axis']):number {
  if(typeof t==='string')return axis==='y'?(t==='timeline'?222:180):t==='meters'?64:t==='timeline'?440:260;
  const a=minimum(t.a,axis),b=minimum(t.b,axis);
  return t.axis===axis?a+b+gap:Math.max(a,b);
}

// Las divisiones cambian de tamaño sin desmontar el lienzo ni las pistas.
export function geometry(root:Tree|null,box:Box,hidden?:ReadonlySet<Panel>){
  const boxes:Partial<Record<Panel,Box>>={};
  const bars:{split:Split;rect:Box;space:number;offset:number}[]=[];
  function visible(t:Tree):boolean{
    return typeof t==='string'?!hidden?.has(t):visible(t.a)||visible(t.b);
  }
  function walk(t:Tree,r:Box){
    if(typeof t==='string'){boxes[t]=r;return;}
    if(!visible(t.a)){walk(t.b,r);return;}
    if(!visible(t.b)){walk(t.a,r);return;}
    const x=t.axis==='x',size=x?'width':'height',pos=x?'left':'top';
    const space=Math.max(1,r[size]-gap);
    const minA=minimum(t.a,t.axis),minB=minimum(t.b,t.axis);
    const offset=Math.round(minA+minB>space?space*minA/(minA+minB):clamp(space*t.ratio,minA,space-minB));
    bars.push({split:t,rect:{...r,[pos]:r[pos]+offset,[size]:gap},space,offset});
    walk(t.a,{...r,[size]:offset});
    walk(t.b,{...r,[pos]:r[pos]+offset+gap,[size]:space-offset});
  }
  if(root&&visible(root))walk(root,box);
  return {boxes,bars};
}
