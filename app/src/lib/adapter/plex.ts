/* ============================================
   PlexClient — REST-Adapter für die lokale Plex Media Server, analog
   jellyfin.ts. Die Oberfläche bleibt dieselbe Library/Player-UI; diese Schicht
   spricht PMS (und plex.tv nur fürs Login) und liefert rohe Metadaten.
   Mapping liegt in plex-map.ts / plex-shelves.ts.

   Browser-JSON und HLS laufen über den Hauser-Proxy (`/api/plex/proxy`), weil
   PMS in der Regel kein CORS schickt. Poster gehen direkt an den PMS
   (Token in der URL, wie bei Plex-Web — <img> braucht kein CORS).
   ============================================ */

import { sharedStorage } from '../state/shared-config.ts';
import type { PlexMediaContainer, PlexMetadata } from './plex-map.ts';

const PRODUCT_NAME = 'Hauser';
const DEVICE_NAME = 'WallTablet';
const DEVICE_KEY = 'hmi:plex-client';
const TOKEN_KEY = 'hmi:plex-token';
const USER_KEY = 'hmi:plex-user';
const URL_KEY = 'hmi:plex-url';
const PLEX_TV_SIGN_IN = 'https://plex.tv/users/sign_in.json';

export class PlexAuthError extends Error {
  constructor(message = 'Plex-Authentifizierung fehlgeschlagen') {
    super(message);
    this.name = 'PlexAuthError';
  }
}

export interface PlexSession {
  accessToken: string;
  userId: string;
  username?: string;
}

export interface PlexImageQuery {
  type?: 'Primary' | 'Backdrop' | 'Logo' | 'Thumb';
  tag?: string;
  maxWidth?: number;
}

export interface PlexClientOptions {
  /** Basis-URL des lokalen PMS, z. B. `http://plex.local:32400`. */
  baseUrl: string;
  version?: string;
  fetchImpl?: typeof fetch;
  deviceId?: string;
  token?: string | null;
  userId?: string | null;
  /** Same-origin Proxy-Präfix; in Tests weglassen (direkter PMS). */
  proxyBase?: string | null;
}

export class PlexClient {
  #pms: string;
  #version: string;
  #fetch: typeof fetch;
  #deviceId: string;
  #token: string | null;
  #userId: string | null;
  #proxyBase: string | null;
  #onAuth: (() => void) | null = null;

  constructor(opts: PlexClientOptions) {
    this.#pms = normalizePlexBaseUrl(opts.baseUrl);
    this.#version = opts.version ?? '0.7.0';
    this.#fetch = opts.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.#deviceId = opts.deviceId ?? ensureDeviceId();
    this.#token = opts.token !== undefined ? opts.token : readLS(TOKEN_KEY);
    this.#userId = opts.userId !== undefined ? opts.userId : readLS(USER_KEY);
    this.#proxyBase = opts.proxyBase ?? null;
  }

  get deviceId(): string {
    return this.#deviceId;
  }

  get userId(): string | null {
    return this.#userId;
  }

  get baseUrl(): string {
    return this.#pms;
  }

  hasSession(): boolean {
    return !!this.#token && !!this.#userId;
  }

  plexHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Plex-Product': PRODUCT_NAME,
      'X-Plex-Client-Identifier': this.#deviceId,
      'X-Plex-Version': this.#version,
      'X-Plex-Platform': 'Web',
      'X-Plex-Device': DEVICE_NAME,
      'X-Plex-Device-Name': DEVICE_NAME,
    };
    if (this.#token) headers['X-Plex-Token'] = this.#token;
    if (this.#proxyBase) headers['X-Plex-Base'] = this.#pms;
    return headers;
  }

  onAuthError(cb: () => void): void {
    this.#onAuth = cb;
  }

  /** plex.tv-Login, danach Prüfung gegen den lokalen PMS. Im Setup
      `persist: false`, analog Jellyfin. */
  async authenticateByName(
    username: string,
    password: string,
    options: { persist?: boolean } = {},
  ): Promise<PlexSession> {
    const session = this.#proxyBase
      ? await this.#signInViaHauser(username, password)
      : await this.#signInDirect(username, password);
    this.#token = session.accessToken;
    this.#userId = session.userId;
    if (options.persist !== false) {
      sharedStorage.setItem(TOKEN_KEY, this.#token);
      sharedStorage.setItem(USER_KEY, this.#userId);
    }
    return session;
  }

  async logout(): Promise<void> {
    this.#clearSession();
  }

  async identity(): Promise<PlexMediaContainer> {
    return this.#get<PlexMediaContainer>('/identity');
  }

  async resume(limit = 12): Promise<PlexMetadata[]> {
    const items = metadataOf(await this.#get<PlexMediaContainer>(`/library/onDeck?${qs({ 'X-Plex-Container-Size': limit })}`));
    return items.slice(0, limit);
  }

  async latest(limit = 16): Promise<PlexMetadata[]> {
    const items = metadataOf(await this.#get<PlexMediaContainer>(`/library/recentlyAdded?${qs({ 'X-Plex-Container-Size': limit })}`));
    return items.slice(0, limit);
  }

  async movies(): Promise<PlexMetadata[]> {
    return metadataOf(await this.#get<PlexMediaContainer>('/library/sections/all/all?type=1'));
  }

  async shows(): Promise<PlexMetadata[]> {
    return metadataOf(await this.#get<PlexMediaContainer>('/library/sections/all/all?type=2'));
  }

  async children(ratingKey: string): Promise<PlexMetadata[]> {
    return metadataOf(await this.#get<PlexMediaContainer>(`/library/metadata/${encodeURIComponent(ratingKey)}/children`));
  }

  async seasons(showId: string): Promise<PlexMetadata[]> {
    return (await this.children(showId)).filter((item) => item.type === 'season');
  }

  async episodes(seasonId: string): Promise<PlexMetadata[]> {
    return (await this.children(seasonId)).filter((item) => item.type === 'episode');
  }

  /** Poster/Art: direkte PMS-URL mit Token (kein JS-Roundtrip, analog Plex-Web). */
  imageUrl(itemId: string, opts: PlexImageQuery = {}): string {
    const type = opts.type ?? 'Primary';
    const path = opts.tag?.startsWith('/')
      ? opts.tag
      : `/library/metadata/${encodeURIComponent(itemId)}/${type === 'Backdrop' ? 'art' : 'thumb'}`;
    const q = qs({
      'X-Plex-Token': this.#token ?? '',
      width: opts.maxWidth,
    });
    return `${this.#pms}${path}${q ? `?${q}` : ''}`;
  }

  /** HLS über den Proxy (Browser) bzw. direkt am PMS (Tests). Token in der
      Query, weil <video>/hls.js keinen Authorization-Header mitschickt. */
  streamUrl(itemId: string): string {
    const q = qs({
      path: `/library/metadata/${itemId}`,
      protocol: 'hls',
      fastSeek: 1,
      directPlay: 0,
      directStream: 1,
      subtitleSize: 100,
      audioBoost: 100,
      location: 'lan',
      session: this.#deviceId,
      mediaIndex: 0,
      partIndex: 0,
      'X-Plex-Platform': 'Web',
      'X-Plex-Client-Identifier': this.#deviceId,
      'X-Plex-Product': PRODUCT_NAME,
      'X-Plex-Token': this.#token ?? '',
    });
    const path = `/video/:/transcode/universal/start.m3u8?${q}`;
    return this.#proxyBase ? `${this.#proxyBase}${path}` : `${this.#pms}${path}`;
  }

  reportStart(itemId: string, posSeconds: number, durationSeconds = 0): void {
    this.#timeline(itemId, 'playing', posSeconds, durationSeconds);
  }

  reportProgress(itemId: string, posSeconds: number, isPaused: boolean, durationSeconds = 0): void {
    this.#timeline(itemId, isPaused ? 'paused' : 'playing', posSeconds, durationSeconds);
  }

  reportStopped(itemId: string, posSeconds: number, durationSeconds = 0): void {
    this.#timeline(itemId, 'stopped', posSeconds, durationSeconds);
  }

  async #signInViaHauser(username: string, password: string): Promise<PlexSession> {
    const res = await this.#fetch('/api/setup/plex/signin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: this.#pms,
        username,
        password,
        clientIdentifier: this.#deviceId,
      }),
    });
    if (res.status === 401 || res.status === 403) throw new PlexAuthError('Benutzername oder Passwort falsch');
    if (!res.ok) throw new Error(`Plex-Login fehlgeschlagen: ${res.status}`);
    const data = (await res.json()) as { accessToken?: string; userId?: string; username?: string };
    if (!data.accessToken || !data.userId) throw new Error('Plex-Login ohne Token');
    return { accessToken: data.accessToken, userId: data.userId, username: data.username };
  }

  async #signInDirect(username: string, password: string): Promise<PlexSession> {
    let res: Response;
    try {
      res = await this.#fetch(PLEX_TV_SIGN_IN, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
          'X-Plex-Product': PRODUCT_NAME,
          'X-Plex-Client-Identifier': this.#deviceId,
          'X-Plex-Version': this.#version,
          'X-Plex-Platform': 'Web',
          'X-Plex-Device': DEVICE_NAME,
        },
        body: new URLSearchParams({
          'user[login]': username,
          'user[password]': password,
        }).toString(),
      });
    } catch (error) {
      throw error instanceof Error ? error : new Error('Plex.tv nicht erreichbar');
    }
    if (res.status === 401 || res.status === 403) throw new PlexAuthError('Benutzername oder Passwort falsch');
    if (!res.ok) throw new Error(`Plex-Login fehlgeschlagen: ${res.status}`);
    const data = (await res.json()) as { user?: { authToken?: string; uuid?: string; username?: string; email?: string } };
    const token = data.user?.authToken;
    const userId = data.user?.uuid || data.user?.username || data.user?.email;
    if (!token || !userId) throw new Error('Plex-Login ohne Token');
    return { accessToken: token, userId, username: data.user?.username };
  }

  #timeline(itemId: string, state: 'playing' | 'paused' | 'stopped', posSeconds: number, durationSeconds: number): void {
    const q = qs({
      ratingKey: itemId,
      key: `/library/metadata/${itemId}`,
      state,
      time: plexSecondsToMsLocal(posSeconds),
      duration: plexSecondsToMsLocal(durationSeconds),
    });
    void this.#fetch(this.#url('/:/timeline?' + q), {
      headers: this.plexHeaders(),
    }).catch(() => {});
  }

  async #get<T>(path: string): Promise<T> {
    const res = await this.#fetch(this.#url(path), { headers: this.plexHeaders() });
    if (res.status === 401 || res.status === 403) {
      this.#clearSession();
      this.#onAuth?.();
      throw new PlexAuthError('Plex-Session abgelaufen');
    }
    if (!res.ok) throw new Error(`Plex ${path}: HTTP ${res.status}`);
    return (await res.json()) as T;
  }

  #url(path: string): string {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return this.#proxyBase ? `${this.#proxyBase}${normalized}` : `${this.#pms}${normalized}`;
  }

  #clearSession(): void {
    this.#token = null;
    this.#userId = null;
    sharedStorage.removeItem(TOKEN_KEY);
    sharedStorage.removeItem(USER_KEY);
  }
}

export function normalizePlexBaseUrl(value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new Error('Ungültige Plex-Adresse');
  }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error('Ungültige Plex-Adresse');
  }
  return parsed.toString().replace(/\/$/, '');
}

function metadataOf(container: PlexMediaContainer): PlexMetadata[] {
  return container.MediaContainer?.Metadata ?? [];
}

function plexSecondsToMsLocal(seconds: number): number {
  return Math.max(0, Math.round(seconds)) * 1000;
}

function readLS(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLS(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Quota/kein DOM */
  }
}

function ensureDeviceId(): string {
  const existing = readLS(DEVICE_KEY);
  if (existing) return existing;
  const id = randomUuid();
  writeLS(DEVICE_KEY, id);
  return id;
}

function randomUuid(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) p.set(k, String(v));
  }
  return p.toString();
}

export const PLEX_URL_KEY = URL_KEY;
export const PLEX_PROVIDER_KEY = 'hmi:library-provider';

export const PLEX_URL_DEFAULT: string =
  (import.meta.env?.VITE_PLEX_URL as string | undefined) ?? 'http://plex.local:32400';

export const PLEX_URL: string = (() => {
  try {
    return normalizePlexBaseUrl(readLS(URL_KEY) ?? PLEX_URL_DEFAULT);
  } catch {
    return PLEX_URL_DEFAULT;
  }
})();

const useProxy = typeof window !== 'undefined' && import.meta.env?.MODE !== 'test';

export const plex = new PlexClient({
  baseUrl: PLEX_URL,
  proxyBase: useProxy ? '/api/plex/proxy' : null,
});

if (typeof window !== 'undefined') {
  const w = window as unknown as { __hmi?: Record<string, unknown> };
  w.__hmi = { ...(w.__hmi ?? {}), plex };
}
