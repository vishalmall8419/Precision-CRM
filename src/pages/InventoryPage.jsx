import { useState } from 'react';
import PageHeader from '../components/common/PageHeader';
import DataTable from '../components/common/DataTable';
import StatusBadge from '../components/common/StatusBadge';
import StatCard from '../components/common/StatCard';
import { useStore } from '../store/StoreContext';
import { money, fmtDate } from '../services/utils';
import { CATEGORIES, CAT_LABEL, CAT_BADGE } from '../config/constants';

const MOVE_BADGE = { 'Rejected IN': 'badge-soft-danger', 'Rejected OUT': 'badge-soft-info', 'Rework IN': 'badge-soft-success', 'Purchase IN': 'badge-soft-success', 'Production IN': 'badge-soft-success', 'Scrap IN': 'badge-soft-warning', 'Production OUT': 'badge-soft-info', 'Sale OUT': 'badge-soft-danger' };
export default function InventoryPage() {
  const { inventory: inv, workOrders, state } = useStore(); const movements = state.movements || [];
  const [tab, setTab] = useState('stock'); const [cat, setCat] = useState('all');
  const rows = cat === 'all' ? inv : inv.filter((i) => i.category === cat);
  const val = (c) => inv.filter((i) => c.includes(i.category)).reduce((s, i) => s + i.value, 0);
  const atVendors = workOrders.filter((w) => w.status === 'in_process');
  const mv = movements.map((m, i) => ({ ...m, id: `${i}-${m.ref}`, product: state.products.find((p) => p.id === m.productId) }));
  return (
    <>
      <PageHeader title="Inventory" count={inv.length} exportName="Inventory" exportRows={inv.map((i) => ({ Product: i.name, Category: CAT_LABEL[i.category], Unit: i.unit, 'In (bought/made)': i.inQ, 'Out (sold/used)': i.outQ, 'In stock': i.stock, 'Avg cost': i.avgCost, 'Stock value': i.value, Status: i.status }))} />
      <div className="row g-3 mb-3">
        <StatCard icon="ti-packages" color="primary" label="Raw + consumables" value={money(val(['raw', 'consumable', 'component']))} sub="Materials & small parts" />
        <StatCard icon="ti-settings" color="warning" label="Semi-finished" value={money(val(['semi']))} sub={`${atVendors.length} order(s) in process`} />
        <StatCard icon="ti-circle-check" color="success" label="Finished goods" value={money(val(['finished']))} sub="Ready to sell" />
        <StatCard icon="ti-trash-x" color="danger" label="Scrap stock" value={money(val(['scrap']))} sub={`${inv.filter((i) => i.category === 'scrap').reduce((s, i) => s + i.stock, 0)} kg/units`} />
      </div>
      {atVendors.length > 0 && (
        <div className="card mb-3"><div className="card-body">
          <h6 className="mb-2"><i className="ti ti-truck me-1"></i>Material currently in process (not in stock)</h6>
          {atVendors.map((w) => <div key={w.id} className="d-flex justify-content-between border-bottom py-1 fs-13"><span><b>{w.no}</b> · {w.process} · {w.party?.name || w.machine?.name || 'In-house'} — {w.inLines.map((l) => `${l.product?.name} x${l.qty}`).join(', ')}</span><span className="text-muted">{w.days} day(s)</span></div>)}
        </div></div>
      )}
      <div className="d-flex gap-2 mb-3 flex-wrap">
        <button className={`btn ${tab === 'stock' ? 'btn-primary' : 'btn-outline-light shadow'}`} onClick={() => setTab('stock')}>Current stock</button>
        <button className={`btn ${tab === 'ledger' ? 'btn-primary' : 'btn-outline-light shadow'}`} onClick={() => setTab('ledger')}>Stock ledger (history)</button>
        {tab === 'stock' && <div className="ms-auto d-flex gap-1 flex-wrap">{[{ value: 'all', label: 'All' }, ...CATEGORIES.map((c) => ({ value: c.value, label: CAT_LABEL[c.value] }))].map((c) => <button key={c.value} className={`btn btn-sm ${cat === c.value ? 'btn-dark' : 'btn-outline-light shadow'}`} onClick={() => setCat(c.value)}>{c.label}</button>)}</div>}
      </div>
      {tab === 'stock' ? (
        <DataTable data={rows} selectable={false} columns={[
          { title: 'Product', dataIndex: 'name' }, { title: 'Category', dataIndex: 'category', render: (c) => <span className={`badge ${CAT_BADGE[c]}`}>{CAT_LABEL[c]}</span> },
          { title: 'Unit', dataIndex: 'unit', render: (u) => <span className="badge badge-soft-info">{u}</span> },
          { title: 'In (bought/made)', dataIndex: 'inQ' }, { title: 'Out (sold/used)', dataIndex: 'outQ' },
          { title: 'In stock', dataIndex: 'stock', sorter: (a, b) => a.stock - b.stock, render: (v, r) => <b>{v} {r.unit}</b> },
          { title: 'Rejected (held)', dataIndex: 'rejected', render: (v, r) => (v ? <span className="text-danger">{v} {r.unit}</span> : '—') },
          { title: 'Avg cost', dataIndex: 'avgCost', render: money }, { title: 'Value', dataIndex: 'value', sorter: (a, b) => a.value - b.value, render: money },
          { title: 'Status', dataIndex: 'status', render: (s) => <StatusBadge status={s} /> },
        ]} />
      ) : (
        <DataTable data={mv} selectable={false} columns={[
          { title: 'Date', dataIndex: 'date', render: fmtDate }, { title: 'Product', dataIndex: 'productId', sorter: false, render: (_, r) => r.product?.name },
          { title: 'Movement', dataIndex: 'type', render: (t) => <span className={`badge ${MOVE_BADGE[t]}`}>{t}</span> },
          { title: 'Ref', dataIndex: 'ref' }, { title: 'Qty', dataIndex: 'qty', render: (v, r) => `${+v.toFixed(3)} ${r.product?.unit || ''}` }, { title: 'Rate / cost', dataIndex: 'rate', render: money },
        ]} />
      )}
    </>
  );
}
