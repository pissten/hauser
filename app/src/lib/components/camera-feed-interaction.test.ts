// @ts-expect-error Vitest runs in Node; production app types intentionally exclude Node globals.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const component = readFileSync(new URL('./CameraFeed.svelte', import.meta.url), 'utf8');
const css = readFileSync(new URL('../../styles/room-controls.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');

describe('camera feed app interaction', () => {
  it('disables browser viewport zoom', () => {
    expect(html).toMatch(/name="viewport"[^>]*maximum-scale=1[^>]*user-scalable=no/);
  });

  it('opens the live image on tap and closes it on double tap', () => {
    expect(component).toContain('onclick={openFullscreen}');
    expect(component).toContain('frame.requestFullscreen()');
    expect(component).toMatch(/use:doubletap=\{\{ enabled: fullscreen, onDoubleTap: closeFullscreen \}\}/);
    expect(component).toContain('document.exitFullscreen()');
    expect(css).toMatch(/\.camera-feed-frame:fullscreen\s*\{[\s\S]*?width:\s*100%[\s\S]*?height:\s*100%/);
    expect(css).toMatch(/\.camera-feed-frame:fullscreen img\s*\{\s*object-fit:\s*contain/);
  });
});

describe('camera alert overlay', () => {
  it('fits the stream to the viewport above notifications', () => {
    const overlay = readFileSync(new URL('../../styles/camera-alert.css', import.meta.url), 'utf8');
    const host = readFileSync(new URL('./CameraAlertHost.svelte', import.meta.url), 'utf8');
    expect(overlay).toMatch(/z-index:\s*210/);
    expect(overlay).toMatch(/object-fit:\s*contain/);
    expect(host).toContain('disableFullscreen={true}');
    expect(host).toContain('dismissCameraPopup');
  });
});
