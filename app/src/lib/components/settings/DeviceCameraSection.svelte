<script lang="ts">
  import Icon from '../Icon.svelte';
  import SettingsCardHead from './SettingsCardHead.svelte';
  import { m } from '../../../paraglide/messages.js';
  import {
    deviceCamera,
    deviceCameraStillUrl,
    deviceCameraStreamUrl,
    setDeviceCameraEnabled,
    setDeviceCameraFacing,
  } from '../../state/device-camera.svelte.ts';

  let copied = $state(false);
  let copyTimer: ReturnType<typeof setTimeout> | undefined;

  const streamUrl = $derived(deviceCameraStreamUrl());
  const stillUrl = $derived(deviceCameraStillUrl());

  async function copyUrl(): Promise<void> {
    try {
      await navigator.clipboard.writeText(streamUrl);
      copied = true;
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => { copied = false; }, 2_000);
    } catch {
      copied = false;
    }
  }

  const statusText = $derived(
    deviceCamera.status === 'live' ? m.settings_device_camera_status_live()
      : deviceCamera.status === 'denied' ? m.settings_device_camera_status_denied()
        : deviceCamera.status === 'insecure' ? m.settings_device_camera_https_hint()
          : deviceCamera.status === 'error' ? m.settings_device_camera_status_error()
            : m.settings_device_camera_status_idle(),
  );
</script>

<div class="settings-group" data-setting-id="device-camera">
  <SettingsCardHead icon="i-camera" tint="success"
                    title={m.settings_device_camera_card()}
                    sub={m.settings_device_camera_hint()} />

  <div class="settings-row">
    <span class="settings-row-icon"><Icon name="i-camera" cls="icon icon-md" /></span>
    <div class="settings-row-text">
      <span class="settings-row-label">{m.settings_device_camera_master()}</span>
      <span class="settings-row-sub">{m.settings_device_camera_master_sub()}</span>
    </div>
    <button class="settings-switch pressable" type="button" role="switch"
            aria-checked={deviceCamera.settings.enabled}
            aria-label={m.settings_device_camera_master()}
            onclick={() => setDeviceCameraEnabled(!deviceCamera.settings.enabled)}>
      <span class="settings-switch-knob"></span>
    </button>
  </div>

  <div class="settings-row is-stacked">
    <span class="settings-row-label">{m.settings_device_camera_facing()}</span>
    <div class="settings-chips" role="radiogroup" aria-label={m.settings_device_camera_facing()}>
      <button class="settings-chip pressable" type="button" role="radio"
              aria-checked={deviceCamera.settings.facing === 'user'}
              class:is-active={deviceCamera.settings.facing === 'user'}
              onclick={() => setDeviceCameraFacing('user')}>
        {m.settings_device_camera_facing_front()}
      </button>
      <button class="settings-chip pressable" type="button" role="radio"
              aria-checked={deviceCamera.settings.facing === 'environment'}
              class:is-active={deviceCamera.settings.facing === 'environment'}
              onclick={() => setDeviceCameraFacing('environment')}>
        {m.settings_device_camera_facing_back()}
      </button>
    </div>
  </div>

  <div class="settings-row is-stacked">
    <label class="settings-row-text" for="device-camera-url">
      <span class="settings-row-label">{m.settings_device_camera_url()}</span>
      <span class="settings-row-sub">{statusText}</span>
    </label>
    <input class="settings-input" id="device-camera-url" type="text" readonly value={streamUrl} />
  </div>

  <div class="settings-row">
    <span class="settings-row-icon"><Icon name="i-camera" cls="icon icon-md" /></span>
    <div class="settings-row-text">
      <span class="settings-row-label">{copied ? m.settings_device_camera_url_copied() : m.settings_device_camera_url_copy()}</span>
    </div>
    <button class="secondary-btn pressable" type="button" onclick={() => void copyUrl()}>
      {copied ? m.settings_device_camera_url_copied() : m.settings_device_camera_url_copy()}
    </button>
  </div>

  <p class="settings-note">{m.settings_device_camera_ha_hint()}</p>
  <p class="settings-note"><code>{stillUrl}</code></p>
</div>
