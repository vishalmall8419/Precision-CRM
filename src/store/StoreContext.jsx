import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import { useAuth } from '../auth/AuthContext';
import { enrich, enrichWO } from './selectors';

const Ctx = createContext(null);
const EMPTY = { vendors: [], customers: [], products: [], machines: [], purchases: [], sales: [], workOrders: [], rejections: [], payments: [], inventory: [], movements: [] };

// Server is the source of truth. After every change we reload /bootstrap so all pages stay in sync.
export function StoreProvider({ children }) {
  const { user } = useAuth();
  const [state, setState] = useState(EMPTY);
  const [loading, setLoading] = useState(false);

  // The server answers 304 (no body) when nothing changed since our last copy, so frequent refreshes are almost free.
  const refresh = useCallback(async () => { const d = await api.get('/bootstrap'); if (d) setState(d); }, []);
  useEffect(() => {
    if (!user) { setState(EMPTY); return; }
    setLoading(true);
    refresh().catch((e) => alert(e.message)).finally(() => setLoading(false));
  }, [user, refresh]);

  // Pick up changes made elsewhere (Google Sheet edits, another admin) without a page reload.
  useEffect(() => {
    if (!user) return undefined;
    const tick = () => { if (!document.hidden) refresh().catch(() => {}); };
    const t = setInterval(tick, 30000); window.addEventListener('focus', tick);
    return () => { clearInterval(t); window.removeEventListener('focus', tick); };
  }, [user, refresh]);

  // Runs an API call, reloads data, shows errors. Returns the result or false on failure.
  const run = useCallback(async (fn) => {
    try { const out = await fn(); await refresh(); return out ?? true; } catch (e) { alert(e.message); return false; }
  }, [refresh]);

  const actions = useMemo(() => ({
    refresh,
    upsert: (coll, row) => run(() => (row.id ? api.put(`/${coll}/${row.id}`, row) : api.post(`/${coll}`, row))),
    remove: (coll, id) => run(() => api.del(`/${coll}/${id}`)),
    bulk: (coll, rows) => run(() => api.post(`/${coll}/bulk`, { rows })),
    saveBill: (kind, bill) => run(() => { const base = kind === 'purchase' ? '/purchases' : '/sales'; return bill.id ? api.put(`${base}/${bill.id}`, bill) : api.post(base, bill); }),
    addPayment: (pay) => run(() => api.post('/payments', pay)),
    saveWorkOrder: (wo) => run(() => (wo.id ? api.put(`/workorders/${wo.id}`, wo) : api.post('/workorders', wo))),
    receiveWorkOrder: (id, body) => run(() => api.post(`/workorders/${id}/receive`, body)),
    deleteWorkOrder: (id) => run(() => api.del(`/workorders/${id}`)),
    createRejection: (b) => run(() => api.post('/rejections', b)),
    resolveRejection: (id, b) => run(() => api.post(`/rejections/${id}/resolve`, b)),
    deleteRejection: (id) => run(() => api.del(`/rejections/${id}`)),
    aiExtract: (file) => api.post('/ai/extract', file),
    aiCommit: (plan, file) => run(() => api.post('/ai/commit', { plan, file })),
    driveStatus: () => api.get('/drive/status'),
    uploadPurchaseInvoice: (id, file) => run(() => api.post(`/purchases/${id}/invoice`, file)),
    retryPurchaseInvoice: (id, file) => run(() => api.post(`/purchases/${id}/invoice/retry`, file || {})),
    aiAsk: (q) => api.post('/ai/ask', { q }),
    aiSearch: (q, hint) => api.post('/ai/search', { q, hint }),
    aiTranscribe: (audio) => api.post('/ai/transcribe', audio),
    aiStatus: () => api.get('/ai/status'),
    removePayment: (id) => run(() => api.del(`/payments/${id}`)),
    emailInvoice: async (id) => { try { return await api.post(`/sales/${id}/email`); } catch (e) { return { sent: false, reason: e.message }; } },
    whatsappInvoice: async (id) => { try { return await api.post(`/sales/${id}/whatsapp`); } catch (e) { return { sent: false, reason: e.message }; } },
    downloadInvoice: async (id, no) => { const blob = await api.blob(`/sales/${id}/pdf`); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${no}.pdf`; a.click(); URL.revokeObjectURL(a.href); },
    sendDueReminders: async () => { try { return await api.post('/notifications/due-reminders'); } catch (e) { return { error: e.message }; } },
    sendDigest: async () => { try { return await api.post('/notifications/digest'); } catch (e) { return { error: e.message }; } },
  }), [run, refresh]);

  const derived = useMemo(() => ({
    purchases: enrich(state.purchases, state.vendors, state.products),
    sales: enrich(state.sales, state.customers, state.products),
    workOrders: enrichWO(state.workOrders, state.vendors, state.machines, state.products),
    inventory: state.inventory,
    rejections: state.rejections.map((r) => ({ ...r, customer: state.customers.find((c) => c.id === r.customerId), product: state.products.find((p) => p.id === r.productId), sale: state.sales.find((x) => x.id === r.saleId), vendor: state.vendors.find((v) => v.id === r.vendorId) })),
  }), [state]);

  return <Ctx.Provider value={{ state, loading, ...derived, ...actions }}>{children}</Ctx.Provider>;
}
export const useStore = () => useContext(Ctx);
