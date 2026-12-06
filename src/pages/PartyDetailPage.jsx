import { Link, useParams } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import StatCard from '../components/common/StatCard';
import DataTable from '../components/common/DataTable';
import StatusBadge from '../components/common/StatusBadge';
import { PARTY, KIND } from '../config/kinds';
import { useStore } from '../store/StoreContext';
import { partyLedger } from '../store/selectors';
import { money, fmtDate } from '../services/utils';

// Account-360: statement (ledger) with running balance, bills and job work for a vendor / customer.
export default function PartyDetailPage({ type }) {
  const p = PARTY[type]; const k = KIND[p.kind]; const isVendor = type === 'vendor';
  const { id } = useParams(); const store = useStore();
  const party = store.state[p.coll].find((x) => x.id === id);
  if (!party) return <p>Not found.</p>;
  const bills = store[k.listKey].filter((b) => b.partyId === id);
  const wos = isVendor ? store.workOrders.filter((w) => w.vendorId === id) : [];
  const ledger = partyLedger({ type, id, bills, workOrders: store.workOrders, payments: store.state.payments });
  const billed = bills.reduce((a, b) => a + b.total, 0) + wos.reduce((a, w) => a + w.charge, 0);
  const paid = bills.reduce((a, b) => a + b.paid, 0) + wos.reduce((a, w) => a + w.paid, 0);
  return (
    <>
      <PageHeader title={party.name} crumbs={[{ label: p.title, to: p.path }]} exportName={`Ledger-${party.name}`} exportRows={ledger.map((l) => ({ Date: l.date, Ref: l.ref, Details: l.desc, [isVendor ? 'Bill (we owe)' : 'Invoice (they owe)']: l.bill, [isVendor ? 'Paid' : 'Received']: l.pay, Balance: l.balance }))} />
      <div className="row g-3 mb-3">
        <StatCard icon="ti-receipt" color="primary" label="Total business" value={money(billed)} sub={`${bills.length} bills${isVendor ? ` · ${wos.length} job work` : ''}`} />
        <StatCard icon="ti-cash" color="success" label={k.paidLabel} value={money(paid)} sub="Settled" />
        <StatCard icon="ti-alert-circle" color="danger" label={isVendor ? 'We owe' : 'They owe'} value={money(billed - paid)} sub="Outstanding balance" />
        <StatCard icon="ti-phone" color="info" label="Contact" value={<span className="fs-5">{party.phone || '—'}</span>} sub={party.email || party.address} />
      </div>
      <h6 className="mb-2">Ledger (statement of account)</h6>
      <DataTable selectable={false} data={ledger.map((l, i) => ({ ...l, id: i }))} columns={[
        { title: 'Date', dataIndex: 'date', render: fmtDate }, { title: 'Ref', dataIndex: 'ref' }, { title: 'Details', dataIndex: 'desc' },
        { title: isVendor ? 'Bill' : 'Invoice', dataIndex: 'bill', render: (v) => (v ? money(v) : '') }, { title: isVendor ? 'Paid' : 'Received', dataIndex: 'pay', render: (v) => (v ? <span className="text-success">{money(v)}</span> : '') },
        { title: 'Balance', dataIndex: 'balance', sorter: false, render: (v) => <b className={v > 0 ? 'text-danger' : ''}>{money(v)}</b> },
      ]} />
      <h6 className="mt-4 mb-2">Bills</h6>
      <DataTable selectable={false} data={bills} columns={[
        { title: 'Bill', dataIndex: 'no', render: (v, r) => <Link className="title-name" to={`${k.path}/${r.id}`}>{v}</Link> },
        { title: 'Date', dataIndex: 'date', render: fmtDate }, { title: 'Total', dataIndex: 'total', render: money },
        { title: k.paidLabel, dataIndex: 'paid', render: money }, { title: 'Due', dataIndex: 'due', render: money },
        { title: 'Status', dataIndex: 'status', render: (s) => <StatusBadge status={s} /> },
      ]} />
      {isVendor && wos.length > 0 && (<>
        <h6 className="mt-4 mb-2">Job work given</h6>
        <DataTable selectable={false} data={wos} columns={[
          { title: 'Order', dataIndex: 'no' }, { title: 'Date', dataIndex: 'date', render: fmtDate }, { title: 'Process', dataIndex: 'process' },
          { title: 'Charge', dataIndex: 'charge', render: money }, { title: 'Paid', dataIndex: 'paid', render: money }, { title: 'Due', dataIndex: 'due', render: money },
          { title: 'Status', dataIndex: 'status', render: (s) => <span className={`badge ${s === 'completed' ? 'badge-soft-success' : 'badge-soft-warning'}`}>{s === 'completed' ? 'Completed' : 'In process'}</span> },
        ]} />
      </>)}
    </>
  );
}
