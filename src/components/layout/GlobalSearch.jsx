import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../store/StoreContext';

// Global search: instant local matches while typing + "AI search" (Enter) that understands Hindi/English/Hinglish,
// opens the right page and filters its table. Mic button = Whisper speech-to-text.
const SOURCES = [
  { key: 'customers', label: 'Customer', icon: 'ti-users', route: (r) => `/customers/${r.id}`, title: (r) => r.name },
  { key: 'vendors', label: 'Vendor', icon: 'ti-truck-delivery', route: (r) => `/vendors/${r.id}`, title: (r) => r.name },
  { key: 'products', label: 'Product', icon: 'ti-packages', route: (r) => `/products?q=${enc(r.name)}`, title: (r) => r.name },
  { key: 'inventory', label: 'Stock', icon: 'ti-box', route: (r) => `/inventory?q=${enc(r.name)}`, title: (r) => r.name },
  { key: 'sales', label: 'Sale', icon: 'ti-receipt', route: (r) => `/sales/${r.id}`, title: (r) => r.no },
  { key: 'purchases', label: 'Purchase', icon: 'ti-shopping-cart', route: (r) => `/purchases/${r.id}`, title: (r) => r.no },
  { key: 'workOrders', label: 'Work order', icon: 'ti-settings', route: (r) => `/production?q=${enc(r.no)}`, title: (r) => r.no },
  { key: 'machines', label: 'Machine', icon: 'ti-tool', route: (r) => `/machines?q=${enc(r.name)}`, title: (r) => r.name },
  { key: 'rejections', label: 'Rejection', icon: 'ti-arrow-back-up', route: (r) => `/rejections?q=${enc(r.no)}`, title: (r) => r.no },
];
const enc = encodeURIComponent;
const flat = (o) => Object.values(o || {}).filter((v) => typeof v === 'string' || typeof v === 'number').join(' ');

export default function GlobalSearch() {
  const store = useStore(); const nav = useNavigate();
  const [q, setQ] = useState(''); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false);
  const [rec, setRec] = useState(false); const [note, setNote] = useState('');
  const box = useRef(null); const media = useRef(null); const chunks = useRef([]);

  const index = useMemo(() => SOURCES.flatMap((s) => (store.state[s.key] || []).map((r) => {
    const party = store.state.customers?.find((c) => c.id === r.partyId) || store.state.vendors?.find((v) => v.id === r.partyId || v.id === r.vendorId);
    const sub = party?.name || r.sku || r.category || r.process || r.phone || '';
    return { s, r, title: s.title(r) || '(no name)', sub, hay: `${flat(r)} ${party?.name || ''}`.toLowerCase() };
  })), [store.state]);

  const hits = useMemo(() => {
    const t = q.trim().toLowerCase(); if (!t) return [];
    const words = t.split(/\s+/);
    return index.filter((x) => words.every((w) => x.hay.includes(w))).slice(0, 8);
  }, [q, index]);

  useEffect(() => { const h = (e) => { if (!box.current?.contains(e.target)) setOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  useEffect(() => { const h = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); box.current?.querySelector('input')?.focus(); } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);

  const go = (to) => { setOpen(false); setNote(''); nav(to); };
  const aiSearch = async (text = q) => {
    const t = text.trim(); if (!t) return;
    setBusy(true); setNote('');
    try {
      const hint = index.slice(0, 150).map((x) => x.title).join(', ');
      const r = await store.aiSearch(t, hint);
      go(`${r.page}${r.q ? `?q=${enc(r.q)}` : ''}`); setNote(r.reason || '');
    } catch (e) { // AI not set up / offline: fall back to the best local match, else just search sales
      if (hits[0]) go(hits[0].s.route(hits[0].r)); else setNote(e.message);
    } finally { setBusy(false); }
  };

  const toggleMic = async () => {
    if (rec) { media.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream); media.current = mr; chunks.current = [];
      mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop()); setRec(false);
        const blob = new Blob(chunks.current, { type: mr.mimeType || 'audio/webm' }); if (blob.size < 1000) return;
        setBusy(true); setNote('Sun raha hoon…');
        try {
          const data = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1]); f.readAsDataURL(blob); });
          const { text } = await store.aiTranscribe({ data, mime: blob.type });
          setQ(text); setOpen(true); setBusy(false); if (text) await aiSearch(text);
        } catch (e) { setNote(e.message); } finally { setBusy(false); }
      };
      mr.start(); setRec(true); setNote('Boliye… (dobara mic dabake rokein)'); setOpen(true);
      setTimeout(() => mr.state === 'recording' && mr.stop(), 15000);
    } catch { setNote('Microphone allow karein'); setOpen(true); }
  };

  return (
    <div className="me-auto d-flex align-items-center header-search d-lg-flex d-none">
      <div className="input-icon position-relative me-2 gsearch" ref={box}>
        <input className="form-control" placeholder="Search anything… (Ctrl+K) e.g. “rahul ka baki”" type="text" value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === 'Enter') aiSearch(); if (e.key === 'Escape') setOpen(false); }} />
        <span className="input-icon-addon d-inline-flex p-0 header-search-icon gsearch-actions">
          <button type="button" className={`btn btn-sm border-0 p-0 px-1 ${rec ? 'text-danger' : ''}`} title="Voice search (Whisper)" onClick={toggleMic}><i className={`ti ${rec ? 'ti-player-stop-filled' : 'ti-microphone'}`}></i></button>
          <button type="button" className="btn btn-sm border-0 p-0 px-1" title="AI search (Enter)" onClick={() => aiSearch()} disabled={busy}><i className={`ti ${busy ? 'ti-loader-2 gs-spin' : 'ti-sparkles'}`}></i></button>
        </span>
        {open && (q.trim() || note) && (
          <div className="gsearch-menu shadow">
            {note && <div className="gsearch-note">{note}</div>}
            {hits.map((x, i) => (
              <a key={i} href="#" className="gsearch-item" onClick={(e) => { e.preventDefault(); go(x.s.route(x.r)); }}>
                <i className={`ti ${x.s.icon}`}></i><span className="gs-title">{x.title}</span><span className="gs-sub">{x.sub}</span><span className="gs-tag">{x.s.label}</span>
              </a>
            ))}
            {q.trim() && <a href="#" className="gsearch-item gsearch-ai" onClick={(e) => { e.preventDefault(); aiSearch(); }}><i className="ti ti-sparkles"></i><span className="gs-title">Ask AI: “{q.trim()}”</span><span className="gs-sub">sahi page khol ke filter karega</span></a>}
          </div>
        )}
      </div>
    </div>
  );
}
