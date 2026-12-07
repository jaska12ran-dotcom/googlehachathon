const BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api').replace(/\/$/, '');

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

  let res;
  try {
    res = await fetch(url, { method, body, headers: finalHeaders });
  } catch {
    throw new ApiError(
      'Could not reach the server. Check that the backend is running and VITE_API_BASE_URL is correct.',
      0,
      'network_error'
    );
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

  if (!res.ok) {
    if (res.status === 401) {
      onUnauthorized();
    }
    const err = data && data.error ? data.error : {};
    throw new ApiError(
      err.message || `Request failed (${res.status})`,
      res.status,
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
