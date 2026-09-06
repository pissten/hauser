/* Gerätelokaler Kamera-Varsler: Regeln in localStorage, Overlay-Zustand
   reaktiv. Die Auswertung hängt am EntityStore — jedes subscribe_entities-
   Update der Trigger-Ids läuft durch noteCameraPopupValue, bevor die UI
   debounced. */

import { runtime } from '../adapter/runtime.svelte.ts';
import {
  CAMERA_POPUP_STORAGE_KEY,
  cameraPopupRuleDisplayName,
  cameraPopupSubscriptionIds,
  clampedCameraPopupTimeout,
  createCameraPopupRule,
  defaultCameraPopupSettings,
  haValueToTriggerState,
  localNowMinutes,
  matchingCameraPopupRules,
  parseCameraPopupSettings,
  type CameraPopupRequest,
  type CameraPopupRule,
  type CameraPopupSettings,
  type CameraPopupSource,
} from './camera-popup.ts';

function readSettings(): CameraPopupSettings {
  try {
    const raw = localStorage.getItem(CAMERA_POPUP_STORAGE_KEY);
    if (!raw) return defaultCameraPopupSettings();
    return parseCameraPopupSettings(JSON.parse(raw) as unknown);
  } catch {
    return defaultCameraPopupSettings();
  }
}

function writeSettings(settings: CameraPopupSettings): void {
  try {
    localStorage.setItem(CAMERA_POPUP_STORAGE_KEY, JSON.stringify(settings));
  } catch { /* Quota/private mode: der laufende Zustand bleibt. */ }
}

const lastStates = new Map<string, string | null>();

export const cameraPopup = $state({
  settings: readSettings(),
  active: null as CameraPopupRequest | null,
});

export function cameraPopupWatchIds(): string[] {
  return cameraPopupSubscriptionIds(cameraPopup.settings);
}

export function replaceCameraPopupSettings(next: CameraPopupSettings): void {
  cameraPopup.settings = {
    enabled: next.enabled,
    rules: next.rules.map((rule) => ({
      ...rule,
      timeoutSeconds: clampedCameraPopupTimeout(rule.timeoutSeconds),
      enableEntityId: rule.enableEntityId?.trim() || null,
      timeAfter: rule.timeAfter?.trim() || null,
      timeBefore: rule.timeBefore?.trim() || null,
    })),
  };
  writeSettings(cameraPopup.settings);
}

export function setCameraPopupEnabled(enabled: boolean): void {
  replaceCameraPopupSettings({ ...cameraPopup.settings, enabled });
}

export function addCameraPopupRule(): void {
  replaceCameraPopupSettings({
    ...cameraPopup.settings,
    rules: [...cameraPopup.settings.rules, createCameraPopupRule()],
  });
}

export function updateCameraPopupRule(id: string, patch: Partial<CameraPopupRule>): void {
  replaceCameraPopupSettings({
    ...cameraPopup.settings,
    rules: cameraPopup.settings.rules.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)),
  });
}

export function removeCameraPopupRule(id: string): void {
  replaceCameraPopupSettings({
    ...cameraPopup.settings,
    rules: cameraPopup.settings.rules.filter((rule) => rule.id !== id),
  });
  if (cameraPopup.active?.ruleId === id) cameraPopup.active = null;
}

export function dismissCameraPopup(nonce?: string): void {
  if (nonce && cameraPopup.active?.nonce !== nonce) return;
  cameraPopup.active = null;
}

export function noteCameraPopupValue(entityId: string, value: unknown): void {
  const next = haValueToTriggerState(value);
  const hadPrevious = lastStates.has(entityId);
  const previous = hadPrevious ? lastStates.get(entityId) : undefined;
  lastStates.set(entityId, next);
  if (!hadPrevious) return;
  const matches = matchingCameraPopupRules(
    cameraPopup.settings,
    entityId,
    previous,
    next,
    (id) => lastStates.get(id) ?? haValueToTriggerState(runtime.merged(id)),
    localNowMinutes(),
  );
  const rule = matches.at(-1);
  if (!rule) return;
  cameraPopup.active = {
    nonce: typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}`,
    ruleId: rule.id,
    title: cameraPopupRuleDisplayName(rule),
    cameraEntityId: rule.cameraEntityId,
    timeoutMs: clampedCameraPopupTimeout(rule.timeoutSeconds) * 1000,
  };
}

export async function listCameraPopupSources(): Promise<CameraPopupSource[]> {
  return runtime.listCameraPopupSources?.() ?? [];
}
