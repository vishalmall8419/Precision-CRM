import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import DataTable from '../components/common/DataTable';
import StatCard from '../components/common/StatCard';
import RowActions from '../components/common/RowActions';
import PaymentDrawer from '../components/common/PaymentDrawer';
import ReceiveDrawer from '../components/common/ReceiveDrawer';
import PartyCell from '../components/common/PartyCell';
import { useStore } from '../store/StoreContext';
import { PROCESSES, PROCESS_LABEL, PROCESS_ICON } from '../config/constants';
import { money, fmtDate } from '../services/utils';

export default function WorkOrdersPage() {
  const store = useStore(); const { workOrders } = store;
  const [tab, setTab] = useState('all'); const [recv, setRecv] = useState(null); const [payFor, setPayFor] = useState(null);
  const data = tab === 'all' ? workOrders : tab === 'open' ? workOrders.filter((w) => w.status === 'in_process') : workOrders.filter((w) => w.process === tab);
  const open = workOrders.filter((w) => w.status === 'in_process');
  const sum = (a, k) => a.reduce((s, x) => s + x[k], 0);
  const lines = (l) => l.map((x) => `${x.product?.name || '?'} x${x.qty}`).join(', ');
  const columns = [
    { title: 'Work order', dataIndex: 'no', render: (v) => <span className="title-name">{v}</span> },
    { title: 'Date', dataIndex: 'date', render: fmtDate },
    { title: 'Process', dataIndex: 'process', render: (p, r) => <span className="badge badge-soft-primary"><i className={`ti ${PROCESS_ICON[p]} me-1`}></i>{PROCESS_LABEL[p].split(' ')[0]}{r.platingType ? ` · ${r.platingType}` : ''}</span> },
    { title: 'Where', dataIndex: 'location', sorter: false, render: (_, r) => (r.location === 'external' ? <PartyCell party={r.party} to={`/vendors/${r.vendorId}`} /> : <span>{r.machine ? `${r.machine.name} (${r.machine.type})` : 'In-house'}</span>) },
    { title: 'Sent', dataIndex: 'inLines', sorter: false, render: (l) => <small>{lines(l)}</small> },
    { title: 'Output', dataIndex: 'outLines', sorter: false, render: (l, r) => <small className={r.status === 'in_process' ? 'text-muted' : ''}>{lines(l)}{r.status === 'in_process' ? ' (expected)' : ''}</small> },
    { title: 'Scrap', dataIndex: 'scrapPct', render: (v, r) => (r.status === 'completed' ? `${v}%` : '—') },
    { title: 'Cost / pc', dataIndex: 'unitCost', render: (v, r) => (r.status === 'completed' ? money(v) : '—') },
    { title: 'Job charge', dataIndex: 'charge', render: (v, r) => (r.location === 'external' ? money(v) : '—') },
    { title: 'Due', dataIndex: 'due', sorter: (a, b) => a.due - b.due, render: (v, r) => (r.location === 'external' ? <span className={v > 0 ? 'text-danger' : ''}>{money(v)}</span> : '—') },
    { title: 'Status', dataIndex: 'status', render: (s, r) => <span className={`badge ${s === 'completed' ? 'badge-soft-success' : 'badge-soft-warning'}`}>{s === 'completed' ? 'Completed' : `In process · ${r.days}d`}</span> },
    { title: '', dataIndex: 'id', sorter: false, render: (_, r) => <RowActions actions={[
      ...(r.status === 'in_process' ? [{ label: 'Receive output', icon: 'ti-package-import', onClick: () => setRecv(r) }] : []),
      ...(r.due > 0 ? [{ label: 'Pay vendor', icon: 'ti-cash', onClick: () => setPayFor(r) }] : []),
      { label: 'Delete', icon: 'ti-trash', danger: true, onClick: () => window.confirm('Delete this work order? Stock will be reversed.') && store.deleteWorkOrder(r.id) },
    ]} /> },
  ];
  return (
    <>
      <PageHeader title="Work Orders" count={workOrders.length} exportName="WorkOrders" exportRows={workOrders.map((w) => ({ No: w.no, Date: w.date, Process: w.process, Where: w.party?.name || w.machine?.name || 'In-house', Sent: lines(w.inLines), Output: lines(w.outLines), 'Scrap %': w.scrapPct, 'Unit cost': w.unitCost, Charge: w.charge, Paid: w.paid, Due: w.due, Status: w.status }))}
        actions={<Link to="/production/new" className="btn btn-primary"><i className="ti ti-square-rounded-plus-filled me-1"></i>New Work Order</Link>} />
      <div className="row g-3 mb-3">
        <StatCard icon="ti-loader" color="warning" label="In process" value={open.length} sub={`${open.filter((w) => w.location === 'external').length} at outside vendors`} />
        <StatCard icon="ti-circle-check" color="success" label="Completed" value={workOrders.length - open.length} sub="Orders received" />
        <StatCard icon="ti-cash" color="danger" label="Job-work due" value={money(sum(workOrders, 'due'))} sub="To pay vendors" />
        <StatCard icon="ti-trash-x" color="primary" label="Scrap generated" value={money(sum(workOrders, 'scrapValue'))} sub="Recovered value" />
      </div>
      <DataTable data={data} columns={columns} selectable={false} searchText={(r) => `${r.no} ${r.process} ${r.party?.name || ''} ${lines(r.inLines)}`}
        toolbar={<div className="d-flex gap-2 flex-wrap">{[['all', 'All'], ['open', 'In process'], ...Object.entries(PROCESSES).slice(0, 3).map(([k, l]) => [k, l.split(' ')[0]])].map(([v, l]) => <button key={v} className={`btn ${tab === v ? 'btn-primary' : 'btn-outline-light shadow'}`} onClick={() => setTab(v)}>{l}</button>)}</div>} />
      <ReceiveDrawer wo={recv} onClose={() => setRecv(null)} />
      <PaymentDrawer kind="workorder" bill={payFor} onClose={() => setPayFor(null)} />
    </>
  );
}
