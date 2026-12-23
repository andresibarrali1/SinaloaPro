import { useEffect, useState } from 'react';
import { clearProjectCopies, projectCopyCounts } from '@/lib/editor/project-library';

export function ProjectCleanup({onClean, onClose}: {onClean: () => void; onClose: () => void}) {
  const [counts, setCounts] = useState<{saved: number; recovery: number} | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    void projectCopyCounts().then(setCounts).catch(() => setError('No se pudo consultar la biblioteca.'));
  }, []);

  async function clean() {
    if (!window.confirm('¿Borrar todas las copias internas de proyectos y sus recuperaciones? Los proyectos guardados únicamente en la biblioteca se perderán. Esta acción no se puede deshacer.')) return;
    setBusy(true);
    setError('');
    try {
      await clearProjectCopies();
      onClean();
    } catch {
      setError('No se pudo completar la limpieza. Vuelve a abrir este apartado para revisar las copias restantes.');
    } finally {
      setBusy(false);
    }
  }

  return <>
    <section className="settings-section">
      <h3>Copias de proyectos</h3>
      {counts ? <>
        <div>Biblioteca, incluidas las copias ocultas <strong>({counts.saved})</strong></div>
        <div>Recuperaciones de todas las ventanas <strong>({counts.recovery})</strong></div>
      </> : !error && <p>Consultando biblioteca…</p>}
      <p>Se conservan los archivos originales, los medios y los ajustes. Los proyectos abiertos siguen en el editor. La próxima edición o guardado creará una nueva copia.</p>
    </section>
    <p className="export-warning">Si un proyecto solo existe en la biblioteca, perderás esa copia de forma permanente.</p>
    {error && <p role="alert">{error}</p>}
    <div className="dialog-actions">
      <button onClick={onClose} disabled={busy}>Cancelar</button>
      <button className="danger-action" disabled={busy || !counts} onClick={() => void clean()}>
        {busy ? 'Limpiando…' : 'Borrar todas las copias'}
      </button>
    </div>
  </>;
}
