import type { Event, Track, TrackColor } from './project';

export const TRACK_COLORS: readonly { id: TrackColor; label: string }[] = [
  { id: 'green', label: 'Verde' },
  { id: 'blue', label: 'Azul / Cian' },
  { id: 'emerald', label: 'Esmeralda' },
  { id: 'purple', label: 'Morado' },
];

const AUDIO_COLOR_CYCLE: readonly TrackColor[] = ['green', 'purple', 'emerald', 'blue'];

function audioTrackColor(trackId: string, tracks: readonly Track[]): TrackColor {
  const audioTracks = tracks.filter((t) => t.kind === 'audio');
  const index = audioTracks.findIndex((t) => t.id === trackId);
  return AUDIO_COLOR_CYCLE[(index >= 0 ? index : 0) % AUDIO_COLOR_CYCLE.length];
}

function colorForVideoEventKind(event: Pick<Event, 'kind' | 'adjustmentLayer'>): TrackColor {
  if (event.kind === 'image') return 'emerald';
  if (event.kind === 'text') return 'purple';
  if (event.kind === 'color') return event.adjustmentLayer ? 'purple' : 'emerald';
  return 'blue';
}

function inferVideoTrackColorByName(name: string): TrackColor {
  if (/t[ií]tulo|texto|subt[ií]tulo|title|text/i.test(name)) return 'purple';
  if (/imagen|im[aá]genes|foto|image|photo/i.test(name)) return 'emerald';
  if (/efecto|ajuste|generador|color|adjustment/i.test(name)) return 'purple';
  return 'blue';
}

/** Resolves the timeline palette for a track from its explicit color, contents, name, or audio index. */
export function resolveTrackColor(
  track: Pick<Track, 'id' | 'kind' | 'name' | 'color'>,
  tracks: readonly Track[],
  events: readonly Pick<Event, 'trackId' | 'kind' | 'adjustmentLayer'>[],
): TrackColor {
  if (track.color) return track.color;
  if (track.kind === 'audio') return audioTrackColor(track.id, tracks);

  const laneEvents = events.filter((e) => e.trackId === track.id);
  if (laneEvents.length > 0 && !laneEvents.some((e) => e.kind === 'video')) {
    return colorForVideoEventKind(laneEvents[0]);
  }
  if (laneEvents.length > 0) return 'blue';
  return inferVideoTrackColorByName(track.name);
}

/** Resolves the timeline palette for an event, respecting any explicit track color override. */
export function resolveEventColor(
  event: Pick<Event, 'trackId' | 'kind' | 'adjustmentLayer'>,
  track: Pick<Track, 'id' | 'kind' | 'color'> | undefined,
  tracks: readonly Track[],
): TrackColor {
  if (track?.color) return track.color;
  if (event.kind === 'audio') return audioTrackColor(event.trackId, tracks);
  return colorForVideoEventKind(event);
}
