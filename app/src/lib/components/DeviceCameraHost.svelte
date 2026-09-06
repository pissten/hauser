<script lang="ts">
  import { onDestroy } from 'svelte';
  import {
    deviceCamera,
    deviceCameraIsSecureContext,
  } from '../state/device-camera.svelte.ts';

  const FRAME_MS = 250;
  const JPEG_QUALITY = 0.7;

  let stream: MediaStream | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let video: HTMLVideoElement | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let uploading = false;
  let generation = 0;

  async function uploadFrame(): Promise<void> {
    const frameCanvas = canvas;
    const frameVideo = video;
    if (!frameVideo || !frameCanvas || uploading || frameVideo.readyState < 2) return;
    const width = frameVideo.videoWidth || 640;
    const height = frameVideo.videoHeight || 480;
    if (frameCanvas.width !== width) frameCanvas.width = width;
    if (frameCanvas.height !== height) frameCanvas.height = height;
    const ctx = frameCanvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(frameVideo, 0, 0, width, height);
    uploading = true;
    try {
      const blob = await new Promise<Blob | null>((resolve) => {
        frameCanvas.toBlob((next) => resolve(next), 'image/jpeg', JPEG_QUALITY);
      });
      if (!blob) return;
      const { deviceId, token } = deviceCamera.settings;
      await fetch(`/api/device-camera/${deviceId}/frame?token=${encodeURIComponent(token)}`, {
        method: 'PUT',
        headers: { 'content-type': 'image/jpeg' },
        body: blob,
        credentials: 'same-origin',
        cache: 'no-store',
      });
    } catch {
      deviceCamera.status = 'error';
    } finally {
      uploading = false;
    }
  }

  function stopCapture(): void {
    generation += 1;
    clearInterval(timer);
    timer = undefined;
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = null;
    if (video) {
      video.srcObject = null;
      video = null;
    }
    canvas = null;
    if (deviceCamera.status === 'live') deviceCamera.status = 'idle';
  }

  async function startCapture(): Promise<void> {
    stopCapture();
    if (!deviceCamera.settings.enabled) return;
    const started = generation;
    if (!deviceCameraIsSecureContext()) {
      deviceCamera.status = 'insecure';
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      deviceCamera.status = 'error';
      return;
    }
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: deviceCamera.settings.facing,
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
      });
      if (started !== generation) {
        for (const track of nextStream.getTracks()) track.stop();
        return;
      }
      stream = nextStream;
      video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      await video.play();
      if (started !== generation) {
        stopCapture();
        return;
      }
      canvas = document.createElement('canvas');
      deviceCamera.status = 'live';
      timer = setInterval(() => { void uploadFrame(); }, FRAME_MS);
    } catch (error) {
      if (started !== generation) return;
      stopCapture();
      const name = error instanceof DOMException ? error.name : '';
      deviceCamera.status = name === 'NotAllowedError' || name === 'SecurityError'
        ? 'denied'
        : 'error';
    }
  }

  function onVisibility(): void {
    if (document.visibilityState === 'hidden') {
      stopCapture();
      return;
    }
    if (deviceCamera.settings.enabled) void startCapture();
  }

  $effect(() => {
    const enabled = deviceCamera.settings.enabled;
    const facing = deviceCamera.settings.facing;
    void enabled;
    void facing;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    if (enabled && document.visibilityState !== 'hidden') void startCapture();
    else stopCapture();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopCapture();
    };
  });

  onDestroy(stopCapture);
</script>
