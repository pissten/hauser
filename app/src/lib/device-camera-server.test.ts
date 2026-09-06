import { describe, expect, it } from 'vitest';
import {
  createDeviceCameraHub,
  parseDeviceCameraRequest,
  deviceCameraRoute,
} from '../../server/device-camera.mjs';
import { parseScreensaverIndex, isSafePhotoName } from '../../server/ambient-photos.mjs';

describe('screensaver index', () => {
  it('filtert unsichere Namen', () => {
    expect(isSafePhotoName('family.jpg')).toBe(true);
    expect(isSafePhotoName('../etc/passwd')).toBe(false);
    expect(parseScreensaverIndex({ photos: ['a.jpg', '../x.jpg', 'b.PNG'] })).toEqual(['a.jpg', 'b.PNG']);
  });
});

describe('device-camera routes', () => {
  it('erkennt Stream, Standbild und Frame', () => {
    expect(deviceCameraRoute('/api/device-camera/abc12345?token=x')).toBe(true);
    expect(deviceCameraRoute('/api/device-camera/abc12345/still?token=x')).toBe(true);
    expect(deviceCameraRoute('/api/device-camera/abc12345/frame?token=x')).toBe(true);
    expect(deviceCameraRoute('/api/camera_proxy/camera.x')).toBe(false);
  });

  it('liest Gerät, Art und Token', () => {
    expect(parseDeviceCameraRequest('/api/device-camera/panel-01/still?token=tokentokentoken1')).toEqual({
      deviceId: 'panel-01',
      kind: 'still',
      token: 'tokentokentoken1',
    });
  });
});

describe('device-camera hub', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

  it('liefert Frames nur mit passendem Token', () => {
    const hub = createDeviceCameraHub();
    expect(hub.putFrame('panel-01', 'tokentokentoken1', jpeg)).toEqual({ ok: true });
    expect(hub.getFrame('panel-01', 'tokentokentoken1').ok).toBe(true);
    expect(hub.getFrame('panel-01', 'tokentokentoken2').code).toBe('DEVICE_CAMERA_UNAUTHORIZED');
    expect(hub.putFrame('panel-01', 'tokentokentoken2', jpeg).code).toBe('DEVICE_CAMERA_FORBIDDEN');
  });

  it('lehnt fehlende Frames und ungültige JPEGs ab', () => {
    const hub = createDeviceCameraHub();
    expect(hub.getFrame('panel-01', 'tokentokentoken1').code).toBe('DEVICE_CAMERA_NO_FRAME');
    expect(hub.putFrame('panel-01', 'tokentokentoken1', Buffer.from('not-jpeg')).code).toBe('DEVICE_CAMERA_BAD_FRAME');
  });
});
