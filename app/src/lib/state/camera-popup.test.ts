import { describe, expect, it } from 'vitest';
import {
  cameraPopupRuleIsReady,
  cameraPopupSubscriptionIds,
  clampedCameraPopupTimeout,
  createCameraPopupRule,
  defaultCameraPopupSettings,
  haValueToTriggerState,
  isCameraPopupEnableSatisfied,
  isCameraPopupTriggerFiring,
  isWithinCameraPopupTimeWindow,
  matchingCameraPopupRules,
  parseCameraPopupSettings,
  parseHhMmToMinutes,
  type CameraPopupRule,
} from './camera-popup.ts';

function rule(overrides: Partial<CameraPopupRule> = {}): CameraPopupRule {
  return {
    ...createCameraPopupRule(),
    triggerEntityId: 'binary_sensor.front_motion',
    cameraEntityId: 'camera.front',
    ...overrides,
  };
}

describe('camera popup timeout', () => {
  it('clamps to 5–120 seconds', () => {
    expect(clampedCameraPopupTimeout(30)).toBe(30);
    expect(clampedCameraPopupTimeout(1)).toBe(5);
    expect(clampedCameraPopupTimeout(999)).toBe(120);
    expect(clampedCameraPopupTimeout(Number.NaN)).toBe(30);
  });
});

describe('isCameraPopupTriggerFiring', () => {
  it('fires on binary_sensor rising edge into an active state', () => {
    expect(isCameraPopupTriggerFiring(
      'binary_sensor.front_motion',
      'binary_sensor.front_motion',
      'off',
      'on',
    )).toBe(true);
    expect(isCameraPopupTriggerFiring(
      'binary_sensor.front_motion',
      'binary_sensor.front_motion',
      'off',
      'detected',
    )).toBe(true);
  });

  it('ignores the same sensor staying on and falling edges', () => {
    expect(isCameraPopupTriggerFiring(
      'binary_sensor.front_motion',
      'binary_sensor.front_motion',
      'on',
      'on',
    )).toBe(false);
    expect(isCameraPopupTriggerFiring(
      'binary_sensor.front_motion',
      'binary_sensor.front_motion',
      'on',
      'off',
    )).toBe(false);
  });

  it('fires when an event entity gets a new non-quiet state', () => {
    expect(isCameraPopupTriggerFiring(
      'event.front_person',
      'event.front_person',
      '2026-01-01T00:00:00+00:00',
      '2026-01-01T00:00:01+00:00',
    )).toBe(true);
    expect(isCameraPopupTriggerFiring(
      'event.front_person',
      'event.front_person',
      'idle',
      '2026-01-01T00:00:01+00:00',
    )).toBe(true);
  });

  it('ignores other entities and quiet next states', () => {
    expect(isCameraPopupTriggerFiring(
      'binary_sensor.front_motion',
      'binary_sensor.other',
      'off',
      'on',
    )).toBe(false);
    expect(isCameraPopupTriggerFiring(
      'event.front_person',
      'event.front_person',
      'abc',
      'unavailable',
    )).toBe(false);
  });
});

describe('time window', () => {
  it('parses HH:mm and wraps across midnight like Home Assistant', () => {
    expect(parseHhMmToMinutes('06:00')).toBe(360);
    expect(parseHhMmToMinutes('00:00')).toBe(0);
    expect(isWithinCameraPopupTimeWindow('06:00', '00:00', 7 * 60)).toBe(true);
    expect(isWithinCameraPopupTimeWindow('06:00', '00:00', 2 * 60)).toBe(false);
    expect(isWithinCameraPopupTimeWindow('22:00', '06:00', 23 * 60)).toBe(true);
    expect(isWithinCameraPopupTimeWindow('22:00', '06:00', 7 * 60)).toBe(false);
    expect(isWithinCameraPopupTimeWindow('08:00', '08:00', 8 * 60)).toBe(false);
    expect(isWithinCameraPopupTimeWindow(null, null, 0)).toBe(true);
  });
});

describe('matchingCameraPopupRules', () => {
  it('requires master switch, ready rule, enable helper and time window', () => {
    const settings = {
      enabled: true,
      rules: [
        rule({ id: 'a', enableEntityId: 'input_boolean.allow_popups', timeAfter: '06:00', timeBefore: '00:00' }),
        rule({ id: 'b', enabled: false }),
        rule({ id: 'c', triggerEntityId: '' }),
      ],
    };
    const matches = matchingCameraPopupRules(
      settings,
      'binary_sensor.front_motion',
      'off',
      'on',
      (id) => (id === 'input_boolean.allow_popups' ? 'on' : 'off'),
      8 * 60,
    );
    expect(matches.map((item) => item.id)).toEqual(['a']);
  });

  it('returns nothing when the master switch is off or the helper is off', () => {
    const settings = { enabled: false, rules: [rule()] };
    expect(matchingCameraPopupRules(settings, 'binary_sensor.front_motion', 'off', 'on', () => 'on', 0)).toEqual([]);
    expect(matchingCameraPopupRules(
      { enabled: true, rules: [rule({ enableEntityId: 'input_boolean.allow_popups' })] },
      'binary_sensor.front_motion',
      'off',
      'on',
      () => 'off',
      0,
    )).toEqual([]);
  });
});

describe('parse and helpers', () => {
  it('keeps well-formed rules and drops broken ones', () => {
    const parsed = parseCameraPopupSettings({
      enabled: false,
      rules: [
        { id: 'ok', name: 'Front', triggerEntityId: 'binary_sensor.a', cameraEntityId: 'camera.a', timeoutSeconds: 9 },
        { name: 'missing-id' },
        null,
      ],
    });
    expect(parsed.enabled).toBe(false);
    expect(parsed.rules).toHaveLength(1);
    expect(parsed.rules[0]?.timeoutSeconds).toBe(9);
    expect(cameraPopupRuleIsReady(parsed.rules[0]!)).toBe(true);
  });

  it('collects unique subscription ids and maps HA values to trigger states', () => {
    const settings = defaultCameraPopupSettings();
    settings.rules = [
      rule({ triggerEntityId: 'binary_sensor.a', cameraEntityId: 'camera.a', enableEntityId: 'input_boolean.x' }),
      rule({ triggerEntityId: 'binary_sensor.a', cameraEntityId: 'camera.b' }),
    ];
    expect(cameraPopupSubscriptionIds(settings).sort()).toEqual([
      'binary_sensor.a', 'camera.a', 'camera.b', 'input_boolean.x',
    ]);
    expect(haValueToTriggerState({ on: true })).toBe('on');
    expect(haValueToTriggerState({ on: false })).toBe('off');
    expect(haValueToTriggerState({ state: '2026-01-01T00:00:00+00:00' })).toBe('2026-01-01T00:00:00+00:00');
    expect(isCameraPopupEnableSatisfied(null, 'off')).toBe(true);
    expect(isCameraPopupEnableSatisfied('input_boolean.x', 'on')).toBe(true);
  });
});
