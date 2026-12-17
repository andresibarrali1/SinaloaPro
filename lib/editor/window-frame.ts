export type WindowFrame={x:number;y:number;width:number;height:number};
const key=(name:string)=>'sinaloa-window-v1:'+name;

// Las preferencias pertenecen al equipo, no a un proyecto ni a una sesión del editor.
export function readFrame(name:string):WindowFrame|null {
  try {
    const frame=JSON.parse(localStorage.getItem(key(name))??'null');
    if(frame && [frame.x,frame.y,frame.width,frame.height].every(Number.isFinite)
      && frame.width>0 && frame.height>0)return frame;
  }catch{/* Almacenamiento bloqueado o preferencias dañadas. */}
  return null;
}

export function writeFrame(name:string,frame:WindowFrame|null){
  try{
    if(frame)localStorage.setItem(key(name),JSON.stringify({
      x:frame.x,y:frame.y,width:frame.width,height:frame.height,
    }));
    else localStorage.removeItem(key(name));
  }catch{/* El editor puede funcionar sin almacenamiento persistente. */}
}

export function fitFrame(frame:WindowFrame,minWidth=340,minHeight=170):WindowFrame{
  const width=Math.min(window.innerWidth,Math.max(minWidth,frame.width));
  const height=Math.min(window.innerHeight,Math.max(minHeight,frame.height));
  return {width,height,
    x:Math.max(0,Math.min(frame.x,window.innerWidth-width)),
    y:Math.max(0,Math.min(frame.y,window.innerHeight-height)),
  };
}
