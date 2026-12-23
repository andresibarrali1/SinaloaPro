// Biblioteca local de proyectos: solo los guardados explícitamente entran en IndexedDB.
// desde la ventana de proyectos. La copia automática de siempre (`corte15-autosave-v1`, localStorage) sigue siendo la
// que restaura la sesión al recargar; esta biblioteca es la lista de proyectos y conserva el JSON completo de cada uno.
//
// Se guardan dos almacenes: `meta` (nombre, fecha, duración, miniatura…, lo que pinta la lista) y `data` (el proyecto
// entero). Separarlos permite listar la biblioteca sin cargar todos los proyectos en memoria.
import { Project, endTime, parseProject, seconds } from './project';
import type {ProjectFileHandle, ProjectPickerWindow} from './project-file';

const DB_NAME = 'corte15-projects';
const DB_VERSION = 1;
const META_STORE = 'meta';
const DATA_STORE = 'data';

export type SavedProjectMeta = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  width: number;
  height: number;
  /** Duración del proyecto en segundos. */
  duration: number;
  mediaCount: number;
  eventCount: number;
  /** Miniatura del primer medio con imagen, para la tarjeta de la lista. */
  thumbnail?: string;
  fileHandle?: FileSystemFileHandle;
};

let database: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (database) return database;
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Este navegador no tiene IndexedDB.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(META_STORE)) db.createObjectStore(META_STORE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(DATA_STORE)) db.createObjectStore(DATA_STORE);
    };
    request.onsuccess = () => {
      const db = request.result;
      // Otra pestaña con una versión nueva pide cerrar: se deja de usar esta conexión y se reabrirá al pedirla.
      db.onversionchange = () => { db.close(); database = null; };
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error('No se pudo abrir la biblioteca de proyectos.'));
  });
  database = opening;
  opening.catch(() => { if (database === opening) database = null; });
  return opening;
}

function request<T>(value: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    value.onsuccess = () => resolve(value.result);
    value.onerror = () => reject(value.error ?? new Error('No se pudo leer la biblioteca de proyectos.'));
  });
}

function finished(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('No se pudo guardar el proyecto.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Se canceló el guardado del proyecto.'));
  });
}

/** Resumen que pinta la lista. `previous` conserva la fecha de creación al volver a guardar el mismo proyecto. */
export function projectSummary(id: string, project: Project, previous?: SavedProjectMeta): SavedProjectMeta {
  const now = Date.now();
  const thumbnail = project.media.find(media => media.thumbnail)?.thumbnail;
  return {
    id,
    name: project.name.trim() || 'Sin título',
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    width: project.width,
    height: project.height,
    duration: seconds(endTime(project)),
    mediaCount: project.media.length,
    eventCount: project.events.length,
    ...(thumbnail ? { thumbnail } : {}),
  };
}

/** Guarda (o actualiza) un proyecto. No lanza: si el almacenamiento está lleno o bloqueado devuelve `null`. */
export async function saveProject(id: string, project: Project, handle?: ProjectFileHandle): Promise<SavedProjectMeta | null> {
  try {
    const db = await openDatabase();
    const previous = await request(db.transaction(META_STORE, 'readonly').objectStore(META_STORE).get(id)) as SavedProjectMeta | undefined;
    const meta = projectSummary(id, project, previous);
    if (typeof FileSystemFileHandle !== 'undefined' && handle instanceof FileSystemFileHandle) {
      meta.fileHandle = handle;
    } else if (!handle && previous?.fileHandle) meta.fileHandle = previous.fileHandle;
    const transaction = db.transaction([META_STORE, DATA_STORE], 'readwrite');
    transaction.objectStore(META_STORE).put(meta);
    transaction.objectStore(DATA_STORE).put(JSON.stringify(project), id);
    await finished(transaction);
    return meta;
  } catch {
    return null;
  }
}

// Filtrar sin destruir la copia local permite recuperar la tarjeta si vuelve el archivo.
export async function availableProjects(rows: SavedProjectMeta[], check?: ProjectPickerWindow['missingProjectIds']) {
  const missing = new Set(check ? await check(rows.map(row => row.id)).catch(() => []) : []);
  await Promise.all(rows.map(async ({id, fileHandle}) => {
    if (!fileHandle) return;
    try {
      await fileHandle.getFile();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotFoundError') missing.add(id);
    }
  }));
  return rows.filter(row => !missing.has(row.id));
}

/** Proyectos guardados, del más reciente al más antiguo. */
export async function listSavedProjects(): Promise<SavedProjectMeta[]> {
  try {
    const db = await openDatabase();
    const rows = await request(db.transaction(META_STORE, 'readonly').objectStore(META_STORE).getAll()) as SavedProjectMeta[];
    const check = typeof window === 'undefined' ? undefined : (window as ProjectPickerWindow).missingProjectIds;
    return availableProjects(rows.sort((a, b) => b.updatedAt - a.updatedAt), check);
  } catch {
    return [];
  }
}

/** Proyecto completo por su identificador. Lanza si la copia no se puede leer o el proyecto no es válido. */
export async function loadSavedProject(id: string): Promise<Project> {
  const db = await openDatabase();
  const contents = await request(db.transaction(DATA_STORE, 'readonly').objectStore(DATA_STORE).get(id)) as string | undefined;
  if (!contents) throw new Error('Ese proyecto ya no está en la biblioteca local.');
  return parseProject(contents);
}

/** Borra la copia guardada de un proyecto. No toca los archivos originales de vídeo ni de audio. */
export async function deleteSavedProject(id: string): Promise<void> {
  try {
    const db = await openDatabase();
    const transaction = db.transaction([META_STORE, DATA_STORE], 'readwrite');
    transaction.objectStore(META_STORE).delete(id);
    transaction.objectStore(DATA_STORE).delete(id);
    await finished(transaction);
  } catch {
    /* si no se puede abrir la biblioteca no hay nada que borrar */
  }
}

export const PROJECT_CLEANUP_KEY = 'sinaloa-project-cleanup-v1';

function recoveryKeys() {
  return Object.keys(localStorage).filter(key =>
    key === 'corte15-autosave-v1' || key.startsWith('corte15-autosave-v1:window:'));
}

export async function projectCopyCounts() {
  const db = await openDatabase();
  const saved = await request(db.transaction(DATA_STORE).objectStore(DATA_STORE).count());
  return {saved, recovery: recoveryKeys().length};
}

export async function clearProjectCopies() {
  const db = await openDatabase();
  const transaction = db.transaction([META_STORE, DATA_STORE], 'readwrite');
  transaction.objectStore(META_STORE).clear();
  transaction.objectStore(DATA_STORE).clear();
  await finished(transaction);
  // Keep pending-edit flags and file associations for projects still open in memory.
  for (const key of recoveryKeys()) localStorage.removeItem(key);
  localStorage.removeItem('sinaloa-project-file-links');
  localStorage.setItem(PROJECT_CLEANUP_KEY, crypto.randomUUID());
}

/** Strict read for cleanup: a failed database read must NEVER authorize deleting media. */
export async function savedProjectMediaIds():Promise<Set<string>> {
 const db=await openDatabase();
 const rows=await request(db.transaction(DATA_STORE,'readonly').objectStore(DATA_STORE).getAll()) as string[];
 const ids=new Set<string>();
 for(const raw of rows){const p=parseProject(raw);for(const m of p.media)ids.add(m.id);for(const e of p.events)if(e.audioPreset)ids.add(e.audioPreset.sourceMediaId);}
 return ids;
}
