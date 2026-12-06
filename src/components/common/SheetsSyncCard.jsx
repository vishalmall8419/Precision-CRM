import { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useStore } from '../../store/StoreContext';

// Shows Google Sheet sync status; "Sync now" pulls sheet edits and pushes CRM changes immediately.
export default function SheetsSyncCard() {
  const { refresh } = useStore();
  const [st, setSt] = useState(null); const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.get('/sheets/status').then(setSt).catch(() => {}), []);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  const sync = async () => { setBusy(true); try { await api.post('/sheets/sync'); await refresh(); await load(); } finally { setBusy(false); } };
  if (!st) return null;
  const on = st.enabled && st.configured;
  return (
    <div className="card mb-3"><div className="card-body">
      <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
        <div>
          <h6 className="mb-1"><i className="ti ti-brand-google-drive me-1"></i>Google Sheet sync
            <span className={`badge ms-2 ${on && !st.lastError ? 'badge-soft-success' : on ? 'badge-soft-danger' : 'badge-soft-warning'}`}>{on ? (st.lastError ? 'Error' : 'Connected') : 'Not configured'}</span></h6>
          <p className="fs-13 mb-0">{on ? `Two-way: app changes go to the sheet, sheet edits come back (checked every ${st.pollSeconds}s). Last sync: ${st.lastSync ? new Date(st.lastSync).toLocaleTimeString() : '—'}` : 'Set SHEETS_SYNC=true and the Google credentials in server/.env (see README).'}</p>
          {st.lastError && <p className="fs-13 text-danger mb-0">{st.lastError}</p>}
        </div>
        <div className="d-flex gap-2">
          {st.url && <a className="btn btn-outline-light shadow" href={st.url} target="_blank" rel="noreferrer"><i className="ti ti-external-link me-1"></i>Open sheet</a>}
          <button className="btn btn-primary" disabled={!on || busy} onClick={sync}><i className="ti ti-refresh me-1"></i>{busy ? 'Syncing…' : 'Sync now'}</button>
        </div>
      </div>
      {on && st.log?.length > 0 && (
        <div className="mt-3 border-top pt-2 fs-13">
          <b>Recent sheet activity</b>
          {st.log.slice(0, 5).map((l, i) => <div key={i} className="d-flex gap-2 py-1"><span className={`badge ${l.result === 'rejected' ? 'badge-soft-danger' : 'badge-soft-success'}`}>{l.result}</span><span>{l.tab} {l.ref}: {l.message}</span></div>)}
        </div>
      )}
    </div></div>
  );
}
