// Minimal Google Sheets REST client using a Service Account (no extra SDK).
import fs from 'fs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';

const cfg = env.sheets;
let cache = { token: '', exp: 0 };

export function credentials() {
  if (cfg.file && fs.existsSync(cfg.file)) { const j = JSON.parse(fs.readFileSync(cfg.file, 'utf8')); return { email: j.client_email, key: j.private_key }; }
  return { email: cfg.email, key: cfg.key };
}
export const isConfigured = () => { const c = credentials(); return !!(cfg.id && c.email && c.key); };

async function token() {
  if (cache.token && Date.now() < cache.exp - 60000) return cache.token;
  const { email, key } = credentials(); const now = Math.floor(Date.now() / 1000);
  const assertion = jwt.sign({ iss: email, scope: 'https://www.googleapis.com/auth/spreadsheets', aud: cfg.tokenUrl, iat: now, exp: now + 3600 }, key, { algorithm: 'RS256' });
  const res = await fetch(cfg.tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Google auth failed: ${j.error_description || j.error || res.status}`);
  cache = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return cache.token;
}
async function call(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${cfg.apiBase}/v4/spreadsheets/${cfg.id}${path}`, { method, headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error?.message || `Google Sheets error ${res.status}`);
  return j;
}
const q = (tab) => `'${tab.replace(/'/g, "''")}'`;

export const sheetsApi = {
  async listTabs() { const j = await call('?fields=sheets.properties(sheetId,title)'); return (j.sheets || []).map((s) => ({ id: s.properties.sheetId, title: s.properties.title })); },
  // Creates missing tabs, with a bold frozen header row.
  async ensureTabs(tabs) {
    const have = await this.listTabs(); const missing = tabs.filter((t) => !have.some((h) => h.title === t));
    if (!missing.length) return;
    await call(':batchUpdate', { method: 'POST', body: { requests: missing.map((title) => ({ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } })) } });
    const fresh = await this.listTabs();
    const fmt = missing.map((t) => fresh.find((f) => f.title === t)).filter(Boolean).map((s) => ({ repeatCell: { range: { sheetId: s.id, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true }, backgroundColor: { red: 0.95, green: 0.95, blue: 0.95 } } }, fields: 'userEnteredFormat(textFormat,backgroundColor)' } }));
    if (fmt.length) await call(':batchUpdate', { method: 'POST', body: { requests: fmt } });
  },
  // Dates typed by users arrive as serial numbers with UNFORMATTED_VALUE; the sync code converts them.
  async read(tabs) {
    const qs = tabs.map((t) => `ranges=${encodeURIComponent(q(t))}`).join('&');
    const j = await call(`/values:batchGet?${qs}&valueRenderOption=UNFORMATTED_VALUE`);
    return Object.fromEntries(tabs.map((t, i) => [t, j.valueRanges?.[i]?.values || []]));
  },
  // Writes new content first, then clears leftover rows below it (so the sheet is never momentarily empty).
  async write(map, oldLengths = {}) {
    const entries = Object.entries(map);
    if (!entries.length) return;
    await call('/values:batchUpdate', { method: 'POST', body: { valueInputOption: 'RAW', data: entries.map(([t, rows]) => ({ range: `${q(t)}!A1`, values: rows })) } });
    const clears = entries.map(([t, rows]) => `${q(t)}!A${rows.length + 1}:Z${Math.max(oldLengths[t] || 0, rows.length) + 5}`);
    await call('/values:batchClear', { method: 'POST', body: { ranges: clears } });
  },
};
