import { createContext, useContext, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api, tokenStore, refreshSession } from '../services/api';

const Ctx = createContext(null);
// Admin and Super Admin have identical rights. Add differences here if ever needed.
const PERMISSIONS = { admin: ['*'], super_admin: ['*'] };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  // On page load: ask the server for a fresh access token using the httpOnly cookie (no password stored in the browser).
  useEffect(() => { refreshSession().then((j) => setUser(j.user)).catch(() => {}).finally(() => setReady(true)); }, []);
  useEffect(() => { const h = () => { tokenStore.clear(); setUser(null); }; window.addEventListener('auth:logout', h); return () => window.removeEventListener('auth:logout', h); }, []);
  useEffect(() => { if (!user) return undefined; const t = setInterval(() => refreshSession().catch(() => {}), 12 * 60 * 1000); return () => clearInterval(t); }, [user]);

  const login = async (email, password) => { const r = await api.publicPost('/auth/login', { email, password }); tokenStore.set(r.token); setUser(r.user); };
  const logout = async () => { await api.logout(); tokenStore.clear(); setUser(null); };
  const can = (perm) => { const p = PERMISSIONS[user?.role] || []; return p.includes('*') || p.includes(perm); };
  return <Ctx.Provider value={{ user, role: user?.role, ready, login, logout, can }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);

export function RequireAuth({ children, roles }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <div className="p-5 text-center">Loading…</div>;
  if (!user) return <Navigate to="/login" state={{ from: loc }} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}
