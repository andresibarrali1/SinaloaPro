import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newEvent, newProject, newTrack } from '../lib/editor/project';
import { resolveEventColor, resolveTrackColor } from '../lib/editor/track-colors';
import { validateProject } from '../lib/editor/validation';

test('default project tracks resolve distinct palettes by role', () => {
  const project = newProject();
  const [titles, video, audio] = project.tracks;

  assert.equal(resolveTrackColor(titles, project.tracks, project.events), 'purple');
  assert.equal(resolveTrackColor(video, project.tracks, project.events), 'blue');
  assert.equal(resolveTrackColor(audio, project.tracks, project.events), 'green');
});

test('audio tracks cycle through all four timeline palettes', () => {
  const project = newProject();
  const extra1 = newTrack('audio', 'Voz');
  const extra2 = newTrack('audio', 'Música');
  const extra3 = newTrack('audio', 'Ambiente');
  project.tracks.push(extra1, extra2, extra3);

  const audioTracks = project.tracks.filter((t) => t.kind === 'audio');
  assert.deepEqual(
    audioTracks.map((t) => resolveTrackColor(t, project.tracks, project.events)),
    ['green', 'purple', 'emerald', 'blue'],
  );
});

test('video lane events resolve colors by media kind unless track color is set', () => {
  const project = newProject();
  const videoTrack = project.tracks[1];
  const audioTrack = project.tracks[2];

  const videoEv = { ...newEvent(videoTrack.id, 'video'), mediaId: 'm1' };
  const imageEv = { ...newEvent(videoTrack.id, 'image'), mediaId: 'm2' };
  const textEv = newEvent(videoTrack.id, 'text');
  const colorEv = newEvent(videoTrack.id, 'color');
  const adjEv = { ...newEvent(videoTrack.id, 'color'), adjustmentLayer: true };
  const audioEv = { ...newEvent(audioTrack.id, 'audio'), mediaId: 'm3' };

  assert.equal(resolveEventColor(videoEv, videoTrack, project.tracks), 'blue');
  assert.equal(resolveEventColor(imageEv, videoTrack, project.tracks), 'emerald');
  assert.equal(resolveEventColor(textEv, videoTrack, project.tracks), 'purple');
  assert.equal(resolveEventColor(colorEv, videoTrack, project.tracks), 'emerald');
  assert.equal(resolveEventColor(adjEv, videoTrack, project.tracks), 'purple');
  assert.equal(resolveEventColor(audioEv, audioTrack, project.tracks), 'green');

  // Empty video track inherits image/text color when holding only those events.
  assert.equal(resolveTrackColor(videoTrack, project.tracks, [imageEv]), 'emerald');
  assert.equal(resolveTrackColor(videoTrack, project.tracks, [textEv]), 'purple');

  // Explicit track color overrides both track header and events on that track.
  videoTrack.color = 'purple';
  assert.equal(resolveTrackColor(videoTrack, project.tracks, [videoEv]), 'purple');
  assert.equal(resolveEventColor(videoEv, videoTrack, project.tracks), 'purple');
});

test('explicit track color survives project validation roundtrip', () => {
  const project = newProject();
  project.tracks[0].color = 'emerald';
  project.tracks[2].color = 'purple';

  const validated = validateProject(JSON.parse(JSON.stringify(project)));
  assert.equal(validated.tracks[0].color, 'emerald');
  assert.equal(validated.tracks[2].color, 'purple');
});
