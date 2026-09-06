/* Aktiver Videobibliothek-Anbieter: Jellyfin oder Plex, niemals beide.
   Die UI (Karten, Detail, Player) bleibt gleich — nur Artwork-URLs und der
   Live-Client wechseln mit diesem Schalter. */

import type { LibraryItem } from '../state/app.svelte.ts';
import { jellyfin } from './jellyfin.ts';
import { plex, PLEX_PROVIDER_KEY } from './plex.ts';

export type LibraryProviderId = 'jellyfin' | 'plex';

export function readLibraryProvider(): LibraryProviderId {
  try {
    if (localStorage.getItem(PLEX_PROVIDER_KEY) === 'plex') return 'plex';
  } catch {
    /* kein DOM */
  }
  return 'jellyfin';
}

export function libraryImageUrl(
  item: LibraryItem,
  opts: { type?: 'Primary' | 'Backdrop' | 'Logo'; maxWidth?: number } = {},
): string | null {
  const type = opts.type ?? 'Primary';
  const tag = type === 'Backdrop' ? item.backdropTag : type === 'Logo' ? item.logoTag : item.primaryTag;
  if (!tag) return null;
  if (readLibraryProvider() === 'plex') {
    return plex.imageUrl(item.id, { type, tag, maxWidth: opts.maxWidth });
  }
  return jellyfin.imageUrl(item.id, { type, tag, maxWidth: opts.maxWidth });
}
