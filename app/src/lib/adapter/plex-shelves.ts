/* ============================================
   Plex-Shelf-Komposition — dieselben vier Regale wie jellyfin-shelves.ts,
   gebaut aus Plex-Metadaten statt BaseItemDto. Der sichtbare LibraryItem-
   Index bleibt eine Id pro Medium.
   ============================================ */

import type { LibraryItem } from '../state/app.svelte.ts';
import type { LiveLibrary } from './jellyfin-shelves.ts';
import {
  mapPlexItem,
  overlayPlexResumeEpisode,
  type PlexMetadata,
} from './plex-map.ts';

export interface PlexShelfInput {
  resume: readonly PlexMetadata[];
  latest: readonly PlexMetadata[];
  movies: readonly PlexMetadata[];
  shows: readonly PlexMetadata[];
}

function dedupeById(items: LibraryItem[]): LibraryItem[] {
  const seen = new Set<string>();
  const out: LibraryItem[] = [];
  for (const item of items) {
    if (!item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

function hasResumeProgress(item: LibraryItem): boolean {
  if (item.type === 'movie') return (item.pos ?? 0) > 0;
  return !!item.lastPlayed;
}

export function buildPlexLibrary(input: PlexShelfInput): LiveLibrary {
  const byId = new Map<string, LibraryItem>();

  const upsert = (meta: PlexMetadata): LibraryItem | null => {
    const id = meta.ratingKey;
    if (!id) return null;
    const existing = byId.get(id);
    if (existing) return existing;
    if (meta.type === 'episode') return overlayPlexResumeEpisode(byId, meta);
    const item = mapPlexItem(meta);
    byId.set(item.id, item);
    return item;
  };

  for (const meta of [...input.movies, ...input.shows]) upsert(meta);

  const continueList: LibraryItem[] = [];
  for (const meta of input.resume) {
    if (meta.type === 'episode') {
      const show = overlayPlexResumeEpisode(byId, meta);
      if (show && hasResumeProgress(show)) continueList.push(show);
      continue;
    }
    const item = upsert(meta);
    if (item && hasResumeProgress(item)) continueList.push(item);
  }

  const latestItems: LibraryItem[] = [];
  for (const meta of input.latest) {
    if (meta.type === 'episode') {
      const show = overlayPlexResumeEpisode(byId, meta);
      if (show) latestItems.push(show);
      continue;
    }
    const item = upsert(meta);
    if (item) latestItems.push(item);
  }

  const seriesItems = [...byId.values()].filter((item) => item.type === 'series');
  const movieItems = [...byId.values()].filter((item) => item.type === 'movie');

  return {
    items: [...byId.values()],
    shelves: [
      { label: 'Weiterschauen', list: dedupeById(continueList) },
      { label: 'Zuletzt hinzugefügt', list: dedupeById(latestItems) },
      { label: `Serien · ${seriesItems.length}`, list: seriesItems },
      { label: `Filme · ${movieItems.length}`, list: movieItems },
    ],
  };
}
