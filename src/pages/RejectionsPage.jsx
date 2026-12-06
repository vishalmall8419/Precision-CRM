import { useMemo, useState } from 'react';
import PageHeader from '../components/common/PageHeader';
import DataTable from '../components/common/DataTable';
import StatCard from '../components/common/StatCard';
import RowActions from '../components/common/RowActions';
import PartyCell from '../components/common/PartyCell';
import Drawer from '../components/common/Drawer';
import Field, { Input, Select } from '../components/common/Field';
import { useStore } from '../store/StoreContext';
import { money, fmtDate, today, num } from '../services/utils';

const STATUS = { received: ['badge-soft-warning', 'Held (decide)'], at_vendor: ['badge-soft-info', 'At rework vendor'], resolved: ['badge-soft-success', 'Resolved'] };
const DISP = { restock: 'Reworked & restocked', vendor_rework: 'Rework at vendor', scrap: 'Scrapped' };
const REASONS = ['Leakage', 'Thread defect', 'Plating peeling', 'Wrong size', 'Crack / casting defect', 'Handle / seal fault', 'Other'];

// Customer returns: record the return + credit note, then decide: rework & restock / send to vendor / scrap. Full ledger kept.
export default function RejectionsPage() {
  const store = useStore(); const { rejections, state } = store;
  const [form, setForm] = useState(null); const [decide, setDecide] = useState(null); const [tab, setTab] = useState('all');
  const data = tab === 'all' ? rejections : rejections.filter((r) => r.status === tab);
  const sum = (a, k) => a.reduce((s, x) => s + (x[k] || 0), 0);
  const soldQty = state.sales.reduce((s, b) => s + b.items.reduce((a, i) => a + i.qty, 0), 0);

  const saleOpts = state.sales.map((s) => ({ value: s.id, label: `${s.no} · ${state.customers.find((c) => c.id === s.partyId)?.name || ''} · ${fmtDate(s.date)}` }));
  const saleObj = form && state.sales.find((s) => s.id === form.saleId);
  const line = saleObj?.items.find((i) => i.productId === form.productId);
  const already = (r) => rejections.filter((x) => x.saleId === r.saleId && x.productId === r.productId).reduce((s, x) => s + x.qty, 0);
  const left = line ? line.qty - already({ saleId: form.saleId, productId: form.productId }) : 0;
  const scrapProducts = state.products.filter((p) => p.category === 'scrap');
  const rj = decide ? rejections.find((r) => r.id === decide.id) : null;

  const create = async () => { if (await store.createRejection({ ...form, qty: num(form.qty), creditAmount: form.creditAmount === '' ? undefined : num(form.creditAmount) })) setForm(null); };
  const resolve = async () => { if (await store.resolveRejection(decide.id, decide)) setDecide(null); };

  const columns = [
    { title: 'No', dataIndex: 'no', render: (v) => <span className="title-name">{v}</span> }, { title: 'Date', dataIndex: 'date', render: fmtDate },
    { title: 'Customer', dataIndex: 'customer', sorter: false, render: (c) => <PartyCell party={c} /> },
    { title: 'Product', dataIndex: 'product', sorter: false, render: (p, r) => `${p?.name || ''} x${r.qty}` }, { title: 'Invoice', dataIndex: 'sale', sorter: false, render: (s) => s?.no },
    { title: 'Reason', dataIndex: 'reason' }, { title: 'Credit note', dataIndex: 'creditAmount', render: money },
    { title: 'Decision', dataIndex: 'disposition', render: (d) => (d ? DISP[d] : '—') },
    { title: 'Loss', dataIndex: 'loss', render: (v) => (v ? <span className="text-danger">{money(v)}</span> : '—') },
    { title: 'Status', dataIndex: 'status', render: (s) => <span className={`badge ${STATUS[s][0]}`}>{STATUS[s][1]}</span> },
    { title: '', dataIndex: 'id', sorter: false, render: (_, r) => <RowActions actions={[
      ...(!r.disposition ? [{ label: 'Decide (rework / scrap)', icon: 'ti-hammer', onClick: () => setDecide({ id: r.id, disposition: 'restock', reworkRate: '', vendorId: '', scrapProductId: scrapProducts[0]?.id || '', scrapQty: '', date: today() }) }] : []),
      ...(!r.disposition ? [{ label: 'Delete', icon: 'ti-trash', danger: true, onClick: () => window.confirm('Delete this rejection and its credit note?') && store.deleteRejection(r.id) }] : []),
    ]} /> },
  ];
  return (
    <>
      <PageHeader title="Rejected / Returned Goods" count={rejections.length} exportName="Rejections" exportRows={rejections.map((r) => ({ No: r.no, Date: r.date, Customer: r.customer?.name, Product: r.product?.name, Qty: r.qty, Reason: r.reason, 'Credit note': r.creditAmount, Decision: r.disposition || 'pending', Loss: r.loss, Status: r.status }))}
        actions={<button className="btn btn-primary" onClick={() => setForm({ saleId: '', productId: '', qty: '', reason: 'Leakage', creditAmount: '', date: today() })}><i className="ti ti-square-rounded-plus-filled me-1"></i>Record return</button>} />
      <div className="row g-3 mb-3">
        <StatCard icon="ti-hourglass" color="warning" label="Waiting for decision" value={rejections.filter((r) => r.status === 'received').length} sub={money(sum(rejections.filter((r) => r.status === 'received'), 'value'))} />
        <StatCard icon="ti-truck" color="info" label="At rework vendor" value={rejections.filter((r) => r.status === 'at_vendor').length} sub="Being repaired" />
        <StatCard icon="ti-receipt-refund" color="primary" label="Credit notes given" value={money(sum(rejections, 'creditAmount'))} sub={`Rejection rate ${soldQty ? ((sum(rejections, 'qty') / soldQty) * 100).toFixed(1) : 0}%`} />
        <StatCard icon="ti-trending-down" color="danger" label="Loss on scrapped" value={money(sum(rejections, 'loss'))} sub={`Rework cost ${money(sum(rejections, 'reworkCost'))}`} />
      </div>
      <DataTable data={data} columns={columns} selectable={false} searchText={(r) => `${r.no} ${r.customer?.name} ${r.product?.name} ${r.reason}`}
        toolbar={<div className="d-flex gap-2 flex-wrap">{[['all', 'All'], ['received', 'Held'], ['at_vendor', 'At vendor'], ['resolved', 'Resolved']].map(([v, l]) => <button key={v} className={`btn ${tab === v ? 'btn-primary' : 'btn-outline-light shadow'}`} onClick={() => setTab(v)}>{l}</button>)}</div>} />

      <Drawer open={!!form} onClose={() => setForm(null)} title="Record returned product" footer={<><button className="btn btn-light" onClick={() => setForm(null)}>Cancel</button><button className="btn btn-primary" onClick={create}>Save return</button></>}>
        {form && <div className="row">
          <Field label="Invoice it was sold on" required col="col-12"><Select value={form.saleId} options={saleOpts} onChange={(e) => setForm({ ...form, saleId: e.target.value, productId: '', qty: '' })} placeholder="Select invoice" /></Field>
          <Field label="Product" required><Select value={form.productId} options={(saleObj?.items || []).map((i) => ({ value: i.productId, label: state.products.find((p) => p.id === i.productId)?.name || '' }))} onChange={(e) => { const it = saleObj.items.find((i) => i.productId === e.target.value); setForm({ ...form, productId: e.target.value, qty: '', creditAmount: '', rate: it?.rate }); }} placeholder="Select product" /></Field>
          <Field label={`Quantity returned${line ? ` (max ${+left.toFixed(2)})` : ''}`} required><Input type="number" min="0" step="any" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value, creditAmount: line ? +(num(e.target.value) * line.rate).toFixed(2) : '' })} /></Field>
          <Field label="Reason / defect"><Input list="reasons" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /><datalist id="reasons">{REASONS.map((r) => <option key={r}>{r}</option>)}</datalist></Field>
          <Field label="Date"><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="Credit note to customer" col="col-12"><Input type="number" min="0" value={form.creditAmount} onChange={(e) => setForm({ ...form, creditAmount: e.target.value })} /><small className="text-muted">Reduces what the customer owes. Anything above their balance is shown as refund due.</small></Field>
        </div>}
      </Drawer>

      <Drawer open={!!decide} onClose={() => setDecide(null)} title={<>What to do with the rejected goods <span className="text-danger ms-1">{rj?.no}</span></>} footer={<><button className="btn btn-light" onClick={() => setDecide(null)}>Cancel</button><button className="btn btn-primary" onClick={resolve}>Confirm decision</button></>}>
        {decide && rj && <>
          <div className="border rounded p-3 mb-3 bg-light fs-13">{rj.product?.name} x{rj.qty} · {rj.reason} · cost held <b>{money(rj.value)}</b> ({money(rj.unitCost)} each)</div>
          {[['restock', 'Rework in our factory and sell again', 'ti-tool'], ['vendor_rework', 'Send to a vendor for rework (job work)', 'ti-truck'], ['scrap', 'Too damaged: put in scrap', 'ti-trash']].map(([v, l, ic]) => (
            <label key={v} className={`d-flex align-items-center gap-2 border rounded p-2 mb-2 ${decide.disposition === v ? 'border-primary bg-primary-subtle' : ''}`} style={{ cursor: 'pointer' }}>
              <input type="radio" checked={decide.disposition === v} onChange={() => setDecide({ ...decide, disposition: v })} /><i className={`ti ${ic}`}></i><span>{l}</span></label>
          ))}
          <div className="row mt-3">
            {decide.disposition !== 'scrap' && <Field label="Rework cost per piece"><Input type="number" min="0" value={decide.reworkRate} onChange={(e) => setDecide({ ...decide, reworkRate: e.target.value })} /></Field>}
            {decide.disposition === 'vendor_rework' && <Field label="Rework vendor" required><Select value={decide.vendorId} options={state.vendors.map((v) => ({ value: v.id, label: v.name }))} onChange={(e) => setDecide({ ...decide, vendorId: e.target.value })} placeholder="Select vendor" /></Field>}
            {decide.disposition === 'scrap' && <><Field label="Scrap item" required><Select value={decide.scrapProductId} options={scrapProducts.map((p) => ({ value: p.id, label: p.name }))} onChange={(e) => setDecide({ ...decide, scrapProductId: e.target.value })} placeholder={scrapProducts.length ? 'Select' : 'Create a Scrap product first'} /></Field>
              <Field label="Scrap quantity (kg / units)"><Input type="number" min="0" step="any" value={decide.scrapQty} onChange={(e) => setDecide({ ...decide, scrapQty: e.target.value })} /></Field>
              <div className="col-12 fs-13">Estimated loss: <b className="text-danger">{money(rj.value - num(decide.scrapQty) * (state.products.find((p) => p.id === decide.scrapProductId)?.saleRate || 0))}</b></div></>}
            <Field label="Date"><Input type="date" value={decide.date} onChange={(e) => setDecide({ ...decide, date: e.target.value })} /></Field>
          </div>
        </>}
      </Drawer>
    </>
  );
}
