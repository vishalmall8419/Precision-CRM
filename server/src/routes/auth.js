import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { User, AuditLog } from '../models/index.js';
import { signToken, requireAuth, ANY_ROLE } from '../middleware/auth.js';
import { wrap, HttpError } from '../middleware/error.js';
import { sendMail } from '../config/mailer.js';
import { resetEmail } from '../services/emailTemplates.js';
import { env } from '../config/env.js';
import { getCookie, setRefreshCookie, clearRefreshCookie, requireXhr, audit, auditMutations } from '../middleware/security.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 40, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts, try again later' } });
const pub = (u) => ({ id: String(u._id), name: u.name, email: u.email, role: u.role });
const sha = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
// >= 10 chars with upper, lower and a digit
export const strong = (p) => typeof p === 'string' && p.length >= 10 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p);
const POLICY = 'Password must be 10+ characters with upper-case, lower-case and a number';
const MAX_FAILS = 5, LOCK_MS = 15 * 60 * 1000;
const DUMMY = bcrypt.hashSync('not-a-real-password', 10); // keeps timing equal when the email does not exist

async function issueSession(req, res, user) {
  const raw = crypto.randomBytes(48).toString('hex');
  const u = await User.findById(user._id).select('+refreshTokens');
  u.refreshTokens = [...(u.refreshTokens || []).filter((t) => t.exp > new Date()), { hash: sha(raw), exp: new Date(Date.now() + 7 * 864e5), ua: String(req.headers['user-agent'] || '').slice(0, 120) }].slice(-5);
  await u.save();
  setRefreshCookie(res, raw);
  return { token: signToken(u), user: pub(u) };
}

r.post('/login', limiter, wrap(async (req, res) => {
  const { email, password } = req.body || {};
  const user = await User.findOne({ email: String(email || '').toLowerCase() }).select('+passwordHash');
  if (user?.lockUntil && user.lockUntil > new Date()) { audit(req, 'login blocked (locked)', { name: user.email, status: 423 }); throw new HttpError(423, 'Account locked for 15 minutes after too many wrong passwords'); }
  const ok = await bcrypt.compare(String(password || ''), user?.passwordHash || DUMMY);
  if (!user || !user.active || !ok) {
    if (user) { user.failedLogins = (user.failedLogins || 0) + 1; if (user.failedLogins >= MAX_FAILS) { user.lockUntil = new Date(Date.now() + LOCK_MS); user.failedLogins = 0; } await user.save(); }
    audit(req, 'login failed', { name: String(email || '').slice(0, 80), status: 401 });
    throw new HttpError(401, 'Invalid email or password');
  }
  user.failedLogins = 0; user.lockUntil = undefined; await user.save();
  req.user = user; audit(req, 'login ok');
  res.json(await issueSession(req, res, user));
}));
// Silent session renewal: needs the httpOnly cookie + custom header. Refresh tokens rotate on every use.
r.post('/refresh', requireXhr, wrap(async (req, res) => {
  const raw = getCookie(req, 'crms_rt'); if (!raw) throw new HttpError(401, 'No session');
  const h = sha(raw);
  const user = await User.findOne({ 'refreshTokens.hash': h }).select('+refreshTokens');
  const tok = user?.refreshTokens.find((t) => t.hash === h);
  if (!user || !user.active || !tok || tok.exp < new Date()) { clearRefreshCookie(res); throw new HttpError(401, 'Session expired'); }
  user.refreshTokens = user.refreshTokens.filter((t) => t.hash !== h); await user.save();
  res.json(await issueSession(req, res, user));
}));
r.post('/logout', requireXhr, wrap(async (req, res) => {
  const raw = getCookie(req, 'crms_rt');
  if (raw) await User.updateOne({ 'refreshTokens.hash': sha(raw) }, { $pull: { refreshTokens: { hash: sha(raw) } } });
  clearRefreshCookie(res); res.json({ ok: true });
}));
r.post('/logout-all', requireAuth, auditMutations, wrap(async (req, res) => { await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 }, $set: { refreshTokens: [] } }); clearRefreshCookie(res); res.json({ ok: true }); }));
r.get('/me', requireAuth, (req, res) => res.json({ user: pub(req.user) }));

// Forgot password: always answers OK (does not reveal whether the email exists).
r.post('/forgot', limiter, wrap(async (req, res) => {
  const user = await User.findOne({ email: String(req.body?.email || '').toLowerCase() });
  if (user && user.active) {
    const token = crypto.randomBytes(32).toString('hex');
    user.resetTokenHash = sha(token); user.resetExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    await sendMail({ to: user.email, ...resetEmail({ name: user.name, link: `${env.clientUrl.split(',')[0]}/reset-password?token=${token}` }) });
  }
  res.json({ message: 'If that email exists, a reset link has been sent.' });
}));
r.post('/reset', limiter, wrap(async (req, res) => {
  const { token, password } = req.body || {};
  if (!strong(password)) throw new HttpError(400, POLICY);
  const user = await User.findOne({ resetTokenHash: sha(token), resetExpires: { $gt: new Date() } }).select('+passwordHash +resetTokenHash +resetExpires +refreshTokens');
  if (!user) throw new HttpError(400, 'Reset link is invalid or expired');
  user.passwordHash = await bcrypt.hash(password, 12); user.resetTokenHash = undefined; user.resetExpires = undefined;
  user.tokenVersion = (user.tokenVersion || 0) + 1; user.refreshTokens = []; user.failedLogins = 0; user.lockUntil = undefined; // log out everywhere
  await user.save();
  res.json({ message: 'Password updated. You can login now.' });
}));
r.post('/change-password', requireAuth, auditMutations, wrap(async (req, res) => {
  const { current, password } = req.body || {};
  const user = await User.findById(req.user._id).select('+passwordHash +refreshTokens');
  if (!(await bcrypt.compare(String(current || ''), user.passwordHash))) throw new HttpError(400, 'Current password is wrong');
  if (!strong(password)) throw new HttpError(400, POLICY);
  user.passwordHash = await bcrypt.hash(password, 12); user.tokenVersion = (user.tokenVersion || 0) + 1; user.refreshTokens = []; await user.save();
  clearRefreshCookie(res); res.json({ message: 'Password changed. Please login again.' });
}));
// Both roles can manage users (identical rights).
r.get('/users', requireAuth, ANY_ROLE, wrap(async (req, res) => res.json((await User.find().sort('name')).map(pub))));
r.post('/users', requireAuth, ANY_ROLE, auditMutations, wrap(async (req, res) => {
  const { name, email, password, role } = req.body || {};
  if (!name || !email) throw new HttpError(400, 'Name and email are required');
  if (!strong(password)) throw new HttpError(400, POLICY);
  if (!['admin', 'super_admin'].includes(role)) throw new HttpError(400, 'Invalid role');
  const u = await User.create({ name, email, role, passwordHash: await bcrypt.hash(password, 12) });
  res.status(201).json(pub(u));
}));
r.get('/audit', requireAuth, ANY_ROLE, wrap(async (req, res) => res.json(await AuditLog.find().sort({ at: -1 }).limit(Math.min(+req.query.limit || 100, 500)).lean())));
export default r;
