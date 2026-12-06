import { useState } from 'react';
import PageHeader from '../components/common/PageHeader';
import DataTable from '../components/common/DataTable';
import PartyCell from '../components/common/PartyCell';
import { useStore } from '../store/StoreContext';
import { money, fmtDate } from '../services/utils';

export default function PaymentsPage() {
  const { state, workOrders } = useStore();
  const [tab, setTab] = useState('all');
  const all = state.payments.map((p) => {
    const party = (p.kind === 'sale' ? state.customers : state.vendors).find((x) => x.id === p.partyId);
    const bill = (p.kind === 'purchase' ? state.purchases : p.kind === 'workorder' ? workOrders : state.sales).find((x) => x.id === p.refId);
    return { ...p, party, billNo: bill?.no, direction: p.kind === 'sale' ? 'Received' : p.kind === 'workorder' ? 'Job work paid' : 'Paid out' };
  }).sort((a, b) => (a.date < b.date ? 1 : -1));
  const data = tab === 'all' ? all : all.filter((p) => p.kind === tab);
  return (
    <>
      <PageHeader title="Payments" count={data.length} exportName="Payments" exportRows={data.map((p) => ({ Date: p.date, Type: p.direction, Party: p.party?.name, Bill: p.billNo, Amount: p.amount, Mode: p.mode, Note: p.note }))} />
      <DataTable data={data} selectable={false}
        toolbar={<div className="d-flex gap-2">{[['all', 'All'], ['sale', 'Received (Sales)'], ['purchase', 'Paid (Purchases)'], ['workorder', 'Job work']].map(([v, l]) => <button key={v} className={`btn ${tab === v ? 'btn-primary' : 'btn-outline-light shadow'}`} onClick={() => setTab(v)}>{l}</button>)}</div>}
        columns={[
          { title: 'Date', dataIndex: 'date', render: fmtDate }, { title: 'Bill', dataIndex: 'billNo', render: (v) => <span className="title-name">{v}</span> },
          { title: 'Party', dataIndex: 'party', sorter: false, render: (p) => <PartyCell party={p} /> },
          { title: 'Type', dataIndex: 'direction', render: (v) => <span className={`badge ${v === 'Received' ? 'badge-soft-success' : 'badge-soft-warning'}`}>{v}</span> },
          { title: 'Amount', dataIndex: 'amount', sorter: (a, b) => a.amount - b.amount, render: money }, { title: 'Mode', dataIndex: 'mode' }, { title: 'Note', dataIndex: 'note' },
        ]} />
    </>
  );
}
