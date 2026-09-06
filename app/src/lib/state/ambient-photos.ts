export const AMBIENT_PHOTO_INTERVALS = [5, 15, 30, 60] as const;
export type AmbientPhotoInterval = (typeof AMBIENT_PHOTO_INTERVALS)[number];

export const PICSUM_URL_PREFIX = 'https://picsum.photos/seed/hauser-wall-';
export const UNSPLASH_FALLBACKS = [
  'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1920&q=80',
  'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1920&q=80',
  'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1920&q=80',
  'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=1920&q=80',
] as const;

export function clampAmbientPhotoInterval(value: unknown): AmbientPhotoInterval {
  const minutes = Number(value);
  return (AMBIENT_PHOTO_INTERVALS as readonly number[]).includes(minutes)
    ? minutes as AmbientPhotoInterval
    : 15;
}

export function ambientPhotoRotationSeed(nowMs: number, intervalMinutes: number): number {
  const bucket = Math.max(0, intervalMinutes);
  if (bucket <= 0) return 1;
  return Math.floor(nowMs / (bucket * 60_000));
}

export function picsumPhotoUrl(seed: number): string {
  return `${PICSUM_URL_PREFIX}${seed}/1920/1080`;
}

export function unsplashFallbackUrl(seed: number): string {
  return UNSPLASH_FALLBACKS[Math.abs(seed) % UNSPLASH_FALLBACKS.length] ?? UNSPLASH_FALLBACKS[0];
}

export function pickAmbientPhoto(urls: readonly string[], seed: number): string | null {
  if (!urls.length) return null;
  const index = Math.abs(seed) % urls.length;
  return urls[index] ?? null;
}

export function parseAmbientPhotoList(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object') return [];
  const photos = (payload as { photos?: unknown }).photos;
  if (!Array.isArray(photos)) return [];
  return photos.filter((item): item is string => (
    typeof item === 'string'
    && item.startsWith('/api/ambient-photos/file/')
    && !item.includes('..')
  ));
}
