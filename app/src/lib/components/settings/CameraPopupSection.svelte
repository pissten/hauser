<script lang="ts">
  import Icon from '../Icon.svelte';
  import SettingsCardHead from './SettingsCardHead.svelte';
  import { m } from '../../../paraglide/messages.js';
  import { deviceManager } from '../../state/device-manager.svelte.ts';
  import {
    addCameraPopupRule,
    cameraPopup,
    listCameraPopupSources,
    removeCameraPopupRule,
    setCameraPopupEnabled,
    updateCameraPopupRule,
  } from '../../state/camera-popup.svelte.ts';
  import { cameraPopupRuleIsReady, type CameraPopupSource } from '../../state/camera-popup.ts';

  let sources = $state<CameraPopupSource[]>([]);

  $effect(() => {
    void listCameraPopupSources().then((items) => { sources = items; });
  });

  const catalogSources = $derived(deviceManager.catalog.map((item) => ({
    entityId: item.entityId,
    name: item.name,
    domain: item.domain,
    deviceClass: item.deviceClass ?? null,
  } satisfies CameraPopupSource)));

  const allSources = $derived.by(() => {
    const byId = new Map<string, CameraPopupSource>();
    for (const item of catalogSources) byId.set(item.entityId, item);
    for (const item of sources) byId.set(item.entityId, item);
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  });

  const triggers = $derived(allSources.filter((item) => item.domain === 'binary_sensor' || item.domain === 'event'));
  const cameras = $derived(allSources.filter((item) => item.domain === 'camera'));
  const helpers = $derived(allSources.filter((item) => item.domain === 'input_boolean'));

  function keepCurrent(list: CameraPopupSource[], entityId: string): CameraPopupSource[] {
    if (!entityId || list.some((item) => item.entityId === entityId)) return list;
    return [{ entityId, name: entityId, domain: entityId.split('.')[0] ?? '', deviceClass: null }, ...list];
  }
</script>

<div class="settings-group" data-setting-id="camera-popup">
  <SettingsCardHead icon="i-camera" tint="success"
                    title={m.settings_camera_popup_card()}
                    sub={m.settings_camera_popup_hint()} />

  <div class="settings-row">
    <span class="settings-row-icon"><Icon name="i-camera" cls="icon icon-md" /></span>
    <div class="settings-row-text">
      <span class="settings-row-label">{m.settings_camera_popup_master()}</span>
      <span class="settings-row-sub">{m.settings_camera_popup_master_sub()}</span>
    </div>
    <button class="settings-switch pressable" type="button" role="switch"
            aria-checked={cameraPopup.settings.enabled}
            aria-label={m.settings_camera_popup_master()}
            onclick={() => setCameraPopupEnabled(!cameraPopup.settings.enabled)}>
      <span class="settings-switch-knob"></span>
    </button>
  </div>

  <div class="settings-row">
    <span class="settings-row-icon"><Icon name="i-plus" cls="icon icon-md" /></span>
    <div class="settings-row-text">
      <span class="settings-row-label">{m.settings_camera_popup_add()}</span>
    </div>
    <button class="secondary-btn pressable" type="button"
            onclick={() => addCameraPopupRule()}>{m.settings_camera_popup_add()}</button>
  </div>
</div>

{#if cameraPopup.settings.rules.length === 0}
  <p class="settings-note">{m.settings_camera_popup_empty()}</p>
{/if}

{#each cameraPopup.settings.rules as rule (rule.id)}
  {@const triggerList = keepCurrent(triggers, rule.triggerEntityId)}
  {@const cameraList = keepCurrent(cameras, rule.cameraEntityId)}
  {@const helperList = keepCurrent(helpers, rule.enableEntityId ?? '')}
  <div class="settings-group">
    <SettingsCardHead icon="i-cctv" tint="warm"
                      title={rule.name.trim() || m.settings_camera_popup_card()}
                      sub={cameraPopupRuleIsReady(rule) ? rule.cameraEntityId : m.settings_camera_popup_incomplete()} />

    <div class="settings-row">
      <span class="settings-row-icon"><Icon name="i-power" cls="icon icon-md" /></span>
      <div class="settings-row-text">
        <span class="settings-row-label">{rule.name.trim() || m.settings_camera_popup_name()}</span>
      </div>
      <button class="settings-switch pressable" type="button" role="switch"
              aria-checked={rule.enabled}
              onclick={() => updateCameraPopupRule(rule.id, { enabled: !rule.enabled })}>
        <span class="settings-switch-knob"></span>
      </button>
    </div>

    <div class="settings-row is-stacked">
      <label class="settings-row-text" for="camera-popup-name-{rule.id}">
        <span class="settings-row-label">{m.settings_camera_popup_name()}</span>
      </label>
      <input class="settings-input" id="camera-popup-name-{rule.id}" type="text"
             value={rule.name}
             oninput={(event) => updateCameraPopupRule(rule.id, { name: event.currentTarget.value })} />
    </div>

    <div class="settings-row is-stacked">
      <label class="settings-row-text" for="camera-popup-trigger-{rule.id}">
        <span class="settings-row-label">{m.settings_camera_popup_trigger()}</span>
      </label>
      <select class="settings-input" id="camera-popup-trigger-{rule.id}"
              value={rule.triggerEntityId}
              onchange={(event) => updateCameraPopupRule(rule.id, { triggerEntityId: event.currentTarget.value })}>
        <option value="">{m.settings_camera_popup_choose()}</option>
        {#each triggerList as item (item.entityId)}
          <option value={item.entityId}>{item.name} · {item.entityId}</option>
        {/each}
      </select>
    </div>

    <div class="settings-row is-stacked">
      <label class="settings-row-text" for="camera-popup-camera-{rule.id}">
        <span class="settings-row-label">{m.settings_camera_popup_camera()}</span>
      </label>
      <select class="settings-input" id="camera-popup-camera-{rule.id}"
              value={rule.cameraEntityId}
              onchange={(event) => updateCameraPopupRule(rule.id, { cameraEntityId: event.currentTarget.value })}>
        <option value="">{m.settings_camera_popup_choose()}</option>
        {#each cameraList as item (item.entityId)}
          <option value={item.entityId}>{item.name} · {item.entityId}</option>
        {/each}
      </select>
    </div>

    <div class="settings-row is-stacked">
      <label class="settings-row-text" for="camera-popup-timeout-{rule.id}">
        <span class="settings-row-label">{m.settings_camera_popup_timeout({ seconds: rule.timeoutSeconds })}</span>
      </label>
      <input class="settings-input" id="camera-popup-timeout-{rule.id}" type="range"
             min="5" max="120" step="5" value={rule.timeoutSeconds}
             oninput={(event) => updateCameraPopupRule(rule.id, { timeoutSeconds: Number(event.currentTarget.value) })} />
    </div>

    <div class="settings-row is-stacked">
      <label class="settings-row-text" for="camera-popup-helper-{rule.id}">
        <span class="settings-row-label">{m.settings_camera_popup_helper()}</span>
      </label>
      <select class="settings-input" id="camera-popup-helper-{rule.id}"
              value={rule.enableEntityId ?? ''}
              onchange={(event) => updateCameraPopupRule(rule.id, {
                enableEntityId: event.currentTarget.value || null,
              })}>
        <option value="">{m.settings_camera_popup_helper_none()}</option>
        {#each helperList as item (item.entityId)}
          <option value={item.entityId}>{item.name} · {item.entityId}</option>
        {/each}
      </select>
    </div>

    <div class="settings-row is-stacked">
      <label class="settings-row-text" for="camera-popup-after-{rule.id}">
        <span class="settings-row-label">{m.settings_camera_popup_after()}</span>
        <span class="settings-row-sub">{m.settings_camera_popup_time_hint()}</span>
      </label>
      <input class="settings-input" id="camera-popup-after-{rule.id}" type="time"
             value={rule.timeAfter ?? ''}
             onchange={(event) => updateCameraPopupRule(rule.id, {
               timeAfter: event.currentTarget.value || null,
             })} />
    </div>

    <div class="settings-row is-stacked">
      <label class="settings-row-text" for="camera-popup-before-{rule.id}">
        <span class="settings-row-label">{m.settings_camera_popup_before()}</span>
      </label>
      <input class="settings-input" id="camera-popup-before-{rule.id}" type="time"
             value={rule.timeBefore ?? ''}
             onchange={(event) => updateCameraPopupRule(rule.id, {
               timeBefore: event.currentTarget.value || null,
             })} />
    </div>

    <div class="settings-row">
      <span class="settings-row-icon"><Icon name="i-delete" cls="icon icon-md" /></span>
      <div class="settings-row-text">
        <span class="settings-row-label">{m.settings_camera_popup_delete()}</span>
      </div>
      <button class="secondary-btn pressable" type="button"
              onclick={() => removeCameraPopupRule(rule.id)}>{m.settings_camera_popup_delete()}</button>
    </div>
  </div>
{/each}
