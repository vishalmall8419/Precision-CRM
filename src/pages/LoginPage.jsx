import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { api } from '../services/api';

export default function LoginPage() {
  const { user, login } = useAuth(); const nav = useNavigate();
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await login(f.email, f.password); nav('/'); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="d-flex align-items-center justify-content-center vh-100">
      <form className="card shadow" style={{ width: 400 }} onSubmit={submit}><div className="card-body p-4">
        <img src="/img/c3883ad585.svg" alt="Logo" className="mb-4" />
        <h5 className="mb-3">Sign in</h5>
        {err && <div className="alert alert-danger py-2">{err}</div>}
        <div className="mb-3"><label className="form-label">Email</label><input className="form-control" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div className="mb-3"><label className="form-label">Password</label><input className="form-control" type="password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
        <button className="btn btn-primary w-100" disabled={busy}>{busy ? 'Signing in…' : 'Login'}</button>
        <div className="text-center mt-3"><Link to="/forgot-password" className="fs-13">Forgot password?</Link></div>
      </div></form>
    </div>
  );
}
export function ForgotPasswordPage() {
  const [email, setEmail] = useState(''); const [msg, setMsg] = useState('');
  const submit = async (e) => { e.preventDefault(); try { setMsg((await api.publicPost('/auth/forgot', { email })).message); } catch (x) { setMsg(x.message); } };
  return (
    <div className="d-flex align-items-center justify-content-center vh-100">
      <form className="card shadow" style={{ width: 400 }} onSubmit={submit}><div className="card-body p-4">
        <h5 className="mb-3">Forgot password</h5>
        {msg && <div className="alert alert-info py-2">{msg}</div>}
        <div className="mb-3"><label className="form-label">Email</label><input className="form-control" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <button className="btn btn-primary w-100">Send reset link</button>
        <div className="text-center mt-3"><Link to="/login" className="fs-13">Back to login</Link></div>
      </div></form>
    </div>
  );
}
export function ResetPasswordPage() {
  const token = new URLSearchParams(window.location.search).get('token') || '';
  const nav = useNavigate(); const [password, setPassword] = useState(''); const [msg, setMsg] = useState('');
  const submit = async (e) => { e.preventDefault(); try { await api.publicPost('/auth/reset', { token, password }); nav('/login'); } catch (x) { setMsg(x.message); } };
  return (
    <div className="d-flex align-items-center justify-content-center vh-100">
      <form className="card shadow" style={{ width: 400 }} onSubmit={submit}><div className="card-body p-4">
        <h5 className="mb-3">Set new password</h5>
        {msg && <div className="alert alert-danger py-2">{msg}</div>}
        <div className="mb-3"><label className="form-label">New password (min 8 chars)</label><input className="form-control" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <button className="btn btn-primary w-100">Update password</button>
      </div></form>
    </div>
  );
}
