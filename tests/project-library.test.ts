// Biblioteca local de proyectos: el resumen que pinta la lista (nombre, duración, miniatura y conteos) y el
// comportamiento sin IndexedDB, que en Node no existe y no debe romper la aplicación.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProject, newEvent, ticks } from '../lib/editor/project';
import { deleteSavedProject, listSavedProjects, loadSavedProject, projectSummary, saveProject } from '../lib/editor/project-library';

test('el resumen toma el nombre, la duración, la miniatura y los conteos del proyecto', () => {
  const project = newProject();
  project.name = '  Mi proyecto  ';
  project.media.push({
    id: 'foto', name: 'foto.png', size: 1, modified: 0, kind: 'image', duration: ticks(5),
    width: 100, height: 100, hasAudio: false, mime: 'image/png', thumbnail: 'data:image/jpeg;base64,AAAA',
  });
  const event = newEvent(project.tracks.find(track => track.kind === 'video')!.id, 'image', ticks(1), ticks(2));
  event.mediaId = 'foto';
  project.events.push(event);
  const meta = projectSummary('proyecto-1', project);
  assert.equal(meta.id, 'proyecto-1');
  assert.equal(meta.name, 'Mi proyecto');
  assert.ok(Math.abs(meta.duration - 3) < 1e-9, `duración: ${meta.duration}`);
  assert.equal(meta.mediaCount, 1);
  assert.equal(meta.eventCount, 1);
  assert.equal(meta.thumbnail, 'data:image/jpeg;base64,AAAA');
  assert.ok(meta.updatedAt >= meta.createdAt);
});

test('sin nombre usa «Sin título» y sin IndexedDB la biblioteca queda vacía sin lanzar', async () => {
  const project = newProject();
  project.name = '   ';
  assert.equal(projectSummary('otro', project).name, 'Sin título');
  assert.equal(projectSummary('otro', project).thumbnail, undefined);
  assert.deepEqual(await listSavedProjects(), []);
  assert.equal(await saveProject('otro', project), null);
  await assert.rejects(loadSavedProject('otro'));
  await deleteSavedProject('otro');
});
