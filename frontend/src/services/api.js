function resolveApiBase() {
  const raw = (import.meta.env.VITE_API_BASE_URL || '/api').trim().replace(/\/$/, '');
  if (!raw) return '/api';
  // Ignore stale local-dev Flask URL when served behind the unified Node server/proxy.
  if (
    /^https?:\/\/(localhost|127\.0\.0\.1):5000(\/|$)/i.test(raw) &&
    typeof window !== 'undefined' &&
    window.location.port !== '5000'
  ) {
    return '/api';
  }
  return raw;
}

const BASE = resolveApiBase();

let tokenProvider = () => null;
let onUnauthorized = () => {};

/** Injected by AuthContext so every request carries the Supabase access token. */
export function setTokenProvider(fn) {
  tokenProvider = fn;
}

/** Called on 401 so AuthContext can refresh or sign the user out. */
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

export class ApiError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function request(path, { method = 'GET', body, params, headers = {}, raw = false } = {}) {
  let url = `${BASE}${path}`;
  if (params) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.append(k, String(v));
    });
    const s = qs.toString();
    if (s) url += (url.includes('?') ? '&' : '?') + s;
  }

  const token = tokenProvider();
  const finalHeaders = { ...headers };
  if (body && !(body instanceof FormData)) {
    finalHeaders['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  if (token) finalHeaders.Authorization = `Bearer ${token}`;

  const canRetry = method === 'GET' || path === '/health';
  let res;
  for (let attempt = 0; attempt < (canRetry ? 2 : 1); attempt += 1) {
    try {
      res = await fetch(url, {
        method,
        body,
        headers: finalHeaders,
        credentials: 'same-origin',
      });
      const contentType = res.headers.get('content-type') || '';
      const isWarmupHtml = !raw && contentType.includes('text/html');
      if ((res.status >= 502 && res.status <= 504) || isWarmupHtml) {
        if (attempt === 0 && canRetry) {
          await sleep(600);
          continue;
        }
      }
      break;
    } catch {
      if (attempt === 0 && canRetry) {
        await sleep(600);
        continue;
      }
      throw new ApiError(
        'Could not reach the server. Please refresh or try again in a moment.',
        0,
        'network_error'
      );
    }
  }

  if (raw) return res;

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok || (text && data === null)) {
    if (res.status === 401) {
      onUnauthorized();
    }
    const err = data && data.error ? data.error : {};
    throw new ApiError(
      err.message || (res.status >= 500 || data === null ? 'Server is warming up. Please try again in a moment.' : `Request failed (${res.status})`),
      res.status || 503,
      err.code || 'error',
      err.details
    );
  }

  return data && data.data !== undefined ? data.data : data;
}

export const api = {
  get: (path, params) => request(path, { method: 'GET', params }),
  post: (path, body, params) => request(path, { method: 'POST', body, params }),
  put: (path, body, params) => request(path, { method: 'PUT', body, params }),
  patch: (path, body, params) => request(path, { method: 'PATCH', body, params }),
  del: (path, params) => request(path, { method: 'DELETE', params }),

  /** Upload a file via multipart/form-data. */
  upload: (path, file, extra = {}) => {
    const fd = new FormData();
    fd.append('file', file);
    Object.entries(extra).forEach(([k, v]) => fd.append(k, v));
    return request(path, { method: 'POST', body: fd });
  },

  /** Backend health/config check used to show clear setup messages. */
  health: () => request('/health'),

  /** Full response (including meta) when pagination info is needed. */
  getWithMeta: (path, params) => request(path, { method: 'GET', params, raw: false }),
};

export default api;
