import { describe, expect, it, vi } from 'vitest';
import { hueFromId, parseFsk } from './jellyfin-map.ts';
import {
  mapPlexEpisode,
  mapPlexMovie,
  mapPlexSeasons,
  mapPlexShow,
  overlayPlexResumeEpisode,
  plexMsToSeconds,
  plexSecondsToMs,
  type PlexMetadata,
} from './plex-map.ts';
import { buildPlexLibrary } from './plex-shelves.ts';

const movie: PlexMetadata = {
  ratingKey: '101',
  type: 'movie',
  title: 'Arrival',
  year: 2016,
  summary: 'Linguists',
  duration: 7_200_000,
  viewOffset: 600_000,
  lastViewedAt: 1_700_000_000,
  addedAt: 1_600_000_000,
  contentRating: 'FSK 12',
  thumb: '/library/metadata/101/thumb/1',
  art: '/library/metadata/101/art/1',
  Genre: [{ tag: 'Sci-Fi' }],
};

const show: PlexMetadata = {
  ratingKey: '200',
  type: 'show',
  title: 'The Expanse',
  year: 2015,
  contentRating: '16',
  thumb: '/library/metadata/200/thumb/2',
  Genre: [{ tag: 'Drama' }],
};

describe('Plex-Einheiten', () => {
  it('wandelt Millisekunden in ganze Sekunden', () => {
    expect(plexMsToSeconds(1_000)).toBe(1);
    expect(plexMsToSeconds(undefined)).toBe(0);
    expect(plexSecondsToMs(2)).toBe(2_000);
  });

  it('wiederverwendet parseFsk und hueFromId', () => {
    expect(parseFsk('FSK 12')).toBe(12);
    expect(mapPlexMovie(movie).hue).toBe(hueFromId('101'));
    expect(mapPlexMovie(movie).fsk).toBe(12);
  });
});

describe('Plex-Mapping', () => {
  it('mappt Filme auf LibraryItem inklusive Resume-Position', () => {
    const item = mapPlexMovie(movie);
    expect(item).toMatchObject({
      id: '101',
      type: 'movie',
      title: 'Arrival',
      year: 2016,
      runtime: 7200,
      pos: 600,
      primaryTag: '/library/metadata/101/thumb/1',
      backdropTag: '/library/metadata/101/art/1',
      genres: ['Sci-Fi'],
    });
    expect(item.cw).toBe(1_700_000_000_000);
    expect(item.added).toBe(1_600_000_000_000);
  });

  it('mappt Serien und Folgen; jfId trägt den ratingKey', () => {
    const series = mapPlexShow(show);
    expect(series.type).toBe('series');
    expect(series.title).toBe('The Expanse');
    const episode = mapPlexEpisode({
      ratingKey: '211',
      type: 'episode',
      title: 'Dulcinea',
      index: 1,
      duration: 2_700_000,
      viewOffset: 90_000,
    });
    expect(episode).toEqual({
      n: 1, title: 'Dulcinea', dur: 2700, watched: false, pos: 90, jfId: '211',
    });
  });

  it('gruppiert Staffeln nach parentIndex', () => {
    const seasons = mapPlexSeasons(
      [{ ratingKey: 's1', type: 'season', index: 1 }],
      {
        s1: [
          { ratingKey: 'e1', type: 'episode', index: 1, parentIndex: 1, title: 'E1', duration: 1000 },
          { ratingKey: 'e2', type: 'episode', index: 2, parentIndex: 1, title: 'E2', duration: 1000 },
        ],
      },
    );
    expect(seasons).toHaveLength(1);
    expect(seasons[0].episodes.map((episode) => episode.jfId)).toEqual(['e1', 'e2']);
  });

  it('projiziert Resume-Episoden auf die Serie', () => {
    const byId = new Map();
    const showItem = overlayPlexResumeEpisode(byId, {
      ratingKey: '211',
      type: 'episode',
      title: 'Dulcinea',
      index: 1,
      parentIndex: 1,
      grandparentRatingKey: '200',
      grandparentTitle: 'The Expanse',
      grandparentThumb: '/show/thumb',
      viewOffset: 120_000,
      duration: 2_700_000,
      lastViewedAt: 1_700_000_100,
    });
    expect(showItem?.id).toBe('200');
    expect(showItem?.title).toBe('The Expanse');
    expect(showItem?.lastPlayed).toEqual({ season: 1, ep: 1 });
    expect(showItem?.seasons?.[0].episodes[0].jfId).toBe('211');
    expect(showItem?.primaryTag).toBe('/show/thumb');
  });
});

describe('Plex-Shelves', () => {
  it('baut dieselben vier Regale und einen deduplizierten Index', () => {
    const built = buildPlexLibrary({
      movies: [movie],
      shows: [show],
      resume: [{
        ratingKey: '211',
        type: 'episode',
        title: 'Dulcinea',
        index: 1,
        parentIndex: 1,
        grandparentRatingKey: '200',
        grandparentTitle: 'The Expanse',
        viewOffset: 120_000,
        duration: 2_700_000,
        lastViewedAt: 1_700_000_100,
      }],
      latest: [movie],
    });
    expect(built.shelves.map((shelf) => shelf.label)).toEqual([
      'Weiterschauen',
      'Zuletzt hinzugefügt',
      'Serien · 1',
      'Filme · 1',
    ]);
    expect(built.items.map((item) => item.id).sort()).toEqual(['101', '200']);
    expect(built.shelves[0].list[0].id).toBe('200');
  });
});
