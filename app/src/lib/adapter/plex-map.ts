/* ============================================
   Plex-Mapping — reine Übersetzung der PMS-Metadaten (JSON-MediaContainer)
   in die App-Shapes (LibraryItem/Season/Episode). Kein Netz, kein State.
   Bewusst dieselben Felder wie jellyfin-map.ts, damit Shelves, Detail und
   Player unverändert bleiben. Die abspielbare Id einer Folge liegt in `jfId`
   (historischer Name, gilt hier für den Plex-ratingKey).
   ============================================ */

import type { Episode, LibraryItem, Season } from '../state/app.svelte.ts';
import { hueFromId, parseFsk } from './jellyfin-map.ts';

export interface PlexTag {
  tag?: string;
}

export interface PlexGuid {
  id?: string;
}

/** Felder, die wir aus MediaContainer.Metadata lesen. */
export interface PlexMetadata {
  ratingKey?: string;
  type?: string; // 'movie' | 'show' | 'season' | 'episode'
  title?: string;
  year?: number;
  summary?: string;
  duration?: number; // Millisekunden
  viewOffset?: number; // Millisekunden
  lastViewedAt?: number; // Unix-Sekunden
  addedAt?: number; // Unix-Sekunden
  contentRating?: string;
  thumb?: string;
  art?: string;
  index?: number;
  parentIndex?: number;
  parentRatingKey?: string;
  grandparentRatingKey?: string;
  grandparentTitle?: string;
  grandparentThumb?: string;
  grandparentArt?: string;
  Genre?: PlexTag[];
  Guid?: PlexGuid[];
}

export interface PlexMediaContainer {
  MediaContainer?: {
    Metadata?: PlexMetadata[];
    Directory?: Array<{ key?: string; type?: string; title?: string }>;
    machineIdentifier?: string;
  };
}

export function plexMsToSeconds(ms: number | undefined): number {
  if (!ms || ms < 0) return 0;
  return Math.round(ms / 1000);
}

export function plexSecondsToMs(seconds: number): number {
  return Math.max(0, Math.round(seconds)) * 1000;
}

function unixToMs(unix: number | undefined): number {
  if (!unix || unix < 0) return 0;
  return unix * 1000;
}

function genresOf(meta: PlexMetadata): string[] {
  return (meta.Genre ?? []).map((entry) => entry.tag?.trim() ?? '').filter(Boolean);
}

function artTags(meta: PlexMetadata): Pick<LibraryItem, 'primaryTag' | 'backdropTag'> {
  return {
    primaryTag: meta.thumb || undefined,
    backdropTag: meta.art || undefined,
  };
}

export function mapPlexMovie(meta: PlexMetadata): LibraryItem {
  const id = meta.ratingKey ?? '';
  return {
    id,
    type: 'movie',
    title: meta.title ?? '',
    year: meta.year ?? 0,
    fsk: parseFsk(meta.contentRating),
    genres: genresOf(meta),
    hue: hueFromId(id),
    added: unixToMs(meta.addedAt),
    cw: unixToMs(meta.lastViewedAt),
    overview: meta.summary ?? '',
    runtime: plexMsToSeconds(meta.duration),
    pos: plexMsToSeconds(meta.viewOffset),
    ...artTags(meta),
  };
}

export function mapPlexShow(meta: PlexMetadata, seasons: Season[] = []): LibraryItem {
  const id = meta.ratingKey ?? '';
  return {
    id,
    type: 'series',
    title: meta.title ?? '',
    year: meta.year ?? 0,
    fsk: parseFsk(meta.contentRating),
    genres: genresOf(meta),
    hue: hueFromId(id),
    added: unixToMs(meta.addedAt),
    cw: unixToMs(meta.lastViewedAt),
    overview: meta.summary ?? '',
    seasons,
    lastPlayed: null,
    ...artTags(meta),
  };
}

export function mapPlexItem(meta: PlexMetadata): LibraryItem {
  return meta.type === 'show' ? mapPlexShow(meta) : mapPlexMovie(meta);
}

export function mapPlexEpisode(meta: PlexMetadata): Episode {
  const dur = plexMsToSeconds(meta.duration);
  const pos = plexMsToSeconds(meta.viewOffset);
  return {
    n: meta.index ?? 0,
    title: meta.title ?? '',
    dur,
    watched: dur > 0 && pos >= dur * 0.9,
    pos,
    jfId: meta.ratingKey,
  };
}

export function mapPlexSeasons(seasonMetas: readonly PlexMetadata[], episodesBySeasonKey: Readonly<Record<string, PlexMetadata[]>>): Season[] {
  const seasonNumbers = new Set(seasonMetas.map((season) => season.index ?? 0));
  const bySeason = new Map<number, Map<number, PlexMetadata>>();

  for (const [sourceKey, episodes] of Object.entries(episodesBySeasonKey)) {
    const sourceNumber = seasonMetas.find((season) => season.ratingKey === sourceKey)?.index ?? 0;
    for (const episode of episodes) {
      const seasonNumber = episode.parentIndex ?? sourceNumber;
      seasonNumbers.add(seasonNumber);
      const slots = bySeason.get(seasonNumber) ?? new Map<number, PlexMetadata>();
      const index = episode.index ?? 0;
      const existing = slots.get(index);
      if (!existing || plexMsToSeconds(episode.viewOffset) > plexMsToSeconds(existing.viewOffset)) {
        slots.set(index, episode);
      }
      bySeason.set(seasonNumber, slots);
    }
  }

  return [...seasonNumbers]
    .sort((a, b) => a - b)
    .map((n) => ({
      n,
      episodes: [...(bySeason.get(n)?.values() ?? [])]
        .map(mapPlexEpisode)
        .sort((a, b) => a.n - b.n),
    }));
}

/** Resume-Episode auf ihre Serie projizieren — analog overlayResumeEpisode. */
export function overlayPlexResumeEpisode(byId: Map<string, LibraryItem>, meta: PlexMetadata): LibraryItem | null {
  const showId = meta.grandparentRatingKey;
  if (!showId) return null;
  let show = byId.get(showId);
  if (!show) {
    show = mapPlexShow({
      ratingKey: showId,
      type: 'show',
      title: meta.grandparentTitle ?? '',
      thumb: meta.grandparentThumb,
      art: meta.grandparentArt,
      lastViewedAt: meta.lastViewedAt,
    });
    byId.set(showId, show);
  }
  const seasonN = meta.parentIndex ?? 0;
  const episode = mapPlexEpisode(meta);
  const seasons = show.seasons ?? [];
  let season = seasons.find((entry) => entry.n === seasonN);
  if (!season) {
    season = { n: seasonN, episodes: [] };
    seasons.push(season);
    seasons.sort((a, b) => a.n - b.n);
  }
  const slot = season.episodes.find((entry) => entry.n === episode.n);
  if (slot) Object.assign(slot, episode);
  else season.episodes.push(episode);
  season.episodes.sort((a, b) => a.n - b.n);
  show.seasons = seasons;
  show.lastPlayed = { season: seasonN, ep: episode.n };
  show.cw = Math.max(show.cw, unixToMs(meta.lastViewedAt));
  return show;
}
