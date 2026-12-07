// Mover varios eventos a la vez desde la vista previa: el desplazamiento que se hace sobre el encuadre del evento
// principal se suma a la posición de todos los demás seleccionados, con la misma diferencia. Respeta los fotogramas
// clave (crea o actualiza la clave del cursor) y deja fuera el audio y los eventos bloqueados.
import {type Event, pose} from './project';
import {upsertKey} from './pancrop';

/** Desplaza la posición de un evento `dx`/`dy` (fracciones del fotograma) en el instante `time`. */
export function shiftEventPosition(event: Event, dx: number, dy: number, time: number): boolean {
  if (event.locked || event.kind === 'audio' || (!dx && !dy)) return false;
  if (event.keys.length) {
    const local = Math.max(0, Math.min(event.duration, time - event.start));
    const at = pose(event, time);
    event.keys = upsertKey(event.keys, local, {...at, x: at.x + dx, y: at.y + dy, time: local});
  } else {
    event.transform = {...event.transform, x: event.transform.x + dx, y: event.transform.y + dy};
  }
  return true;
}

/** Aplica el mismo desplazamiento a los eventos indicados. Devuelve cuántos se movieron. */
export function shiftEventsPosition(events: Event[], ids: string[], dx: number, dy: number, time: number): number {
  let moved = 0;
  for (const id of ids) {
    const event = events.find(item => item.id === id);
    if (event && shiftEventPosition(event, dx, dy, time)) moved++;
  }
  return moved;
}
