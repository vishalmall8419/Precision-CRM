import { AuditLog } from '../models/index.js';
import { env } from '../config/env.js';

// ---- NoSQL-injection / oversized-input guard: no "$operators", no dotted keys, bounded strings and depth ----
const SKIP_LEN = new Set(['data']); // base64 uploads
function scan(v, key, depth = 0) {
  if (depth > 8) return 'too deep';
  if (typeof v === 'string') return v.length > 5000 && !SKIP_LEN.has(key) ? 'text too long' : null;
  if (Array.isArray(v)) { if (v.length > 5000) return 'too many rows'; for (const x of v) { const e = scan(x, key, depth + 1); if (e) return e; } return null; }
  if (v && typeof v === 'object') { for (const k of Object.keys(v)) { if (k.startsWith('$') || k.includes('.') || k === '__proto__' || k === 'constructor') return `illegal key "${k}"`; const e = scan(v[k], k, depth + 1); if (e) return e; } }
  return null;
}
export const sanitize = (req, res, next) => {
  const bad = scan(req.body, '') || scan(req.query, '') || scan(req.params, '');
  if (bad) return res.status(400).json({ message: `Invalid input (${bad})` });
  next();
};

// ---- cookies (no extra package) ----
export const getCookie = (req, name) => { const m = (req.headers.cookie || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${name}=`)); return m ? decodeURIComponent(m.slice(name.length + 1)) : ''; };
const base = { httpOnly: true, sameSite: env.nodeEnv === 'production' ? 'None' : 'Lax', secure: env.nodeEnv === 'production', path: '/api/auth' };
export const setRefreshCookie = (res, token) => res.cookie('crms_rt', token, { ...base, maxAge: 7 * 24 * 3600 * 1000 });
export const clearRefreshCookie = (res) => res.clearCookie('crms_rt', base);
// CSRF defence for cookie-based endpoints: browsers cannot add this header cross-site without a CORS preflight.
export const requireXhr = (req, res, next) => (req.headers['x-requested-with'] === 'crms' ? next() : res.status(403).json({ message: 'Blocked' }));

// ---- audit trail of every change and every login ----
export const audit = (req, note, extra = {}) => AuditLog.create({ userId: req.user ? String(req.user._id) : extra.userId, name: req.user?.name || extra.name, role: req.user?.role, ip: req.ip, method: req.method, path: req.originalUrl.split('?')[0], note, status: extra.status }).catch(() => {});
export const auditMutations = (req, res, next) => {
  if (req.method === 'GET' || req.method === 'OPTIONS') return next();
  const t = Date.now();
  res.on('finish', () => { AuditLog.create({ userId: req.user ? String(req.user._id) : undefined, name: req.user?.name, role: req.user?.role, ip: req.ip, method: req.method, path: req.originalUrl.split('?')[0], status: res.statusCode, ms: Date.now() - t }).catch(() => {}); });
  next();
};
