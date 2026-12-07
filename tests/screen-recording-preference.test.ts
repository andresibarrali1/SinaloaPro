import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultScreenSettings, normalizeScreenSettings} from '../lib/editor/screen-recording-preference';

test('sin nada guardado vuelven los ajustes de fábrica', () => {
  assert.deepEqual(normalizeScreenSettings(null), defaultScreenSettings());
  assert.deepEqual(normalizeScreenSettings(undefined), defaultScreenSettings());
  assert.equal(defaultScreenSettings().fps, 60);
  assert.equal(defaultScreenSettings().resolution, 'native');
  assert.equal(defaultScreenSettings().filters.noise, true);
});

test('lo guardado se respeta y los números se acotan', () => {
  const settings = normalizeScreenSettings({
    surface: 'window',
    resolution: '1080p',
    fps: 30,
    device: 'mic-1',
    micVolume: 0.4,
    desktopVolume: 3,
    micMuted: true,
    desktopMuted: false,
    filters: { noise: false, breaths: false, clarity: true, even: false, threshold: -40 },
  });
  assert.equal(settings.surface, 'window');
  assert.equal(settings.resolution, '1080p');
  assert.equal(settings.fps, 30);
  assert.equal(settings.device, 'mic-1');
  assert.equal(settings.micVolume, 0.4);
  assert.equal(settings.desktopVolume, 2, 'el volumen no pasa del 200 %');
  assert.equal(settings.micMuted, true);
  assert.equal(settings.desktopMuted, false);
  assert.deepEqual(settings.filters, { noise: false, breaths: false, clarity: true, even: false, threshold: -40 });
});

test('los valores raros o de una versión vieja caen a algo válido', () => {
  const settings = normalizeScreenSettings({
    surface: 'otra',
    resolution: '4k',
    fps: 120,
    device: 7,
    micVolume: 'mucho',
    filters: { noise: 'sí', threshold: 99 },
  });
  assert.equal(settings.surface, 'any');
  assert.equal(settings.resolution, 'native');
  assert.equal(settings.fps, 60);
  assert.equal(settings.device, '');
  assert.equal(settings.micVolume, 1);
  assert.equal(settings.filters.noise, true);
  assert.equal(settings.filters.threshold, -25, 'el umbral se acota a −25 dB');
});
