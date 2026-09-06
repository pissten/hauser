/* Kamera-varsel: reine Daten + Matching, ohne Svelte/HA-Client.
   Dieselbe Kante wie HKI 7 — binary_sensor steigt auf aktiv, event.* bekommt
   eine neue State-Id — damit kurze Bewegungsimpulse das Overlay öffnen. */

export const DEFAULT_CAMERA_POPUP_TIMEOUT_SECONDS = 30;
export const MIN_CAMERA_POPUP_TIMEOUT_SECONDS = 5;
export const MAX_CAMERA_POPUP_TIMEOUT_SECONDS = 120;
export const CAMERA_POPUP_STORAGE_KEY = 'hmi:camera-popup';

export interface CameraPopupRule {
  id: string;
  name: string;
  enabled: boolean;
  triggerEntityId: string;
  cameraEntityId: string;
  timeoutSeconds: number;
  enableEntityId: string | null;
  timeAfter: string | null;
  timeBefore: string | null;
}

export interface CameraPopupSettings {
  enabled: boolean;
  rules: CameraPopupRule[];
}

export interface CameraPopupRequest {
  nonce: string;
  ruleId: string;
  title: string;
  cameraEntityId: string;
  timeoutMs: number;
}

export interface CameraPopupSource {
  entityId: string;
  name: string;
  domain: string;
  deviceClass?: string | null;
}

const ACTIVE_STATES = new Set(['on', 'detected', 'true', 'home', 'occupied', 'open']);
const QUIET_STATES = new Set(['off', 'unavailable', 'unknown', 'none', 'idle', '']);

export function createCameraPopupRule(): CameraPopupRule {
  const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `camera-popup-${Date.now().toString(36)}`;
  return {
    id,
    name: '',
    enabled: true,
    triggerEntityId: '',
    cameraEntityId: '',
    timeoutSeconds: DEFAULT_CAMERA_POPUP_TIMEOUT_SECONDS,
    enableEntityId: null,
    timeAfter: null,
    timeBefore: null,
  };
}

export function defaultCameraPopupSettings(): CameraPopupSettings {
  return { enabled: true, rules: [] };
}

export function cameraPopupRuleDisplayName(rule: CameraPopupRule): string {
  const named = rule.name.trim();
  if (named) return named;
  const fromTrigger = rule.triggerEntityId.split('.')[1] ?? rule.triggerEntityId;
  return fromTrigger.trim() || 'camera';
}

export function cameraPopupRuleIsReady(rule: CameraPopupRule): boolean {
  return rule.triggerEntityId.trim() !== '' && rule.cameraEntityId.trim() !== '';
}

export function clampedCameraPopupTimeout(seconds: number): number {
  if (!Number.isFinite(seconds)) return DEFAULT_CAMERA_POPUP_TIMEOUT_SECONDS;
  return Math.min(
    MAX_CAMERA_POPUP_TIMEOUT_SECONDS,
    Math.max(MIN_CAMERA_POPUP_TIMEOUT_SECONDS, Math.round(seconds)),
  );
}

export function isCameraPopupTriggerFiring(
  triggerEntityId: string,
  changedEntityId: string,
  previousState: string | null | undefined,
  nextState: string | null | undefined,
): boolean {
  if (!triggerEntityId || changedEntityId !== triggerEntityId) return false;
  const next = nextState?.trim().toLowerCase() ?? '';
  if (!next || QUIET_STATES.has(next)) return false;
  const previous = previousState?.trim().toLowerCase() ?? null;
  const domain = changedEntityId.split('.')[0] ?? '';
  if (domain === 'event') return previous !== next;
  if (!ACTIVE_STATES.has(next)) return false;
  return previous !== next && (previous === null || !ACTIVE_STATES.has(previous));
}

export function isCameraPopupEnableSatisfied(
  enableEntityId: string | null | undefined,
  enableState: string | null | undefined,
): boolean {
  const id = enableEntityId?.trim() ?? '';
  if (!id) return true;
  return ACTIVE_STATES.has(enableState?.trim().toLowerCase() ?? '');
}

/** Minuten ab Mitternacht, 0..1439. */
export function parseHhMmToMinutes(value: string | null | undefined): number | null {
  const text = value?.trim() ?? '';
  if (!text) return null;
  const parts = text.split(':');
  if (parts.length < 2) return null;
  const hour = Number.parseInt(parts[0] ?? '', 10);
  const minute = Number.parseInt((parts[1] ?? '').replace(/\D.*$/, ''), 10);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

/** Home-Assistant-Zeitfenster inkl. Mitternachts-Wrap. */
export function isWithinCameraPopupTimeWindow(
  after: string | null | undefined,
  before: string | null | undefined,
  nowMinutes: number,
): boolean {
  const afterMin = parseHhMmToMinutes(after);
  const beforeMin = parseHhMmToMinutes(before);
  if (afterMin === null && beforeMin === null) return true;
  if (afterMin !== null && beforeMin === null) return nowMinutes >= afterMin;
  if (afterMin === null && beforeMin !== null) return nowMinutes < beforeMin;
  const start = afterMin!;
  const end = beforeMin!;
  if (start < end) return nowMinutes >= start && nowMinutes < end;
  if (start > end) return nowMinutes >= start || nowMinutes < end;
  return false;
}

export function matchingCameraPopupRules(
  settings: CameraPopupSettings,
  changedEntityId: string,
  previousState: string | null | undefined,
  nextState: string | null | undefined,
  enableStateFor: (entityId: string) => string | null | undefined,
  nowMinutes: number,
): CameraPopupRule[] {
  if (!settings.enabled) return [];
  return settings.rules.filter((rule) => (
    rule.enabled
    && cameraPopupRuleIsReady(rule)
    && isCameraPopupTriggerFiring(rule.triggerEntityId, changedEntityId, previousState, nextState)
    && isCameraPopupEnableSatisfied(rule.enableEntityId, rule.enableEntityId ? enableStateFor(rule.enableEntityId) : null)
    && isWithinCameraPopupTimeWindow(rule.timeAfter, rule.timeBefore, nowMinutes)
  ));
}

export function cameraPopupSubscriptionIds(settings: CameraPopupSettings): string[] {
  const ids = new Set<string>();
  for (const rule of settings.rules) {
    if (rule.triggerEntityId.trim()) ids.add(rule.triggerEntityId.trim());
    if (rule.cameraEntityId.trim()) ids.add(rule.cameraEntityId.trim());
    if (rule.enableEntityId?.trim()) ids.add(rule.enableEntityId.trim());
  }
  return [...ids];
}

export function haValueToTriggerState(value: unknown): string | null {
  if (value == null || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  if (typeof record.state === 'string') return record.state;
  if (typeof record.on === 'boolean') return record.on ? 'on' : 'off';
  return null;
}

function asTrimmed(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asOptionalId(value: unknown): string | null {
  const text = asTrimmed(value);
  return text || null;
}

function asOptionalTime(value: unknown): string | null {
  const text = asTrimmed(value);
  return parseHhMmToMinutes(text) === null ? null : text;
}

export function parseCameraPopupSettings(raw: unknown): CameraPopupSettings {
  if (!raw || typeof raw !== 'object') return defaultCameraPopupSettings();
  const record = raw as Record<string, unknown>;
  const rulesIn = Array.isArray(record.rules) ? record.rules : [];
  const rules: CameraPopupRule[] = [];
  for (const entry of rulesIn) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const id = asTrimmed(row.id);
    if (!id) continue;
    rules.push({
      id,
      name: asTrimmed(row.name),
      enabled: row.enabled !== false,
      triggerEntityId: asTrimmed(row.triggerEntityId),
      cameraEntityId: asTrimmed(row.cameraEntityId),
      timeoutSeconds: clampedCameraPopupTimeout(Number(row.timeoutSeconds)),
      enableEntityId: asOptionalId(row.enableEntityId),
      timeAfter: asOptionalTime(row.timeAfter),
      timeBefore: asOptionalTime(row.timeBefore),
    });
  }
  return { enabled: record.enabled !== false, rules };
}

export function localNowMinutes(now: Date = new Date()): number {
  return now.getHours() * 60 + now.getMinutes();
}
