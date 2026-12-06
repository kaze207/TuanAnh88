// Gọi REST API của backend. Frontend KHÔNG kết nối cơ sở dữ liệu trực tiếp.
import { API_BASE } from './config.js';

export class ApiError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let csrfToken = null;
let csrfPromise = null;

async function getCsrfToken(force = false) {
  if (csrfToken && !force) return csrfToken;
  if (!csrfPromise || force) {
    csrfPromise = fetch(`${API_BASE}/api/auth/csrf`, { credentials: 'include', headers: { Accept: 'application/json' } })
      .then((r) => r.json())
      .then((j) => {
        csrfToken = j.data.csrfToken;
        return csrfToken;
      })
      .finally(() => { csrfPromise = null; });
  }
  return csrfPromise;
}

function buildUrl(path, query) {
  const url = new URL(`${API_BASE}/api${path}`, window.location.origin);
  if (query) {
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
    });
  }
  return url.toString();
}

export async function api(path, { method = 'GET', body, query, form, retry = true } = {}) {
  const headers = { Accept: 'application/json' };
  const options = { method, headers, credentials: 'include' };
  if (form) {
    options.body = form;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  if (method !== 'GET') headers['X-CSRF-Token'] = await getCsrfToken();

  let response;
  try {
    response = await fetch(buildUrl(path, query), options);
  } catch (err) {
    throw new ApiError(0, 'Không kết nối được máy chủ. Hãy kiểm tra mạng hoặc máy chủ backend đã chạy chưa.', 'NETWORK');
  }
  let json;
  try {
    json = await response.json();
  } catch (err) {
    json = null;
  }
  if (!response.ok || !json || json.success === false) {
    const e = (json && json.error) || {};
    if (e.code === 'CSRF_INVALID' && retry) {
      await getCsrfToken(true);
      return api(path, { method, body, query, form, retry: false });
    }
    throw new ApiError(response.status, e.message || `Lỗi ${response.status}`, e.code, e.details);
  }
  return json.data;
}

export const get = (path, query) => api(path, { query });
export const post = (path, body) => api(path, { method: 'POST', body: body || {} });
export const put = (path, body) => api(path, { method: 'PUT', body: body || {} });
export const patch = (path, body) => api(path, { method: 'PATCH', body: body || {} });
export const del = (path) => api(path, { method: 'DELETE' });
export const upload = (path, form, method = 'POST') => api(path, { method, form });
