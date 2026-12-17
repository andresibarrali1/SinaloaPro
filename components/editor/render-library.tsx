'use client';
import {useEffect,useState} from 'react';
import {Film,Monitor,Music,Search,Smartphone,Star,Clapperboard} from 'lucide-react';
import {RENDER_PRESETS} from '@/lib/editor/render-presets';
import {audioBitrate,type ExportSettings} from '@/lib/editor/export';
import type {RenderWorkspaceProps} from './render-workspace';

const key='sinaloa.render.favorites.v1';
const tabs=['Destacadas','Video','4K','Redes','Audio','Favoritas'] as const;
const featured=['project','mp4-1080','mp4-2160','mp4-vertical','mp3-master','wav'];
const clean=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function audioDescription(s:Partial<ExportSettings>){
  const q=s.quality??'high';
  if(s.format==='wav')return 'PCM · 16 bits';
  const rate=audioBitrate({format:s.format??'mp3',quality:q,includeVideo:false})/1000;
  return (s.format==='mp3'?'':s.format==='webm'?'Opus · ':'AAC · ')+rate+' kbps';
}
export function RenderLibrary(p:RenderWorkspaceProps){
  const [tab,setTab]=useState<typeof tabs[number]>('Destacadas');
  const [query,setQuery]=useState('');
  const [favorites,setFavorites]=useState<string[]>([]);
  useEffect(()=>{
    try {
      const saved=JSON.parse(localStorage.getItem(key)??'[]');
      if(Array.isArray(saved))setFavorites(saved.filter(v=>typeof v==='string'));
    }catch{}
  },[]);
  function toggle(id:string){
    const next=favorites.includes(id)?favorites.filter(x=>x!==id):[...favorites,id];
    setFavorites(next);
    try{localStorage.setItem(key,JSON.stringify(next));}catch{}
  }
  const project={id:'project',label:'Igual que el proyecto',category:'Video',settings:{...p.projectSize,fps:p.projectFps,format:p.cap.mp4?'mp4':'webm'} as Partial<ExportSettings>};
  const options=[project,...RENDER_PRESETS].map(item=>{
    const s=item.settings;
    const detail=item.category==='Audio'?audioDescription(s):s.width+'×'+s.height+' · '+Number((s.fps!.num/s.fps!.den).toFixed(3))+' fps';
    return {...item,detail,format:s.format!.toUpperCase()};
  });
  const terms=clean(query.trim()).split(/\s+/);
  const visible=options.filter(item=>query.trim()
    ?terms.every(term=>clean([item.label,item.detail,item.format,item.category].join(' ')).includes(term))
    :tab==='Destacadas'?featured.includes(item.id):tab==='Favoritas'?favorites.includes(item.id):item.category===tab);
  const selected=p.preset==='proyecto'?'project':p.preset;
  return <section className="render-card render-library">
    <header><h3>Plantillas de salida</h3>
      <label><Search size={15}/><input type="search" aria-label="Buscar plantillas" placeholder="Buscar en todas" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    </header>
    <div className="rl-tabs">{tabs.map(t=><button type="button" key={t} aria-pressed={!query.trim()&&tab===t} onClick={()=>{setQuery('');setTab(t);}}>{t}</button>)}</div>
    <div className="rl-options" role="group" aria-label="Plantillas de render">
      {visible.map(({id,label,category,detail,format})=>{
        const Icon=id==='project'?Monitor:category==='Audio'?Music:category==='Redes'?Smartphone:category==='4K'?Clapperboard:Film;
        return <div key={id} data-active={id===selected} data-category={category}>
          <button type="button" aria-pressed={id===selected} onClick={()=>p.onPreset(id==='project'?'proyecto':id)}>
            <Icon size={19}/><span><strong>{label}</strong><small>{format} · {detail}</small></span>
          </button>
          <button type="button" className="rl-star" aria-label={'Favorita '+label} aria-pressed={favorites.includes(id)} onClick={()=>toggle(id)}>
            <Star size={14} fill={favorites.includes(id)?'currentColor':'none'}/>
          </button>
        </div>;
      })}
    </div>
    {!visible.length&&<p role="status">{query.trim()?'Sin resultados. Prueba con 4K, 60 fps o MP3.':'Marca una plantilla con la estrella para verla aquí.'}</p>}
  </section>;
}
