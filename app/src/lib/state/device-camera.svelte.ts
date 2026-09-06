/* Gerätelokaler MJPEG-Strom der Tabletkamera. Der Browser kann keinen
   LAN-Port binden — Frames gehen per PUT an den Companion-Server, Home
   Assistant liest GET (MJPEG/Standbild) mit demselben Token. */

import {
  DEVICE_CAMERA_STORAGE_KEY,
  deviceCameraStillPath,
  deviceCameraStreamPath,
  parseDeviceCameraSettings,
  type DeviceCameraFacing,
  type DeviceCameraSettings,
} from './device-camera.ts';

function readSettings(): DeviceCameraSettings {
  try {
    const raw = localStorage.getItem(DEVICE_CAMERA_STORAGE_KEY);
    if (!raw) return parseDeviceCameraSettings(null);
    return parseDeviceCameraSettings(JSON.parse(raw) as unknown);
  } catch {
    return parseDeviceCameraSettings(null);
  }
}

function writeSettings(settings: DeviceCameraSettings): void {
  try {
    localStorage.setItem(DEVICE_CAMERA_STORAGE_KEY, JSON.stringify(settings));
  } catch { /* Quota/private mode: der laufende Zustand bleibt. */ }
}

const initial = readSettings();

export const deviceCamera = $state({
  settings: initial,
  status: 'idle' as 'idle' | 'live' | 'denied' | 'error' | 'insecure',
});

function persist(patch: Partial<DeviceCameraSettings>): void {
  deviceCamera.settings = { ...deviceCamera.settings, ...patch };
  writeSettings(deviceCamera.settings);
}

export function setDeviceCameraEnabled(on: boolean): void {
  persist({ enabled: on });
  if (!on) deviceCamera.status = 'idle';
}

export function setDeviceCameraFacing(facing: DeviceCameraFacing): void {
  persist({ facing });
}

export function deviceCameraOrigin(): string {
  return typeof location === 'undefined' ? '' : location.origin;
}

export function deviceCameraStreamUrl(): string {
  return deviceCameraStreamPath(deviceCamera.settings, deviceCameraOrigin());
}

export function deviceCameraStillUrl(): string {
  return deviceCameraStillPath(deviceCamera.settings, deviceCameraOrigin());
}

export function deviceCameraIsSecureContext(): boolean {
  if (typeof window === 'undefined') return true;
  if (window.isSecureContext) return true;
  const host = location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}
