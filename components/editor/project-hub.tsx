'use client';
// Ventana de proyectos de Sinaloa Pro: aparece al abrir la aplicación (al terminar la bienvenida, o directamente si la
// bienvenida está desactivada) y desde Archivo → Inicio. Muestra el proyecto abierto para continuar, los proyectos
// guardados en este equipo y los accesos para crear uno nuevo o abrir un archivo. Se puede cerrar con Escape, con la X
// o con «Ir al editor».
import {restoreWorkspaceWindow} from './workspace-windows';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, Clock, Film, FolderOpen, Plus, Trash2, X } from 'lucide-react';
import type { Project } from '@/lib/editor/project';
import {
  deleteSavedProject,
  listSavedProjects,
  loadSavedProject,
  projectSummary,
  type SavedProjectMeta,
} from '@/lib/editor/project-library';
import './project-hub.css';

const PROJECT_FILE = /\.(snlpro|sinaloapro|corte15|xml|fcpxml|edl)$/i;

export type ProjectHubProps = {
  current: Project;
  currentId: string;
  onClose: () => void;
  onNew: () => void;
  onOpenProject: (project: Project, id: string) => void | Promise<void>;
  onOpenFile: (file?: File) => void;
};

function durationLabel(totalSeconds: number): string {
  const total = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function updatedLabel(timestamp: number): string {
  const minutes = Math.max(0, Math.round((Date.now() - timestamp) / 60000));
  if (minutes < 1) return 'hace un momento';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'ayer';
  if (days < 30) return `hace ${days} días`;
  return new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(timestamp));
}

function ProjectCard({ meta, current, opening, onOpen, onDelete }: {
  meta: SavedProjectMeta;
  current: boolean;
  opening: boolean;
  onOpen: () => void;
  onDelete?: () => void;
}) {
  return (
    <div className={`hub-card ${current ? 'hub-card-current' : ''}`} data-project-id={meta.id}>
      <button
        type="button"
        className="hub-card-open"
        onClick={onOpen}
        disabled={opening}
        aria-label={current ? `Continuar con ${meta.name}` : `Abrir ${meta.name}`}
        aria-busy={opening}
      >
        <span className="hub-thumb">
          {meta.thumbnail
            ? <img src={meta.thumbnail} alt="" />
            : <span className="hub-thumb-fallback" aria-hidden="true"><Film size={30} /></span>}
          <span className={`hub-thumb-time ${meta.duration <= 0 ? 'is-empty' : ''}`}>{durationLabel(meta.duration)}</span>
        </span>
        <span className="hub-card-text">
          <strong title={meta.name}>{meta.name}</strong>
          <small>
            {meta.eventCount} clip{meta.eventCount === 1 ? '' : 's'} · {meta.mediaCount} medio{meta.mediaCount === 1 ? '' : 's'}
            <span className="hub-dot">·</span>
            <Clock size={11} aria-hidden="true" />
            {current ? ' abierto ahora' : ` ${updatedLabel(meta.updatedAt)}`}
          </small>
        </span>
      </button>
      {current
        ? <span className="hub-badge">Abierto</span>
        : onDelete && (
          <button type="button" className="hub-card-delete" onClick={onDelete} aria-label={`Eliminar ${meta.name}`} title="Eliminar de la biblioteca">
            <Trash2 size={15} />
          </button>
        )}
      {opening && <span className="hub-card-loading" aria-hidden="true" />}
    </div>
  );
}

export function ProjectHub({ current, currentId, onClose, onNew, onOpenProject, onOpenFile }: ProjectHubProps) {
  const [saved, setSaved] = useState<SavedProjectMeta[] | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const [dragging, setDragging] = useState(false);

  const revision = useRef(0);
  const checking = useRef(false);
  const refresh = useCallback(async () => {
    const request = ++revision.current;
    checking.current = true;
    try {
      const rows = await listSavedProjects();
      if (request === revision.current) setSaved(rows);
    } finally {
      if (request === revision.current) checking.current = false;
    }
  }, []);

  useEffect(() => {
    const check = () => {
      if (!document.hidden && !checking.current) void refresh();
    };
    void refresh();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    const timer = window.setInterval(check, 4000);
    return () => {
      revision.current++;
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [refresh]);

  // Escape cierra la ventana. Se escucha en captura para que el editor no se quede con la tecla.
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);

  const currentMeta = useMemo(() => projectSummary(currentId, current), [current, currentId]);
  const currentHasWork = current.events.length > 0 || current.media.length > 0;
  const others = useMemo(() => (saved ?? []).filter(item => item.id !== currentId), [saved, currentId]);

  async function openSaved(id: string) {
    if (id === currentId) { onClose(); return; }
    setProblem('');
    setOpening(id);
    try {
      const project = await loadSavedProject(id);
      await onOpenProject(project, id);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'No se pudo abrir ese proyecto.');
    } finally {
      setOpening(null);
    }
  }

  async function remove(item: SavedProjectMeta) {
    if (item.id === currentId) return;
    const confirmed = window.confirm(
      `¿Eliminar «${item.name}» de la biblioteca de Sinaloa Pro?\n\nSe borra la copia guardada. Los archivos originales de vídeo y audio no se tocan.`,
    );
    if (!confirmed) return;
    await deleteSavedProject(item.id);
    await refresh();
  }

  function drop(event: React.DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    if (!PROJECT_FILE.test(file.name)) {
      setProblem('Para abrir un proyecto suelta un archivo .SNLPRO, .corte15, XML o EDL. Los vídeos y audios se importan ya dentro del editor.');
      return;
    }
    setProblem('');
    onOpenFile(file);
  }

  return (
    <div
      className={`project-hub ${dragging ? 'is-dragging' : ''}`}
      onDragOver={event => { event.preventDefault(); event.stopPropagation(); setDragging(true); }}
      onDragLeave={event => { if (event.currentTarget === event.target) setDragging(false); }}
      onDrop={drop}
      data-testid="project-hub"
    >
      <div className="project-hub-panel" ref={restoreWorkspaceWindow} data-window="project-hub" role="dialog" aria-modal="false" aria-labelledby="hub-title">
        <header className="hub-header">
          <img className="hub-logo" src="/icons/icon-192.png?v=s-pro-3" width="52" height="52" alt="" />
          <div className="hub-heading">
            <p className="hub-eyebrow">Sinaloa Pro</p>
            <h2 id="hub-title">Tus proyectos</h2>
            <p className="hub-sub">Todo se queda en este equipo: elige dónde seguir o empieza algo nuevo.</p>
          </div>
          <button type="button" className="hub-close" onClick={onClose} aria-label="Cerrar la ventana de proyectos" title="Cerrar (Escape)">
            <X size={18} />
          </button>
        </header>

        <div className="hub-scroll">
          <section className="hub-actions" aria-label="Empezar">
            <button type="button" className="hub-action hub-action-primary" onClick={onNew} autoFocus>
              <span className="hub-action-icon" aria-hidden="true"><Plus size={22} /></span>
              <span className="hub-action-text">
                <strong>Nuevo proyecto</strong>
                <small>Empieza en blanco y monta desde cero.</small>
              </span>
            </button>
            <button type="button" className="hub-action" onClick={() => onOpenFile()}>
              <span className="hub-action-icon" aria-hidden="true"><FolderOpen size={21} /></span>
              <span className="hub-action-text">
                <strong>Abrir proyecto</strong>
                <small>.SNLPRO, .corte15, XML o EDL.</small>
              </span>
            </button>
          </section>

          {problem && <p className="hub-problem" role="alert">{problem}</p>}

          {currentHasWork && (
            <section className="hub-section" aria-labelledby="hub-current-title">
              <div className="hub-section-head">
                <h3 id="hub-current-title">Continuar donde estabas</h3>
              </div>
              <ProjectCard meta={currentMeta} current opening={false} onOpen={onClose} />
            </section>
          )}

          <section className="hub-section" aria-labelledby="hub-saved-title">
            <div className="hub-section-head">
              <h3 id="hub-saved-title">Proyectos guardados</h3>
              {others.length > 0 && <span className="hub-count">{others.length}</span>}
            </div>
            {saved === null ? (
              <div className="hub-grid" aria-hidden="true">
                {[0, 1, 2].map(index => <div className="hub-card hub-skeleton" key={index}><span /><span /><span /></div>)}
              </div>
            ) : others.length ? (
              <div className="hub-grid">
                {others.map(item => (
                  <ProjectCard
                    key={item.id}
                    meta={item}
                    current={false}
                    opening={opening === item.id}
                    onOpen={() => void openSaved(item.id)}
                    onDelete={() => void remove(item)}
                  />
                ))}
              </div>
            ) : (
              <div className="hub-empty">
                <span className="hub-empty-icon" aria-hidden="true"><Archive size={26} /></span>
                <div>
                  <strong>Todavía no hay otros proyectos guardados</strong>
                  <p>Crea un proyecto nuevo o abre un archivo; aparecerá aquí para volver cuando quieras.</p>
                </div>
              </div>
            )}
          </section>
        </div>

        <footer className="hub-footer">
          <p><Archive size={14} aria-hidden="true" /> Los proyectos se guardan en este equipo, dentro de Sinaloa Pro.</p>
          <button type="button" className="hub-continue" onClick={onClose}>Ir al editor <span aria-hidden="true">→</span></button>
        </footer>
      </div>
    </div>
  );
}
