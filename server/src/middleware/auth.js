import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/index.js';

export const signToken = (u) => jwt.sign({ sub: String(u._id), role: u.role, tv: u.tokenVersion || 0 }, env.jwtSecret, { expiresIn: process.env.ACCESS_TOKEN_EXPIRES || '15m' });

export async function requireAuth(req, res, next) {
  try {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!token) return res.status(401).json({ message: 'Login required' });
    const payload = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(payload.sub);
    if (!user || !user.active || (payload.tv || 0) !== (user.tokenVersion || 0)) return res.status(401).json({ message: 'Session expired, please login again' });
    req.user = user;
    next();
  } catch { res.status(401).json({ message: 'Session expired, please login again' }); }
}
// Admin and Super Admin currently have identical rights. Pass a narrower list to restrict a route later.
export const requireRole = (...roles) => (req, res, next) => (roles.includes(req.user.role) ? next() : res.status(403).json({ message: 'Not allowed for your role' }));
export const ANY_ROLE = requireRole('admin', 'super_admin');
