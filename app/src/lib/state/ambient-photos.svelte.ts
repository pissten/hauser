/* Gerätelokaler Ambient-Fotohintergrund: Liste von HA `/local/screensaver`,
   sonst Picsum. Intervall und Schalter sind gerätelokal. */

import {
  clampAmbientPhotoInterval,
  parseAmbientPhotoList,
  type AmbientPhotoInterval,
} from './ambient-photos.ts';

export const ambientPhotos = $state({
  urls: [] as string[],
  source: 'none' as 'home_assistant' | 'none',
  loaded: false,
});

export async function refreshAmbientPhotos(fetchImpl: typeof fetch = fetch): Promise<void> {
  try {
    const response = await fetchImpl('/api/ambient-photos', { cache: 'no-store' });
    if (!response.ok) {
      ambientPhotos.urls = [];
      ambientPhotos.source = 'none';
      ambientPhotos.loaded = true;
      return;
    }
    const payload = await response.json() as unknown;
    ambientPhotos.urls = parseAmbientPhotoList(payload);
    ambientPhotos.source = ambientPhotos.urls.length ? 'home_assistant' : 'none';
  } catch {
    ambientPhotos.urls = [];
    ambientPhotos.source = 'none';
  }
  ambientPhotos.loaded = true;
}

export { clampAmbientPhotoInterval };
export type { AmbientPhotoInterval };
