import { useParams } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import StatusBadge from '../components/common/StatusBadge';
import { useStore } from '../store/StoreContext';
import { money, fmtDate, lineTotal } from '../services/utils';

// Invoice with every receipt (payment) given to the client + remaining balance.
export default function InvoiceViewPage() {
  const { id } = useParams(); const { sales, state, emailInvoice, whatsappInvoice, downloadInvoice } = useStore();
  const s = sales.find((x) => x.id === id);
  if (!s) return <p>Invoice not found.</p>;
  const receipts = state.payments.filter((p) => p.kind === 'sale' && p.refId === id);
  return (
    <>
      <PageHeader title={`Invoice ${s.no}`} crumbs={[{ label: 'Invoices', to: '/invoices' }]} actions={<>
        <button className="btn btn-outline-light shadow" onClick={() => downloadInvoice(id, s.no).catch((e) => alert(e.message))}><i className="ti ti-file-download me-1"></i>PDF</button>
        <button className="btn btn-outline-light shadow" onClick={async () => { const r = await emailInvoice(id); alert(r.sent ? 'Invoice PDF emailed to customer.' : `Not sent: ${r.reason}`); }}><i className="ti ti-mail me-1"></i>Email</button>
        <button className="btn btn-outline-light shadow" onClick={async () => { const r = await whatsappInvoice(id); alert(r.sent ? 'Invoice PDF sent on WhatsApp.' : `Not sent: ${r.reason}`); }}><i className="ti ti-brand-whatsapp me-1"></i>WhatsApp</button>
        <button className="btn btn-primary" onClick={() => window.print()}><i className="ti ti-printer me-1"></i>Print</button>
      </>} />
      <div className="card shadow"><div className="card-body">
        <div className="d-flex justify-content-between flex-wrap gap-3 border-bottom pb-3 mb-3">
          <div><h6 className="mb-1">Billed to</h6><p className="mb-0">{s.party?.name}</p><p className="mb-0 fs-13">{s.party?.phone} {s.party?.address}</p></div>
          <div className="text-end"><h5 className="mb-1">{s.no}</h5><p className="mb-1 fs-13">{fmtDate(s.date)}</p><StatusBadge status={s.status} /></div>
        </div>
        <div className="table-responsive"><table className="table table-nowrap"><thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th className="text-end">Amount</th></tr></thead><tbody>
          {s.lines.map((l, i) => <tr key={i}><td>{l.product?.name}</td><td>{l.qty} {l.product?.unit}</td><td>{money(l.rate)}</td><td className="text-end">{money(lineTotal(l))}</td></tr>)}
        </tbody></table></div>
        <div className="row justify-content-end"><div className="col-md-4">
          <div className="d-flex justify-content-between mb-1"><span>Total</span><b>{money(s.total)}</b></div>
          <div className="d-flex justify-content-between mb-1"><span>Received</span><b className="text-success">{money(s.paid)}</b></div>
          <div className="d-flex justify-content-between"><span>Balance due</span><b className="text-danger">{money(s.due)}</b></div>
        </div></div>
        <h6 className="mt-4">Receipts</h6>
        {receipts.length ? <ul className="list-unstyled mb-0">{receipts.map((r) => <li key={r.id} className="d-flex justify-content-between border-bottom py-2"><span>{fmtDate(r.date)} · {r.mode}</span><b>{money(r.amount)}</b></li>)}</ul> : <p className="fs-13">No payment received yet.</p>}
      </div></div>
    </>
  );
}
