import { describe, expect, it } from 'vitest';
import {
  ambientPhotoRotationSeed,
  clampAmbientPhotoInterval,
  parseAmbientPhotoList,
  pickAmbientPhoto,
  picsumPhotoUrl,
  unsplashFallbackUrl,
} from './ambient-photos.ts';
import { parseDeviceCameraSettings, deviceCameraStreamPath } from './device-camera.ts';

describe('ambient-photos', () => {
  it('klammert das Intervall auf 5/15/30/60', () => {
    expect(clampAmbientPhotoInterval(15)).toBe(15);
    expect(clampAmbientPhotoInterval(7)).toBe(15);
    expect(clampAmbientPhotoInterval('30')).toBe(30);
  });

  it('rotiert den Seed in Minuten-Eimern', () => {
    expect(ambientPhotoRotationSeed(0, 15)).toBe(0);
    expect(ambientPhotoRotationSeed(15 * 60_000, 15)).toBe(1);
    expect(ambientPhotoRotationSeed(14 * 60_000, 15)).toBe(0);
  });

  it('wählt HA-Fotos und Picsum/Unsplash-Rückfall', () => {
    expect(pickAmbientPhoto(['/a.jpg', '/b.jpg'], 1)).toBe('/b.jpg');
    expect(picsumPhotoUrl(3)).toContain('hauser-wall-3');
    expect(unsplashFallbackUrl(0)).toContain('unsplash.com');
  });

  it('nimmt nur Server-relative Screensaver-Pfade', () => {
    expect(parseAmbientPhotoList({
      photos: ['/api/ambient-photos/file/a.jpg', 'https://evil.example/x.jpg', '/api/ambient-photos/file/../secret.jpg'],
    })).toEqual(['/api/ambient-photos/file/a.jpg']);
  });
});

describe('device-camera settings', () => {
  it('erzeugt eine Identität und lehnt kaputte Werte ab', () => {
    const parsed = parseDeviceCameraSettings({
      enabled: true,
      facing: 'environment',
      deviceId: 'short',
      token: 'nope',
    });
    expect(parsed.enabled).toBe(true);
    expect(parsed.facing).toBe('environment');
    expect(parsed.deviceId.length).toBeGreaterThanOrEqual(8);
    expect(parsed.token.length).toBeGreaterThanOrEqual(16);
    expect(deviceCameraStreamPath(parsed, 'http://panel.local')).toContain('/api/device-camera/');
  });
});
