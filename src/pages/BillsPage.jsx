import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import DataTable from '../components/common/DataTable';
import StatusBadge from '../components/common/StatusBadge';
import PartyCell from '../components/common/PartyCell';
import RowActions from '../components/common/RowActions';
import PaymentDrawer from '../components/common/PaymentDrawer';
import Drawer from '../components/common/Drawer';
import SmartUpload from '../components/common/SmartUpload';
import { KIND } from '../config/kinds';
import { useStore } from '../store/StoreContext';
import { money, fmtDate, INVOICE_ACCEPT, readInvoiceFile } from '../services/utils';

// Used for BOTH Purchases and Sales lists.
export default function BillsPage({ kind }) {
  const k = KIND[kind];
  const store = useStore();
  const nav = useNavigate();
  const [payFor, setPayFor] = useState(null); const [upload, setUpload] = useState(false);
  const [uploadingId, setUploadingId] = useState('');
  const targetIdRef = useRef('');
  const fileRef = useRef(null);
  const data = store[k.listKey];
  const exportRows = data.map((b) => ({ No: b.no, Date: b.date, [k.partyLabel]: b.party?.name, Total: b.total, [k.paidLabel]: b.paid, Due: b.due, Status: b.status }));
  const pickInvoice = (id) => { targetIdRef.current = id; fileRef.current?.click(); };
  const onPickInvoice = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    const id = targetIdRef.current;
    if (!file || !id) return;
    setUploadingId(id);
    try { await store.uploadPurchaseInvoice(id, await readInvoiceFile(file)); }
    catch (err) { alert(err.message); }
    finally { setUploadingId(''); }
  };
  const retryUpload = async (id) => {
    setUploadingId(id);
    try { await store.retryPurchaseInvoice(id); }
    finally { setUploadingId(''); }
  };
  const columns = [
    { title: 'Bill No', dataIndex: 'no', render: (v, r) => <Link className="title-name" to={`${k.path}/${r.id}`}>{v}</Link> },
    { title: 'Date', dataIndex: 'date', render: fmtDate },
    { title: k.partyLabel, dataIndex: 'partyId', sorter: (a, b) => (a.party?.name || '').localeCompare(b.party?.name || ''), render: (_, r) => <PartyCell party={r.party} to={`${k.partyPath}/${r.partyId}`} /> },
    { title: 'Items', dataIndex: 'items', sorter: false, render: (it) => it.length },
    { title: 'Total', dataIndex: 'total', sorter: (a, b) => a.total - b.total, render: money },
    { title: k.paidLabel, dataIndex: 'paid', sorter: (a, b) => a.paid - b.paid, render: money },
    { title: 'Due', dataIndex: 'due', sorter: (a, b) => a.due - b.due, render: (v) => <span className={v > 0 ? 'text-danger' : ''}>{money(v)}</span> },
    ...(kind === 'sale' ? [{ title: 'Profit', dataIndex: 'profit', sorter: (a, b) => (a.profit || 0) - (b.profit || 0), render: (v) => (v === undefined ? '—' : <span className={v < 0 ? 'text-danger' : 'text-success'}>{money(v)}</span>) }] : []),
    ...(kind === 'purchase' ? [{
      title: 'Invoice', dataIndex: 'driveUrl', sorter: false, render: (url, r) => (
        url ? <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-outline-light" title={r.driveFileName || 'Google Drive me kholein'}><i className="ti ti-brand-google-drive text-success me-1"></i>Invoice</a>
          : r.driveStatus === 'failed' ? <button type="button" className="btn btn-sm btn-outline-danger" disabled={uploadingId === r.id} onClick={() => retryUpload(r.id)} title={r.driveError || 'Upload fail hua'}><i className="ti ti-refresh me-1"></i>{uploadingId === r.id ? 'Retrying…' : 'Retry upload'}</button>
            : <button type="button" className="btn btn-sm btn-outline-light" disabled={uploadingId === r.id} onClick={() => pickInvoice(r.id)}><i className="ti ti-upload me-1"></i>{uploadingId === r.id ? 'Uploading…' : 'Upload invoice'}</button>
      ),
    }] : []),
    { title: 'Status', dataIndex: 'status', render: (s) => <StatusBadge status={s} /> },
    { title: '', dataIndex: 'id', sorter: false, render: (_, r) => (
      <RowActions actions={[
        ...(r.due > 0 ? [{ label: `${k.payVerb} due`, icon: 'ti-cash', onClick: () => setPayFor(r) }] : []),
        { label: 'View / Edit', icon: 'ti-edit', onClick: () => nav(`${k.path}/${r.id}`) },
        ...(kind === 'sale' ? [{ label: 'Invoice', icon: 'ti-file-invoice', onClick: () => nav(`/invoices/${r.id}`) }] : []),
        { label: 'Delete', icon: 'ti-trash', danger: true, onClick: () => window.confirm('Delete this bill?') && store.remove(k.coll, r.id) },
      ]} />
    ) },
  ];
  return (
    <>
      <PageHeader title={k.title} count={data.length} exportRows={exportRows} exportName={k.title}
        actions={<>{kind === 'purchase' && <button className="btn btn-outline-light shadow" onClick={() => setUpload(true)}><i className="ti ti-sparkles me-1"></i>Upload bill (AI)</button>}<Link to={`${k.path}/new`} className="btn btn-primary"><i className="ti ti-square-rounded-plus-filled me-1"></i>New {k.single}</Link></>} />
      <DataTable columns={columns} data={data} searchText={(r) => `${r.no} ${r.party?.name} ${r.status}`} />
      <PaymentDrawer kind={kind} bill={payFor} onClose={() => setPayFor(null)} />
      <Drawer open={upload} onClose={() => setUpload(false)} title="Upload supplier bill"><SmartUpload onDone={() => {}} /></Drawer>
      {kind === 'purchase' && <input ref={fileRef} type="file" hidden accept={INVOICE_ACCEPT} onChange={onPickInvoice} />}
    </>
  );
}
