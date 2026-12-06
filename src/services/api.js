// All server calls go through here.
// Security: the access token lives ONLY in memory (a script injected into the page cannot read localStorage).
// The long-lived refresh token is an httpOnly cookie that JavaScript can never read; it renews the access token silently.
const BASE = `${import.meta.env.VITE_API_URL || ''}/api`;
let accessToken = '';
export const tokenStore = { get: () => accessToken, set: (t) => { accessToken = t; }, clear: () => { accessToken = ''; } };
const XHR = { 'X-Requested-With': 'crms' };

let refreshing = null;
export function refreshSession() {
  if (!refreshing) {
    refreshing = fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include', headers: XHR })
      .then(async (r) => { if (!r.ok) throw new Error('Session expired'); const j = await r.json(); tokenStore.set(j.token); return j; })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}
async function send(method, url, body, auth) {
  return fetch(BASE + url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json', ...(auth && accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
}
async function request(method, url, body, { auth = true } = {}) {
  let res;
  try { res = await send(method, url, body, auth); } catch { throw new Error('Cannot reach the server. Is the API running?'); }
  if (res.status === 401 && auth) { // access token expired -> renew once and retry
    try { await refreshSession(); res = await send(method, url, body, auth); } catch { window.dispatchEvent(new Event('auth:logout')); throw new Error('Session expired, please login again'); }
  }
  if (res.status === 304) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Request failed (${res.status})`);
  return data;
}
export const api = {
  get: (u) => request('GET', u), post: (u, b) => request('POST', u, b || {}), put: (u, b) => request('PUT', u, b || {}), del: (u) => request('DELETE', u),
  blob: async (u) => { let r = await send('GET', u, null, true); if (r.status === 401) { await refreshSession(); r = await send('GET', u, null, true); } if (!r.ok) throw new Error('Could not download file'); return r.blob(); },
  publicPost: (u, b) => request('POST', u, b, { auth: false }),
  logout: () => fetch(`${BASE}/auth/logout`, { method: 'POST', credentials: 'include', headers: XHR }).catch(() => {}),
};
