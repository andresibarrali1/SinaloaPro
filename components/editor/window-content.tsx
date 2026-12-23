import { useState } from 'react';
import {
  AudioLines, Captions, Clipboard, Crop, FilePlus, FileSearch, Film, Flag,
  Image, Keyboard, KeyRound, Layers, ListChecks, Palette, Search, Settings,
  SlidersHorizontal, Scissors, Trash2, Type, WandSparkles, type LucideIcon,
} from 'lucide-react';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { SHORTCUTS, shortcutLabel, isMacPlatform } from '../../lib/editor/shortcuts';

const windows: Record<string, [LucideIcon, string, string]> = {
  workspaces: [Layers, 'Espacios de trabajo', 'Guarda la distribución de tus paneles y la posición de las ventanas externas en cada monitor.'],
  clean: [Trash2, 'Limpiar', 'Elimina las copias internas de proyectos de esta instalación.'],
  project: [Settings, 'Propiedades del proyecto', 'Elige una plantilla o ajusta las medidas en píxeles. Los cambios se aplican al instante.'],
  new: [FilePlus, 'Nuevo proyecto', 'Crear un proyecto vacío sustituye la copia automática del proyecto abierto.'],
  markerName: [Flag, 'Cambiar nombre del marcador', 'Escribe un nombre para reconocer este punto en la línea de tiempo.'],
  markers: [Flag, 'Exportar los marcadores · capítulos y subtítulos', 'Elige el formato y revisa la muestra antes de descargar.'],
  track: [Layers, 'Propiedades de pista', 'Los ajustes se aplican de inmediato a toda la pista.'],
  trackbuttons: [ListChecks, 'Botones visibles de la pista', 'Marca los controles que quieres ver en la cabecera de esta pista.'],
  trackmotion: [Crop, 'Movimiento de pista', 'Ajusta el encuadre de la pista.'],
  pancrop: [Crop, 'Panoramización y recorte · Pan/Crop', 'Ajusta el encuadre del recurso.'],
  generator: [Palette, 'Generador de medios', 'Personaliza el fondo y comprueba el resultado en la vista previa.'],
  event: [SlidersHorizontal, 'Propiedades del recurso', 'Los cambios se aplican a la vista previa y a la exportación.'],
  effects: [WandSparkles, 'Efectos de vídeo', 'Configura los efectos del recurso.'],
  trackeffects: [WandSparkles, 'Efectos de pista', 'Configura los efectos de toda la pista.'],
  titles: [Type, 'Títulos y texto', 'Edita el texto y su apariencia.'],
  attributes: [Clipboard, 'Pegar atributos de evento', 'Elige qué ajustes copiar al destino.'],
  export: [Film, 'Renderizar como', 'El vídeo y el audio se procesan en este equipo.'],
  mixer: [AudioLines, 'Mezclador', 'Ajusta el volumen de cada pista y comprueba la mezcla en la salida principal.'],
  trimmer: [Scissors, 'Trimmer · edición de tres puntos', 'Marca la entrada y la salida del fragmento que quieres colocar en la línea de tiempo.'],
  import: [FileSearch, 'Informe de importación', 'Revisa qué se pudo importar y qué elementos necesitan atención.'],
  subtitles: [Captions, 'Generar subtítulos', 'Selecciona el audio y ajusta la longitud de los subtítulos. Groq recibirá el audio para transcribirlo.'],
  pexels: [Image, 'Recursos de Pexels', 'Busca vídeos por texto o usa la transcripción para encontrar escenas relacionadas.'],
  keys: [KeyRound, 'Claves de API (Groq y Pexels)', 'Introduce solo la clave del servicio que quieras usar.'],
  help: [Keyboard, 'Sinaloa Pro · Funciones y atajos', 'Haz doble clic en un clip para editarlo. Arrastra los bordes para recortar y las esquinas superiores para crear fundidos.'],
};

export function WindowHeading({name, floating}: {name: string; floating: boolean}) {
  const [Icon, title, hint] = windows[name] ?? [Settings, 'Sinaloa Pro', ''];
  return <>
    <DialogTitle className={floating ? 'sr-only' : undefined}>
      {!floating && name !== 'export' && <Icon size={19} aria-hidden="true" />}
      {title}
    </DialogTitle>
    <DialogDescription id="dialog-description" className={floating ? 'sr-only' : undefined}>{hint}</DialogDescription>
  </>;
}

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s/g, '');

export function ShortcutGuide() {
  const [query, setQuery] = useState('');
  const bindings = [
    ...SHORTCUTS.map(s => ({key: shortcutLabel(s.id), label: s.label})),
    {key: (isMacPlatform() ? 'Comando' : 'Ctrl') + ' + clic', label: 'Selección múltiple'},
    {key: 'Arrastrar en la regla', label: 'Definir bucle'},
    {key: 'Rueda', label: 'Zoom en la aguja'},
    {key: 'Mayús + rueda', label: 'Desplazamiento horizontal'},
    {key: 'Alt u Opción + rueda', label: 'Desplazamiento vertical'},
  ].filter(({key, label}) => normalize(key + ' ' + label).includes(normalize(query)));
  return <div className="shortcut-guide">
    <label><Search size={17} aria-hidden="true" />
      <input type="search" aria-label="Buscar atajos" placeholder="Buscar acción o tecla…" value={query} onChange={e => setQuery(e.target.value)} />
      <span role="status">{bindings.length} {bindings.length === 1 ? 'resultado' : 'resultados'}</span>
    </label>
    <div className="help-content" key={query} tabIndex={0}>
      {!bindings.length && <p>No hay coincidencias. Prueba con «guardar» o «zoom».</p>}
      <dl>{bindings.map(({key, label}) => <div key={label + key}><dt>{label}</dt><dd><kbd>{key}</kbd></dd></div>)}</dl>
      {!query && <>
        <p>Al escribir se desactivan los atajos de edición. Guardar sigue disponible. En Mac, usa Comando en lugar de Ctrl.</p>
        <details><summary>Exportar un vídeo</summary><p>Abre Renderizar como, elige el proyecto completo o un tramo y ajusta el formato y la calidad. Los formatos disponibles dependen de tu equipo.</p></details>
        <details><summary>Traer un proyecto de VEGAS</summary><p>En VEGAS, abre Archivo → Exportar y elige Final Cut Pro 7/DaVinci Resolve (*.xml) o Archivo de texto EDL (*.txt). Aquí usa Abrir o importar proyecto. Conserva los archivos multimedia originales para volver a vincularlos.</p></details>
      </>}
    </div>
  </div>;
}
