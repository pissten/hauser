const LIST_PATH = '/api/ambient-photos';
const FILE_PREFIX = '/api/ambient-photos/file/';
const INDEX_PATH = 'local/screensaver/index.json';
const FILE_PATH_PREFIX = 'local/screensaver/';
const PHOTO_NAME_PATTERN = /^[A-Za-z0-9._-]{1,128}\.(jpe?g|png|webp|gif)$/i;
const INDEX_BODY_MAX = 64 * 1024;
const PHOTO_BODY_MAX = 8 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 8_000;

export function ambientPhotosRoute(url) {
  const path = String(url || '/').split('?')[0];
  return path === LIST_PATH || path.startsWith(FILE_PREFIX);
}

export function isSafePhotoName(name) {
  return typeof name === 'string' && PHOTO_NAME_PATTERN.test(name);
}

export function parseScreensaverIndex(payload) {
  const names = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray(payload.photos)
      ? payload.photos
      : [];
  return [...new Set(names.filter(isSafePhotoName))];
}

function jsonResponse(res, status, payload) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

function haUrl(baseUrl, path) {
  const base = String(baseUrl).endsWith('/') ? String(baseUrl) : `${baseUrl}/`;
  return new URL(path.replace(/^\//, ''), base);
}

export function photoFileNameFromUrl(url) {
  const path = String(url || '/').split('?')[0];
  if (!path.startsWith(FILE_PREFIX)) return null;
  let name;
  try {
    name = decodeURIComponent(path.slice(FILE_PREFIX.length));
  } catch {
    return null;
  }
  return isSafePhotoName(name) ? name : null;
}

async function fetchHa(access, path, fetchImpl, { asBuffer = false } = {}) {
  const response = await fetchImpl(haUrl(access.baseUrl, path), {
    headers: { authorization: `Bearer ${access.token}` },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    redirect: 'follow',
  });
  if (!response.ok) return { ok: false, status: response.status };
  if (asBuffer) {
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > PHOTO_BODY_MAX) return { ok: false, status: 413 };
    return {
      ok: true,
      buffer,
      contentType: response.headers.get('content-type') || 'application/octet-stream',
    };
  }
  const text = await response.text();
  if (Buffer.byteLength(text) > INDEX_BODY_MAX) return { ok: false, status: 413 };
  return { ok: true, text };
}

export async function serveAmbientPhotos(req, res, {
  resolveAccess,
  fetchImpl = fetch,
} = {}) {
  const method = req.method || 'GET';
  const path = String(req.url || '/').split('?')[0];

  if (method !== 'GET' && method !== 'HEAD') {
    jsonResponse(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
    return;
  }

  if (path === LIST_PATH) {
    const access = typeof resolveAccess === 'function' ? resolveAccess() : null;
    if (!access) {
      jsonResponse(res, 200, { ok: true, photos: [], source: 'none' });
      return;
    }
    try {
      const result = await fetchHa(access, INDEX_PATH, fetchImpl);
      if (!result.ok) {
        jsonResponse(res, 200, { ok: true, photos: [], source: 'none' });
        return;
      }
      let payload;
      try {
        payload = JSON.parse(result.text);
      } catch {
        jsonResponse(res, 200, { ok: true, photos: [], source: 'none' });
        return;
      }
      const photos = parseScreensaverIndex(payload).map(
        (name) => `${FILE_PREFIX}${encodeURIComponent(name)}`,
      );
      jsonResponse(res, 200, {
        ok: true,
        photos,
        source: photos.length ? 'home_assistant' : 'none',
      });
    } catch {
      jsonResponse(res, 200, { ok: true, photos: [], source: 'none' });
    }
    return;
  }

  const name = photoFileNameFromUrl(path);
  if (!name) {
    jsonResponse(res, 404, { ok: false, code: 'AMBIENT_PHOTO_NOT_FOUND' });
    return;
  }
  const access = typeof resolveAccess === 'function' ? resolveAccess() : null;
  if (!access) {
    jsonResponse(res, 404, { ok: false, code: 'AMBIENT_PHOTO_NOT_FOUND' });
    return;
  }
  try {
    const result = await fetchHa(access, `${FILE_PATH_PREFIX}${name}`, fetchImpl, { asBuffer: true });
    if (!result.ok) {
      jsonResponse(res, result.status === 413 ? 413 : 404, {
        ok: false,
        code: result.status === 413 ? 'AMBIENT_PHOTO_TOO_LARGE' : 'AMBIENT_PHOTO_NOT_FOUND',
      });
      return;
    }
    res.writeHead(method === 'HEAD' ? 200 : 200, {
      'content-type': result.contentType,
      'content-length': result.buffer.length,
      'cache-control': 'public, max-age=300',
    });
    if (method === 'HEAD') {
      res.end();
      return;
    }
    res.end(result.buffer);
  } catch {
    jsonResponse(res, 502, { ok: false, code: 'AMBIENT_PHOTO_UNREACHABLE' });
  }
}
