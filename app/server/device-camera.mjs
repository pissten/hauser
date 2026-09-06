import { timingSafeEqual } from 'node:crypto';

const DEVICE_ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;
const TOKEN_PATTERN = /^[a-zA-Z0-9_-]{16,128}$/;
const PATH_PATTERN = /^\/api\/device-camera\/([a-zA-Z0-9_-]{8,64})(?:\/(frame|still))?$/;
const MAX_JPEG_BYTES = 512 * 1024;
const MJPEG_BOUNDARY = 'hauserdeviceframe';
const STREAM_INTERVAL_MS = 250;
const JPEG_MAGIC = Buffer.from([0xff, 0xd8]);

export function deviceCameraRoute(url) {
  const path = String(url || '/').split('?')[0];
  return PATH_PATTERN.test(path);
}

export function parseDeviceCameraRequest(url) {
  const parsed = new URL(String(url || '/'), 'http://localhost');
  const match = parsed.pathname.match(PATH_PATTERN);
  if (!match || !DEVICE_ID_PATTERN.test(match[1])) return null;
  const token = parsed.searchParams.get('token') ?? '';
  return {
    deviceId: match[1],
    kind: match[2] ?? 'stream',
    token,
  };
}

function tokensMatch(expected, received) {
  if (typeof expected !== 'string' || typeof received !== 'string') return false;
  if (!TOKEN_PATTERN.test(expected) || !TOKEN_PATTERN.test(received)) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(received);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function isJpeg(buffer) {
  return Buffer.isBuffer(buffer) && buffer.length >= 2 && buffer.subarray(0, 2).equals(JPEG_MAGIC);
}

function jsonResponse(res, status, payload) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

function readRequestBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    const onData = (chunk) => {
      size += chunk.length;
      if (size > limit) {
        req.off('data', onData);
        reject(Object.assign(new Error('too large'), { code: 'PAYLOAD_TOO_LARGE' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    };
    req.on('data', onData);
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function createDeviceCameraHub() {
  const devices = new Map();

  return {
    putFrame(deviceId, token, jpeg) {
      if (!DEVICE_ID_PATTERN.test(deviceId) || !TOKEN_PATTERN.test(token) || !isJpeg(jpeg)) {
        return { ok: false, code: 'DEVICE_CAMERA_BAD_FRAME' };
      }
      const current = devices.get(deviceId);
      if (current && !tokensMatch(current.token, token)) {
        return { ok: false, code: 'DEVICE_CAMERA_FORBIDDEN' };
      }
      devices.set(deviceId, { token, jpeg, updatedAt: Date.now() });
      return { ok: true };
    },

    getFrame(deviceId, token) {
      if (!DEVICE_ID_PATTERN.test(deviceId) || !TOKEN_PATTERN.test(token)) {
        return { ok: false, code: 'DEVICE_CAMERA_UNAUTHORIZED' };
      }
      const current = devices.get(deviceId);
      if (!current) return { ok: false, code: 'DEVICE_CAMERA_NO_FRAME' };
      if (!tokensMatch(current.token, token)) {
        return { ok: false, code: 'DEVICE_CAMERA_UNAUTHORIZED' };
      }
      return { ok: true, jpeg: current.jpeg, updatedAt: current.updatedAt };
    },
  };
}

function writeStill(res, jpeg) {
  res.writeHead(200, {
    'content-type': 'image/jpeg',
    'content-length': jpeg.length,
    'cache-control': 'no-store',
  });
  res.end(jpeg);
}

function writeMjpeg(res, hub, deviceId, token) {
  res.writeHead(200, {
    'content-type': `multipart/x-mixed-replace; boundary=${MJPEG_BOUNDARY}`,
    'cache-control': 'no-store',
    connection: 'close',
  });

  let closed = false;
  const tick = () => {
    if (closed) return;
    const frame = hub.getFrame(deviceId, token);
    if (!frame.ok) return;
    try {
      res.write(`--${MJPEG_BOUNDARY}\r\nContent-Type: image/jpeg\r\nContent-Length: ${frame.jpeg.length}\r\n\r\n`);
      res.write(frame.jpeg);
      res.write('\r\n');
    } catch {
      closed = true;
    }
  };

  tick();
  const timer = setInterval(tick, STREAM_INTERVAL_MS);
  const finish = () => {
    if (closed) return;
    closed = true;
    clearInterval(timer);
  };
  res.on('close', finish);
  res.on('error', finish);
}

export async function serveDeviceCamera(req, res, hub, { originAllowed = false } = {}) {
  const parsed = parseDeviceCameraRequest(req.url || '/');
  if (!parsed) {
    jsonResponse(res, 404, { ok: false, code: 'DEVICE_CAMERA_NOT_FOUND' });
    return;
  }

  const method = req.method || 'GET';
  if (parsed.kind === 'frame') {
    if (method !== 'PUT' && method !== 'POST') {
      jsonResponse(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
      return;
    }
    if (!originAllowed) {
      jsonResponse(res, 403, { ok: false, code: 'DEVICE_CAMERA_ORIGIN' });
      return;
    }
    let body;
    try {
      body = await readRequestBody(req, MAX_JPEG_BYTES);
    } catch (error) {
      jsonResponse(res, error?.code === 'PAYLOAD_TOO_LARGE' ? 413 : 400, {
        ok: false,
        code: error?.code === 'PAYLOAD_TOO_LARGE' ? 'DEVICE_CAMERA_TOO_LARGE' : 'DEVICE_CAMERA_BAD_FRAME',
      });
      return;
    }
    const result = hub.putFrame(parsed.deviceId, parsed.token, body);
    if (result.ok) {
      res.writeHead(204, { 'cache-control': 'no-store' });
      res.end();
      return;
    }
    jsonResponse(res, result.code === 'DEVICE_CAMERA_FORBIDDEN' ? 403 : 400, {
      ok: false,
      code: result.code,
    });
    return;
  }

  if (method !== 'GET' && method !== 'HEAD') {
    jsonResponse(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
    return;
  }

  const frame = hub.getFrame(parsed.deviceId, parsed.token);
  if (!frame.ok) {
    jsonResponse(res, frame.code === 'DEVICE_CAMERA_UNAUTHORIZED' ? 401 : 404, {
      ok: false,
      code: frame.code,
    });
    return;
  }
  if (parsed.kind === 'still' || method === 'HEAD') {
    if (method === 'HEAD') {
      res.writeHead(200, {
        'content-type': 'image/jpeg',
        'content-length': frame.jpeg.length,
        'cache-control': 'no-store',
      });
      res.end();
      return;
    }
    writeStill(res, frame.jpeg);
    return;
  }
  writeMjpeg(res, hub, parsed.deviceId, parsed.token);
}
