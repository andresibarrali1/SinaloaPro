'use client';
import {restoreWorkspaceWindow} from './workspace-windows';
import {type ReactNode} from 'react';
import {GripHorizontal} from 'lucide-react';
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/components/ui/dialog';

export function EffectsPanel({track,children,onClose}:{
  track:boolean;
  children:ReactNode;
  onClose:()=>void;
}){
  return <Dialog open modal={false} onOpenChange={open=>{if(!open)onClose();}}>
    <DialogContent ref={restoreWorkspaceWindow} className="editor-dialog fx-floating" data-window={track?'trackeffects':'effects'}
      onInteractOutside={e=>e.preventDefault()} onOpenAutoFocus={e=>e.preventDefault()}>
      <DialogTitle className="fx-handle" title="Arrastra para mover · Doble clic para volver a la izquierda">
        <GripHorizontal aria-hidden="true" size={20}/>
        {track?'Efectos de pista':'Efectos de vídeo'}
      </DialogTitle>
      <DialogDescription className="sr-only">Puedes mover esta ventana por el título y seguir editando la línea de tiempo.</DialogDescription>
      {children}
    </DialogContent>
  </Dialog>;
}
