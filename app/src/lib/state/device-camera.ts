export const DEVICE_CAMERA_STORAGE_KEY = 'hmi:device-camera';
export const DEVICE_CAMERA_FACINGS = ['user', 'environment'] as const;

export type DeviceCameraFacing = (typeof DEVICE_CAMERA_FACINGS)[number];

export interface DeviceCameraSettings {
  enabled: boolean;
  facing: DeviceCameraFacing;
  deviceId: string;
  token: string;
}

const DEVICE_ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;
const TOKEN_PATTERN = /^[a-zA-Z0-9_-]{16,128}$/;

function randomHex(bytes: number): string {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return [...buffer].map((value) => value.toString(16).padStart(2, '0')).join('');
}

export function createDeviceCameraIdentity(): { deviceId: string; token: string } {
  return { deviceId: randomHex(16), token: randomHex(16) };
}

export function defaultDeviceCameraSettings(): DeviceCameraSettings {
  return { enabled: false, facing: 'user', ...createDeviceCameraIdentity() };
}

export function parseDeviceCameraSettings(raw: unknown): DeviceCameraSettings {
  const fallback = defaultDeviceCameraSettings();
  if (!raw || typeof raw !== 'object') return fallback;
  const value = raw as Record<string, unknown>;
  const facing = value.facing === 'environment' ? 'environment' : 'user';
  const deviceId = typeof value.deviceId === 'string' && DEVICE_ID_PATTERN.test(value.deviceId)
    ? value.deviceId
    : fallback.deviceId;
  const token = typeof value.token === 'string' && TOKEN_PATTERN.test(value.token)
    ? value.token
    : fallback.token;
  return {
    enabled: value.enabled === true,
    facing,
    deviceId,
    token,
  };
}

export function deviceCameraStreamPath(settings: DeviceCameraSettings, origin = ''): string {
  return `${origin}/api/device-camera/${settings.deviceId}?token=${settings.token}`;
}

export function deviceCameraStillPath(settings: DeviceCameraSettings, origin = ''): string {
  return `${origin}/api/device-camera/${settings.deviceId}/still?token=${settings.token}`;
}
