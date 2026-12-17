'use client';
// Ventana de bienvenida de Sinaloa Pro: se abre al arrancar el editor y al crear un proyecto nuevo, y se quita sola a
// los 7 segundos o al pulsar la X (también con Escape). Es informativa: el fondo deja pasar los clics, así que no
// bloquea el trabajo si aparece. La casilla «Volver a mostrar» decide si vuelve a salir: al desmarcarla se guarda la
// preferencia y la ventana ya no se abre sola (se recupera desde Ayuda → Ver la bienvenida).
import {restoreWorkspaceWindow} from './workspace-windows';
import { useEffect, useState } from 'react';
import { mostrarBienvenida, recordarBienvenida } from '@/lib/editor/welcome-preference';

/** Cuánto tiempo se queda la bienvenida en pantalla antes de irse sola. */
export const BIENVENIDA_MS = 7000;

export function WelcomeSplash({ onClose }: { onClose: () => void }) {
  // La casilla refleja lo guardado (marcada por defecto) y se guarda en cuanto se toca, así la preferencia vale
  // también si la ventana se cierra sin pasar por la X: sola, con Escape o al cerrar la aplicación.
  const [volverAMostrar, setVolverAMostrar] = useState(mostrarBienvenida);
  const cambiar = (mostrar: boolean) => {
    setVolverAMostrar(mostrar);
    recordarBienvenida(mostrar);
  };

  useEffect(() => {
    const temporizador = window.setTimeout(onClose, BIENVENIDA_MS);
    // Escape la cierra igual que la X. Se escucha en captura para que no lo consuma otro atajo del editor.
    const escape = (evento: KeyboardEvent) => {
      if (evento.key !== 'Escape') return;
      evento.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', escape, true);
    return () => {
      window.clearTimeout(temporizador);
      window.removeEventListener('keydown', escape, true);
    };
  }, [onClose]);

  return (
    <div className="welcome-splash" role="dialog" aria-modal="false" aria-label="Bienvenida a Sinaloa Pro" data-testid="bienvenida">
      <div className="welcome-card" ref={restoreWorkspaceWindow} data-window="welcome" >
        <button type="button" className="welcome-close" aria-label="Cerrar la bienvenida" title="Cerrar la bienvenida (se cierra sola en 7 s)" onClick={onClose}>
          ✕
        </button>
        <img className="welcome-brand" src="/icons/icon-192.png?v=s-pro-3" width="72" height="72" alt="Sinaloa Pro" />
        <h2 className="welcome-title">Sinaloa Pro</h2>
        <p className="welcome-sub">
          Editor de vídeo <strong>gratuito</strong> y de <strong>código abierto</strong> · licencia <strong>GPL-3.0</strong>.
        </p>
        <p className="welcome-credit">
          Hecho con cariño de parte de <span className="welcome-handle">@andresibarrali</span>
        </p>
        <ul className="welcome-tips">
          <li>Arrastra tus vídeos y audios a la línea de tiempo, o suéltalos directamente desde el explorador.</li>
          <li><kbd>Espacio</kbd> reproduce · <kbd>S</kbd> divide · <kbd>Ctrl</kbd>+<kbd>S</kbd> guarda · <kbd>F8</kbd> ajuste.</li>
          <li>La ventana de bienvenida se cierra sola en 7 segundos; puedes seguir trabajando mientras tanto.</li>
        </ul>
        <label className="welcome-show" title="Si lo desactivas, la bienvenida no volverá a salir al abrir Sinaloa Pro. Puedes recuperarla desde Ayuda → Ver la bienvenida.">
          <input type="checkbox" data-testid="bienvenida-volver-a-mostrar" checked={volverAMostrar} onChange={evento=>cambiar(evento.target.checked)} />
          Volver a mostrar
        </label>
        <p className="welcome-show-note" aria-live="polite">
          {volverAMostrar?'La bienvenida volverá a salir la próxima vez que abras Sinaloa Pro.':'No volverá a salir; puedes recuperarla en Ayuda → Ver la bienvenida.'}
        </p>
        <button type="button" className="welcome-projects" onClick={onClose}>Ver mis proyectos <span aria-hidden="true">→</span></button>
        <div className="welcome-timer" aria-hidden="true">
          <span />
        </div>
      </div>
    </div>
  );
}
