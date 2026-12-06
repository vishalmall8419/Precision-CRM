import { useEffect, useState } from 'react';
import { useStore } from '../../store/StoreContext';
import { UNITS, CATEGORIES, VENDOR_KINDS, SEGMENTS, PAY_MODES } from '../../config/constants';
import { money } from '../../services/utils';

const TYPES = [{ value: 'purchase_bill', label: 'Purchase bill (from a supplier)' }, { value: 'sale_invoice', label: 'Sale invoice (to a customer)' }, { value: 'party_list', label: 'Vendor / customer list' }, { value: 'product_list', label: 'Product / stock list' }, { value: 'other', label: 'Other' }];
const toB64 = (file) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(file); });
const ready = (p) => (['purchase_bill', 'sale_invoice'].includes(p.documentType) ? !!(p.party && (p.party.matchId || p.party.name)) && p.items.length > 0 : p.documentType === 'party_list' ? p.parties.length > 0 : p.documentType === 'product_list' ? p.products.length > 0 : false) && !p.warnings.some((w) => /differs/.test(w));

// Upload a bill photo / PDF / Word / Excel / CSV -> AI reads it -> review -> vendor, products, bill and ledger are created.
export default function SmartUpload({ onDone }) {
  const { state, aiExtract, aiCommit, aiStatus } = useStore();
  const [ai, setAi] = useState(null); const [auto, setAuto] = useState(localStorage.getItem('ai_auto') === '1');
  const [busy, setBusy] = useState(''); const [plan, setPlan] = useState(null); const [sourceFile, setSourceFile] = useState(null); const [report, setReport] = useState([]); const [error, setError] = useState('');
  useEffect(() => { aiStatus().then(setAi).catch(() => {}); }, []); // eslint-disable-line

  const onFiles = async (e) => {
    const files = [...e.target.files]; e.target.value = ''; setError(''); setReport([]); setPlan(null); setSourceFile(null);
    for (const file of files) {
      setBusy(`Reading ${file.name}…`);
      try {
        const filePayload = { filename: file.name, mime: file.type, data: await toB64(file) };
        const p = await aiExtract(filePayload);
        if (auto && ready(p)) { const r = await aiCommit(p, filePayload); if (r) setReport((x) => [...x, { file: file.name, ...r }]); onDone?.(); }
        else { setPlan(p); setSourceFile(filePayload); break; }
      } catch (x) { setError(`${file.name}: ${x.message}`); }
    }
    setBusy('');
  };
  const commit = async () => { setBusy('Saving…'); const r = await aiCommit(plan, sourceFile); setBusy(''); if (r) { setReport([{ file: sourceFile?.filename || 'Reviewed file', ...r }]); setPlan(null); setSourceFile(null); onDone?.(); } };
  const up = (patch) => setPlan((p) => ({ ...p, ...patch }));
  const upParty = (patch) => setPlan((p) => ({ ...p, party: { ...p.party, ...patch } }));
  const upItem = (i, patch) => setPlan((p) => ({ ...p, items: p.items.map((x, n) => (n === i ? { ...x, ...patch } : x)) }));
  const upList = (key, i, patch) => setPlan((p) => ({ ...p, [key]: p[key].map((x, n) => (n === i ? { ...x, ...patch } : x)) }));
  const isBill = plan && ['purchase_bill', 'sale_invoice'].includes(plan.documentType); const role = plan?.documentType === 'sale_invoice' ? 'customer' : 'vendor';
  const partyList = role === 'vendor' ? state.vendors : state.customers;
  const sum = plan ? plan.items.reduce((s, i) => s + (+i.qty || 0) * (+i.rate || 0), 0) : 0;
  const Tag = ({ id, name }) => (id ? <span className="badge badge-soft-success">✓ {name}</span> : <span className="badge badge-soft-warning">➕ new</span>);

  return (
    <div>
      <div className="d-flex align-items-center gap-2 flex-wrap mb-2">
        <span className={`badge ${ai?.configured ? 'badge-soft-success' : 'badge-soft-warning'}`}><i className="ti ti-sparkles me-1"></i>{ai?.configured ? `Gemini AI on (${ai.model})` : 'Basic mode (no AI key)'}</span>
        <div className="form-check form-switch ms-auto mb-0"><input className="form-check-input" type="checkbox" id="autoSave" checked={auto} onChange={(e) => { setAuto(e.target.checked); localStorage.setItem('ai_auto', e.target.checked ? '1' : '0'); }} /><label className="form-check-label fs-13" htmlFor="autoSave">Auto-save when everything is clear</label></div>
      </div>
      {!ai?.configured && <p className="fs-13 text-muted">Excel / CSV are read by column names. For bill photos, PDF and Word add a free <b>GEMINI_API_KEY</b> (Google AI Studio) in <code>server/.env</code>.</p>}
      <label className="border rounded p-4 text-center d-block bg-light" style={{ cursor: 'pointer', borderStyle: 'dashed' }}>
        <i className="ti ti-cloud-upload fs-1 d-block text-primary"></i>
        <b>Drop or choose files</b><div className="fs-13 text-muted">Bill photo · PDF · Word · Excel · CSV — vendor, products, bill and ledger are filled automatically</div>
        <input type="file" hidden multiple accept="image/*,.pdf,.docx,.xlsx,.xls,.csv,.txt" onChange={onFiles} disabled={!!busy} />
      </label>
      {busy && <div className="alert alert-info mt-3 mb-0"><span className="spinner-border spinner-border-sm me-2"></span>{busy}</div>}
      {error && <div className="alert alert-danger mt-3 mb-0">{error}</div>}
      {report.map((r, i) => (
        <div key={i} className="alert alert-success mt-3 mb-0"><b>{r.file}</b>: {r.bill ? `${r.bill.kind === 'purchase' ? 'Purchase' : 'Sale'} ${r.bill.no} saved · ` : ''}{r.created.vendors} vendor(s), {r.created.customers} customer(s), {r.created.products} product(s) newly registered; {r.matched.parties + r.matched.products} matched with existing.{r.bill?.drive?.webViewLink && <> · <a href={r.bill.drive.webViewLink} target="_blank" rel="noopener noreferrer" className="alert-link"><i className="ti ti-brand-google-drive me-1"></i>Drive invoice</a></>}{r.warnings?.length ? ` Notes: ${r.warnings.join('; ')}` : ''}</div>
      ))}
      {plan && (
        <div className="card mt-3"><div className="card-body">
          <div className="row g-2 mb-3">
            <div className="col-md-5"><label className="form-label fs-13">Detected as</label><select className="form-select" value={plan.documentType} onChange={(e) => up({ documentType: e.target.value })}>{TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></div>
            <div className="col-md-7 d-flex align-items-end"><small className="text-muted">{plan._file} · check the details, then save</small></div>
          </div>
          {plan.warnings.map((w, i) => <div key={i} className="alert alert-warning py-2">{w}</div>)}
          {isBill && (<>
            <div className="border rounded p-3 mb-3">
              <div className="d-flex align-items-center gap-2 mb-2"><h6 className="mb-0">{role === 'vendor' ? 'Vendor' : 'Customer'}</h6><Tag id={plan.party?.matchId} name={plan.party?.matchName} /></div>
              <div className="row g-2">
                <div className="col-md-4"><select className="form-select" value={plan.party?.matchId || ''} onChange={(e) => { const m = partyList.find((x) => x.id === e.target.value); upParty(m ? { matchId: m.id, matchName: m.name, name: m.name } : { matchId: null, matchName: null }); }}><option value="">➕ Register as new</option>{partyList.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
                {['name', 'phone', 'email', 'gstin', 'address'].map((k) => <div className="col-md-4" key={k}><input className="form-control" placeholder={k} value={plan.party?.[k] || ''} disabled={!!plan.party?.matchId} onChange={(e) => upParty({ [k]: e.target.value })} /></div>)}
                {!plan.party?.matchId && <div className="col-md-4"><select className="form-select" value={(role === 'vendor' ? plan.party?.kind : plan.party?.segment) || ''} onChange={(e) => upParty(role === 'vendor' ? { kind: e.target.value } : { segment: e.target.value })}><option value="">{role === 'vendor' ? 'Vendor type' : 'Customer type'}</option>{(role === 'vendor' ? VENDOR_KINDS : SEGMENTS).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>}
              </div>
            </div>
            <div className="row g-2 mb-3">
              <div className="col-md-3"><label className="form-label fs-13">Bill no (their)</label><input className="form-control" value={plan.billNo || ''} onChange={(e) => up({ billNo: e.target.value })} /></div>
              <div className="col-md-3"><label className="form-label fs-13">Date</label><input className="form-control" type="date" value={plan.date || ''} onChange={(e) => up({ date: e.target.value })} /></div>
              <div className="col-md-3"><label className="form-label fs-13">Paid now</label><input className="form-control" type="number" min="0" value={plan.paid ?? ''} onChange={(e) => up({ paid: e.target.value })} /></div>
              <div className="col-md-3"><label className="form-label fs-13">Payment mode</label><select className="form-select" value={plan.paymentMode || 'Cash'} onChange={(e) => up({ paymentMode: e.target.value })}>{PAY_MODES.map((m) => <option key={m}>{m}</option>)}</select></div>
            </div>
            <div className="table-responsive"><table className="table table-nowrap"><thead><tr><th>Item</th><th>Match</th><th style={{ width: 90 }}>Qty</th><th style={{ width: 90 }}>Unit</th><th style={{ width: 110 }}>Rate</th><th>Category</th><th></th></tr></thead><tbody>
              {plan.items.map((it, i) => (
                <tr key={i}>
                  <td><input className="form-control" value={it.name} onChange={(e) => upItem(i, { name: e.target.value })} /></td>
                  <td><select className="form-select" value={it.matchId || ''} onChange={(e) => { const m = state.products.find((x) => x.id === e.target.value); upItem(i, m ? { matchId: m.id, matchName: m.name, unit: m.unit } : { matchId: null, matchName: null }); }}><option value="">➕ New product</option>{state.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></td>
                  <td><input className="form-control" type="number" value={it.qty} onChange={(e) => upItem(i, { qty: e.target.value })} /></td>
                  <td><select className="form-select" value={it.unit} onChange={(e) => upItem(i, { unit: e.target.value })}>{UNITS.map((u) => <option key={u.value}>{u.value}</option>)}</select></td>
                  <td><input className="form-control" type="number" value={it.rate} onChange={(e) => upItem(i, { rate: e.target.value })} /></td>
                  <td><select className="form-select" disabled={!!it.matchId} value={it.category || (plan.documentType === 'purchase_bill' ? 'raw' : 'finished')} onChange={(e) => upItem(i, { category: e.target.value })}>{CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label.split(' (')[0]}</option>)}</select></td>
                  <td><button className="btn btn-icon btn-sm btn-outline-light" onClick={() => up({ items: plan.items.filter((_, n) => n !== i) })}><i className="ti ti-trash text-danger"></i></button></td>
                </tr>))}
            </tbody></table></div>
            <div className="text-end">Items total: <b>{money(sum)}</b>{plan.total ? <> · Bill says <b>{money(plan.total)}</b></> : null}</div>
          </>)}
          {plan.documentType === 'party_list' && (
            <div className="table-responsive"><table className="table table-nowrap"><thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>Save as</th><th>Status</th></tr></thead><tbody>
              {plan.parties.map((p, i) => (<tr key={i}><td><input className="form-control" value={p.name} onChange={(e) => upList('parties', i, { name: e.target.value })} /></td><td>{p.phone}</td><td>{p.email}</td>
                <td><select className="form-select" value={p.role} onChange={(e) => upList('parties', i, { role: e.target.value })}><option value="vendor">Vendor</option><option value="customer">Customer</option></select></td><td><Tag id={p.matchId} name={p.matchName} /></td></tr>))}
            </tbody></table></div>)}
          {plan.documentType === 'product_list' && (
            <div className="table-responsive"><table className="table table-nowrap"><thead><tr><th>Product</th><th>Unit</th><th>Category</th><th>Purchase rate</th><th>Sale rate</th><th>Status</th></tr></thead><tbody>
              {plan.products.map((p, i) => (<tr key={i}><td><input className="form-control" value={p.name} onChange={(e) => upList('products', i, { name: e.target.value })} /></td><td>{p.unit}</td><td>{p.category || 'raw'}</td><td>{p.purchaseRate}</td><td>{p.saleRate}</td><td><Tag id={p.matchId} name={p.matchName} /></td></tr>))}
            </tbody></table></div>)}
          {plan.documentType === 'other' && <p className="text-muted">Nothing to import from this file. Pick the right type above if it was misdetected.</p>}
          <div className="d-flex justify-content-end gap-2 mt-3"><button className="btn btn-light" onClick={() => setPlan(null)}>Cancel</button><button className="btn btn-primary" disabled={!!busy || plan.documentType === 'other'} onClick={commit}><i className="ti ti-device-floppy me-1"></i>Save to CRM</button></div>
        </div></div>
      )}
    </div>
  );
}
