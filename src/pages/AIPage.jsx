import { useEffect, useState } from 'react';
import PageHeader from '../components/common/PageHeader';
import { ask } from '../services/ai';
import { useStore } from '../store/StoreContext';

const SUGGEST = ['Low stock kya hai?', 'Vendor due kitna hai?', 'Customer due kitna hai?', 'Kaunsa job work pending hai?', 'Profit kitna hua?', 'Scrap kitna bacha hai?'];
export default function AIPage() {
  const store = useStore(); const [ai, setAi] = useState(null);
  useEffect(() => { store.aiStatus().then(setAi).catch(() => {}); }, []); // eslint-disable-line
  const [chat, setChat] = useState([{ from: 'ai', text: 'Namaste! Purchases, sales, dues aur stock ke baare me kuch bhi poochiye.' }]);
  const [q, setQ] = useState('');
  const send = async (text) => {
    if (!text.trim()) return;
    setChat((c) => [...c, { from: 'me', text }]); setQ('');
    let a;
    if (ai?.configured) { try { a = (await store.aiAsk(text)).answer; } catch (e) { a = `AI error: ${e.message}`; } }
    else a = await ask(text, { purchases: store.purchases, sales: store.sales, inventory: store.inventory });
    setChat((c) => [...c, { from: 'ai', text: a }]);
  };
  return (
    <>
      <PageHeader title="AI Assistant" actions={<span className={`badge ${ai?.configured ? 'badge-soft-success' : 'badge-soft-warning'}`}>{ai?.configured ? 'Gemini AI' : 'Basic mode'}</span>} />
      <div className="card"><div className="card-body">
        <div style={{ minHeight: 320 }} className="mb-3">
          {chat.map((m, i) => <div key={i} className={`d-flex mb-2 ${m.from === 'me' ? 'justify-content-end' : ''}`}><div className={`p-2 px-3 rounded ${m.from === 'me' ? 'bg-primary text-white' : 'bg-light'}`} style={{ maxWidth: '75%' }}>{m.text}</div></div>)}
        </div>
        <div className="d-flex gap-2 flex-wrap mb-3">{SUGGEST.map((s) => <button key={s} className="btn btn-sm btn-outline-light shadow" onClick={() => send(s)}>{s}</button>)}</div>
        <div className="input-group"><input className="form-control" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send(q)} placeholder="Ask your data..." /><button className="btn btn-primary" onClick={() => send(q)}><i className="ti ti-send"></i></button></div>
      </div></div>
    </>
  );
}
