import { useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import Field, { Input, Select } from '../components/common/Field';
import LineItems from '../components/common/LineItems';
import { KIND } from '../config/kinds';
import { PAY_MODES } from '../config/constants';
import { useStore } from '../store/StoreContext';
import { billTotal, money, today, num, payStatus, INVOICE_ACCEPT, readInvoiceFile } from '../services/utils';
import { parseBillText } from '../services/ai';

// Used for BOTH new Purchase and new Sale (+ edit).
export default function BillFormPage({ kind }) {
  const k = KIND[kind];
  const { id } = useParams();
  const nav = useNavigate();
  const store = useStore();
  const { state, saveBill, inventory, uploadPurchaseInvoice, retryPurchaseInvoice } = store;
  const existing = id && id !== 'new' ? state[k.coll].find((b) => b.id === id) : null;
  const [f, setF] = useState(existing || { date: today(), partyId: '', items: [{ productId: '', qty: '', rate: '' }], paid: '', mode: 'Cash', note: '', emailInvoice: true, whatsappInvoice: true });
  const [invoiceFile, setInvoiceFile] = useState(null);
  const [invBusy, setInvBusy] = useState(false);
  const invFileRef = useRef(null);
  const [aiText, setAiText] = useState('');
  const [showAI, setShowAI] = useState(false);
  const total = billTotal(f.items);
  const due = Math.max(total - num(f.paid), 0);
  const parties = state[k.partyColl];

  const stockWarn = useMemo(() => kind !== 'sale' ? [] : f.items.filter((i) => i.productId && num(i.qty) > (inventory.find((x) => x.id === i.productId)?.stock ?? 0)).map((i) => state.products.find((p) => p.id === i.productId)?.name), [f.items, state, kind, inventory]);

  const applyAI = () => {
    const rows = parseBillText(aiText, state.products).map((r) => ({ productId: r.productId, qty: r.qty, rate: r.rate }));
    if (rows.length) setF({ ...f, items: rows });
    setShowAI(false);
  };
  const save = async () => {
    if (!f.partyId || !f.items.some((i) => i.productId && num(i.qty) > 0)) return alert(`Select ${k.partyLabel.toLowerCase()} and at least one item.`);
    if (num(f.paid) > total) return alert('Paid amount cannot exceed total.');
    const payload = { ...f, items: f.items.filter((i) => i.productId && num(i.qty) > 0), ...(kind === 'purchase' && !existing && invoiceFile ? { invoiceFile } : {}) };
    const out = await saveBill(kind, payload);
    if (out) {
      if (out.drive?.driveStatus === 'failed') alert(`Purchase save ho gaya, lekin Google Drive upload fail hua: ${out.drive.driveError}`);
      if (out.notify) {
        const line = (n, r) => (r ? `${n}: ${r.sent ? 'sent' : `not sent (${r.reason})`}` : null);
        const msg = [line('Email', out.notify.email), line('WhatsApp', out.notify.whatsapp)].filter(Boolean).join('\n');
        if (msg) alert(`Sale saved. Invoice PDF —\n${msg}`);
      }
      nav(k.path);
    }
  };
  return (
    <>
      <PageHeader title={`${existing ? 'Edit' : 'New'} ${k.single}`} crumbs={[{ label: k.title, to: k.path }]}
        actions={<button className="btn btn-outline-light shadow" onClick={() => setShowAI(!showAI)}><i className="ti ti-sparkles me-1"></i>AI paste bill</button>} />
      {showAI && (
        <div className="card shadow mb-3"><div className="card-body">
          <p className="fs-13 mb-2">Paste bill lines — one per line, e.g. <code>Wheat Flour 500 kg 28</code></p>
          <textarea className="form-control mb-2" rows="4" value={aiText} onChange={(e) => setAiText(e.target.value)} />
          <button className="btn btn-primary btn-sm" onClick={applyAI}>Fill items</button>
        </div></div>
      )}
      <div className="card"><div className="card-body">
        <div className="row">
          <Field label={k.partyLabel} required col="col-md-4"><Select value={f.partyId} options={parties.map((p) => ({ value: p.id, label: p.name }))} onChange={(e) => setF({ ...f, partyId: e.target.value })} placeholder={`Select ${k.partyLabel.toLowerCase()}`} /></Field>
          <Field label="Date" col="col-md-4"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Note" col="col-md-4"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        </div>
        {kind === 'purchase' && (
          <div className="border rounded p-3 mb-3 bg-light">
            <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div>
                <b className="fs-13"><i className="ti ti-brand-google-drive me-1 text-primary"></i>Original Invoice File (Google Drive)</b>
                <div className="fs-12 text-muted">PDF, JPG, PNG, WEBP, DOCX, XLSX (max 25 MB)</div>
              </div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                {!existing && (
                  <>
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => invFileRef.current?.click()}>
                      <i className="ti ti-upload me-1"></i>{invoiceFile ? invoiceFile.filename : 'Attach invoice'}
                    </button>
                    {invoiceFile && <button type="button" className="btn btn-sm btn-outline-light" onClick={() => setInvoiceFile(null)}>Remove</button>}
                  </>
                )}
                {existing && existing.driveUrl && (
                  <a href={existing.driveUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-success">
                    <i className="ti ti-brand-google-drive me-1"></i>{existing.driveFileName || 'Open in Drive'}
                  </a>
                )}
                {existing && existing.driveStatus === 'failed' && (
                  <button type="button" className="btn btn-sm btn-danger" disabled={invBusy} onClick={async () => { setInvBusy(true); try { await retryPurchaseInvoice(existing.id); } finally { setInvBusy(false); } }}>
                    <i className="ti ti-refresh me-1"></i>{invBusy ? 'Retrying…' : 'Retry upload'}
                  </button>
                )}
                {existing && (
                  <button type="button" className="btn btn-sm btn-outline-primary" disabled={invBusy} onClick={() => invFileRef.current?.click()}>
                    <i className="ti ti-upload me-1"></i>{invBusy ? 'Uploading…' : existing.driveUrl ? 'Replace invoice' : 'Upload invoice'}
                  </button>
                )}
                <input ref={invFileRef} type="file" hidden accept={INVOICE_ACCEPT} onChange={async (e) => {
                  const file = e.target.files?.[0]; e.target.value = '';
                  if (!file) return;
                  try {
                    const parsed = await readInvoiceFile(file);
                    if (!existing) setInvoiceFile(parsed);
                    else { setInvBusy(true); await uploadPurchaseInvoice(existing.id, parsed); }
                  } catch (err) { alert(err.message); }
                  finally { setInvBusy(false); }
                }} />
              </div>
            </div>
            {existing?.driveStatus === 'failed' && existing.driveError && <div className="text-danger fs-12 mt-2">Error: {existing.driveError}</div>}
          </div>
        )}
        <LineItems items={f.items} products={state.products} rateKey={k.rateKey} onChange={(items) => setF({ ...f, items })} hint={(it) => { const iv = inventory.find((x) => x.id === it.productId); if (!iv) return { text: '' }; if (kind === 'purchase') return { text: `in stock: ${iv.stock} ${iv.unit}` }; const m = num(it.rate) && iv.avgCost ? (((num(it.rate) - iv.avgCost) / num(it.rate)) * 100).toFixed(0) : null; return { text: `stock ${iv.stock} · cost ${money(iv.avgCost)}${m !== null ? ` · margin ${m}%` : ''}`, bad: m !== null && +m < 0 }; }} />
        {stockWarn.length > 0 && <div className="alert alert-warning mt-3 mb-0">Stock kam hai: {stockWarn.join(', ')}</div>}
        <hr />
        <div className="row justify-content-end">
          <div className="col-md-5">
            <div className="d-flex justify-content-between mb-2"><span>Total</span><h5 className="mb-0">{money(total)}</h5></div>
            <div className="row">
              <Field label={`${k.paidLabel} now`} col="col-6"><Input type="number" min="0" value={f.paid} onChange={(e) => setF({ ...f, paid: e.target.value })} disabled={!!existing} /></Field>
              <Field label="Mode" col="col-6"><Select value={f.mode} options={PAY_MODES.map((m) => ({ value: m, label: m }))} onChange={(e) => setF({ ...f, mode: e.target.value })} /></Field>
            </div>
            {kind === 'sale' && !existing && (() => { const cust = parties.find((p) => p.id === f.partyId); return (
              <div className="mb-2">
                <div className="form-check"><input className="form-check-input" type="checkbox" id="emailInv" checked={!!f.emailInvoice && !!cust?.email} disabled={!cust?.email} onChange={(e) => setF({ ...f, emailInvoice: e.target.checked })} /><label className="form-check-label" htmlFor="emailInv">Email invoice PDF to customer{cust && !cust.email && ' (no email saved)'}</label></div>
                <div className="form-check"><input className="form-check-input" type="checkbox" id="waInv" checked={!!f.whatsappInvoice && !!cust?.phone} disabled={!cust?.phone} onChange={(e) => setF({ ...f, whatsappInvoice: e.target.checked })} /><label className="form-check-label" htmlFor="waInv">Send invoice PDF on WhatsApp{cust && !cust.phone && ' (no phone saved)'}</label></div>
              </div>); })()}
            <div className="d-flex justify-content-between"><span className="text-danger">Due (baki)</span><h6 className="text-danger mb-0">{money(due)} · {payStatus(total, f.paid)}</h6></div>
          </div>
        </div>
        <div className="d-flex justify-content-end gap-2 mt-4"><button className="btn btn-light" onClick={() => nav(k.path)}>Cancel</button><button className="btn btn-primary" onClick={save}>Save {k.single}</button></div>
      </div></div>
    </>
  );
}
