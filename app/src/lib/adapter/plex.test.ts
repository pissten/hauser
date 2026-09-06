import { describe, expect, it, vi } from 'vitest';
import { PlexAuthError, PlexClient, normalizePlexBaseUrl } from './plex.ts';

type Call = { url: string; init?: RequestInit };

function jsonResponse(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  } as unknown as Response;
}

function mockFetch(responder: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return responder(url, init);
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const BASE = 'http://plex.test:32400';

function authedClient(responder: (url: string, init?: RequestInit) => Response) {
  const { fn, calls } = mockFetch(responder);
  const client = new PlexClient({
    baseUrl: BASE,
    fetchImpl: fn,
    deviceId: 'dev-fixed',
    token: 'tok-123',
    userId: 'user-9',
  });
  return { client, calls };
}

describe('normalizePlexBaseUrl', () => {
  it('akzeptiert http/https ohne Credentials', () => {
    expect(normalizePlexBaseUrl('http://plex.local:32400/')).toBe('http://plex.local:32400');
  });

  it.each(['javascript:alert(1)', 'file:///etc/passwd', 'ftp://plex.local'])(
    'lehnt unsichere URL %s ab',
    (value) => {
      expect(() => normalizePlexBaseUrl(value)).toThrow(/Ungültige Plex-Adresse/);
    },
  );
});

describe('Plex-Auth', () => {
  it('trägt X-Plex-Token nach dem Login', () => {
    const c = new PlexClient({ baseUrl: BASE, deviceId: 'dev-fixed', token: 'tok-123', userId: 'u' });
    expect(c.plexHeaders()['X-Plex-Token']).toBe('tok-123');
    expect(c.plexHeaders()['X-Plex-Client-Identifier']).toBe('dev-fixed');
  });

  it('401 von plex.tv → PlexAuthError, keine Session', async () => {
    const { fn } = mockFetch(() => jsonResponse({}, 401));
    const c = new PlexClient({ baseUrl: BASE, fetchImpl: fn, deviceId: 'dev', token: null, userId: null });
    await expect(c.authenticateByName('x', 'y')).rejects.toBeInstanceOf(PlexAuthError);
    expect(c.hasSession()).toBe(false);
  });

  it('Netzfehler bleibt ein Error, kein Auth-Fehler', async () => {
    const { fn } = mockFetch(() => { throw new Error('offline'); });
    const c = new PlexClient({ baseUrl: BASE, fetchImpl: fn, deviceId: 'dev', token: null, userId: null });
    await expect(c.authenticateByName('x', 'y')).rejects.toThrow('offline');
    expect(c.hasSession()).toBe(false);
  });

  it('persistiert Token + User-Id aus plex.tv', async () => {
    const { fn, calls } = mockFetch(() => jsonResponse({
      user: { authToken: 'new-token', uuid: 'u-42', username: 'sam' },
    }));
    const c = new PlexClient({ baseUrl: BASE, fetchImpl: fn, deviceId: 'dev', token: null, userId: null });
    const session = await c.authenticateByName('sam', 'geheim', { persist: false });
    expect(session).toMatchObject({ accessToken: 'new-token', userId: 'u-42' });
    expect(c.hasSession()).toBe(true);
    expect(calls[0].url).toBe('https://plex.tv/users/sign_in.json');
    expect(calls[0].init?.method).toBe('POST');
  });
});

describe('Plex-Browse', () => {
  it('liest Metadata aus MediaContainer und sendet den Token-Header', async () => {
    const { client, calls } = authedClient(() => jsonResponse({
      MediaContainer: { Metadata: [{ ratingKey: '1', type: 'movie' }] },
    }));
    const movies = await client.movies();
    expect(movies).toHaveLength(1);
    expect(calls[0].url).toBe(`${BASE}/library/sections/all/all?type=1`);
    expect((calls[0].init?.headers as Record<string, string>)['X-Plex-Token']).toBe('tok-123');
  });

  it('imageUrl enthält den Token (PMS braucht ihn, anders als Jellyfin)', () => {
    const { client } = authedClient(() => jsonResponse({}));
    const url = client.imageUrl('101', { tag: '/library/metadata/101/thumb/1', maxWidth: 300 });
    expect(url).toContain(`${BASE}/library/metadata/101/thumb/1?`);
    expect(url).toContain('X-Plex-Token=tok-123');
    expect(url).toContain('width=300');
  });

  it('streamUrl ist HLS mit Token und ratingKey-Pfad', () => {
    const { client } = authedClient(() => jsonResponse({}));
    const url = client.streamUrl('101');
    expect(url).toContain(`${BASE}/video/:/transcode/universal/start.m3u8?`);
    expect(url).toContain('path=%2Flibrary%2Fmetadata%2F101');
    expect(url).toContain('protocol=hls');
    expect(url).toContain('X-Plex-Token=tok-123');
  });
});

describe('Plex-Login über Hauser', () => {
  it('im Proxy-Modus geht das Login über den Hauser-Server, nicht plex.tv', async () => {
    const { fn, calls } = mockFetch(() => jsonResponse({
      accessToken: 'haus-token', userId: 'u-1', username: 'sam',
    }));
    const c = new PlexClient({
      baseUrl: BASE,
      fetchImpl: fn,
      deviceId: 'dev',
      token: null,
      userId: null,
      proxyBase: '/api/plex/proxy',
    });
    const session = await c.authenticateByName('sam', 'geheim', { persist: false });
    expect(session.accessToken).toBe('haus-token');
    expect(calls[0].url).toBe('/api/setup/plex/signin');
    expect(JSON.parse(String(calls[0].init?.body))).toMatchObject({
      url: BASE, username: 'sam', clientIdentifier: 'dev',
    });
  });
});
