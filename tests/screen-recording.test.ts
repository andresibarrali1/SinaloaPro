import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  clampVolume,
  micGateSettings,
  mixGain,
  pickScreenMime,
  screenCaptureError,
  screenExtension,
  screenFileType,
  screenMimeCandidates,
  screenQualityLabel,
  screenRecordingName,
  screenVideoBitrate,
  screenVideoConstraints,
} from '../lib/editor/screen-recording';

test('el formato prefiere MP4 (con duración) y cae a WebM o a lo que el navegador acepte', () => {
  assert.equal(pickScreenMime(() => true, true), 'video/mp4;codecs=avc1,mp4a.40.2');
  assert.equal(pickScreenMime(type => type === 'video/webm;codecs=vp8,opus', true), 'video/webm;codecs=vp8,opus');
  assert.equal(pickScreenMime(type => type === 'video/webm', true), 'video/webm');
  assert.equal(pickScreenMime(() => false, true), null);
});

test('sin pista de audio no se piden códecs de audio', () => {
  assert.deepEqual(screenMimeCandidates(false).slice(0, 2), ['video/mp4;codecs=avc1', 'video/mp4']);
  assert.equal(screenMimeCandidates(false).some(type => type.includes('mp4a')), false);
  assert.equal(screenMimeCandidates(false).some(type => type.includes('opus')), false);
  assert.equal(screenExtension('video/mp4;codecs=avc1'), 'mp4');
  assert.equal(screenExtension('video/webm;codecs=vp9,opus'), 'webm');
  assert.equal(screenFileType('video/mp4;codecs=avc1,mp4a.40.2'), 'video/mp4');
  assert.equal(screenFileType('video/webm'), 'video/webm');
});

test('el nombre del archivo quita caracteres prohibidos y pone uno por defecto', () => {
  assert.equal(screenRecordingName('  Tutorial / Windows: 1  ', 'webm'), 'Tutorial - Windows- 1.webm');
  assert.equal(screenRecordingName('mi-video.webm', 'mp4'), 'mi-video.mp4');
  assert.equal(screenRecordingName('   ', 'webm'), 'Grabación de pantalla.webm');
  assert.equal(screenRecordingName(undefined as unknown as string, 'webm'), 'Grabación de pantalla.webm');
});

test('el silencio manda sobre el volumen y los controles se acotan a 0–200 %', () => {
  assert.equal(mixGain(1, false), 1);
  assert.equal(mixGain(0.35, false), 0.35);
  assert.equal(mixGain(1.4, true), 0);
  assert.equal(mixGain(9, false), 2);
  assert.equal(mixGain(-1, false), 0);
  assert.equal(clampVolume(Number.NaN), 1);
  assert.equal(clampVolume(2.5), 2);
});

test('la pista de pantalla va a la resolución nativa y a 60 fps por defecto', () => {
  assert.equal('displaySurface' in screenVideoConstraints('any'), false);
  assert.equal(screenVideoConstraints('monitor').displaySurface, 'monitor');
  assert.equal(screenVideoConstraints('window').displaySurface, 'window');
  assert.equal(screenVideoConstraints('window').frameRate.max, 60);
  // Nativa: no se manda ancho ni alto, para no reescalar un monitor 4K a 1080p.
  assert.equal('width' in screenVideoConstraints('any'), false);
  assert.equal('height' in screenVideoConstraints('any'), false);
});

test('la resolución y los frames se pueden limitar, y el bitrate sube con los píxeles', () => {
  const hd = screenVideoConstraints('any', { fps: 30, resolution: '1080p' });
  assert.equal(screenVideoConstraints('any', { fps: 30 }).frameRate.max, 30);
  assert.equal(hd.width?.max, 1920);
  assert.equal(hd.height?.max, 1080);
  assert.equal(screenVideoConstraints('any', { resolution: '720p' }).width?.max, 1280);
  // 12 Mbps como mínimo: antes 1080p30 grababa a 8 Mbps y el texto se veía blando.
  assert.equal(screenVideoBitrate(1920, 1080, 30), 12_000_000);
  assert.ok(screenVideoBitrate(1920, 1080, 60) > 12_000_000);
  assert.ok(screenVideoBitrate(3840, 2160, 30) > screenVideoBitrate(1920, 1080, 30));
  assert.equal(screenVideoBitrate(7680, 4320, 60), 60_000_000, 'el techo son 60 Mbps');
  assert.match(screenQualityLabel(1920, 1080, 60, 14_929_920), /1920×1080 · 60 fps · 15 Mbps/);
});

test('la compuerta fina se ajusta con el umbral y las respiraciones', () => {
  assert.equal(micGateSettings({ noise: false, breaths: false, threshold: -48 }), null);
  assert.deepEqual(micGateSettings({ noise: true, breaths: false, threshold: -48 }), { threshold: -48, release: 0.15 });
  // Con el aislador encendido no se sube el umbral: el aislador ya silencia las pausas y subirlo cortaría la voz suave.
  assert.deepEqual(micGateSettings({ noise: true, breaths: true, threshold: -48 }), { threshold: -48, release: 0.06 });
  assert.deepEqual(micGateSettings({ noise: false, breaths: true, threshold: -48 }), { threshold: -32, release: 0.06 });
});

test('los errores de captura dicen qué hacer', () => {
  assert.match(screenCaptureError(new DOMException('cancel', 'AbortError')), /canceló la selección/);
  assert.match(screenCaptureError(new DOMException('denied', 'NotAllowedError')), /permiso/);
  assert.match(screenCaptureError(new DOMException('no', 'NotSupportedError')), /no permite grabar la pantalla/);
  assert.match(screenCaptureError(new Error('Otra cosa')), /Otra cosa/);
  assert.match(screenCaptureError(new DOMException('x', 'InvalidStateError')), /ya terminó/);
});
