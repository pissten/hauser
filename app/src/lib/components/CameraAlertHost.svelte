<script lang="ts">
  import '../../styles/room-controls.css';
  import '../../styles/camera-alert.css';
  import CameraFeed from './CameraFeed.svelte';
  import { m } from '../../paraglide/messages.js';
  import {
    cameraPopup,
    dismissCameraPopup,
  } from '../state/camera-popup.svelte.ts';

  const active = $derived(cameraPopup.active);
  let root = $state<HTMLDivElement>();

  $effect(() => {
    const current = active;
    if (!current) return;
    const timer = window.setTimeout(() => dismissCameraPopup(current.nonce), current.timeoutMs);
    return () => window.clearTimeout(timer);
  });

  $effect(() => {
    if (active) root?.focus();
  });

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && cameraPopup.active) {
      event.preventDefault();
      dismissCameraPopup();
    }
  }
</script>

<svelte:document onkeydown={onKeydown} />

{#if active}
  <div
    class="camera-alert"
    bind:this={root}
    role="dialog"
    aria-modal="true"
    aria-label={m.camera_alert_title({ name: active.title })}
    tabindex="0"
    onpointerdown={() => dismissCameraPopup(active.nonce)}
  >
    <p class="camera-alert-title">{active.title}</p>
    <p class="camera-alert-hint">{m.camera_alert_dismiss()}</p>
    <CameraFeed
      entityId={active.cameraEntityId}
      label={active.title}
      titlebarVisible={false}
      disableFullscreen={true}
    />
  </div>
{/if}
