import { Link, useNavigate } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import { useStore } from '../store/StoreContext';
import { money, fmtDate } from '../services/utils';

const BADGE = { Paid: 'bg-success', 'Partially Paid': 'bg-secondary', Unpaid: 'bg-danger' };

// Grid card markup copied from the template's Invoice Grid page.
export default function InvoicesPage() {
  const { sales, sendDueReminders } = useStore(); const nav = useNavigate();
  const remind = async () => { const r = await sendDueReminders(); alert(r.error || `Reminders: ${r.sent} sent of ${r.customers} customers with dues${r.skipped?.length ? `. No email for: ${r.skipped.join(', ')}` : ''}`); };
  return (
    <>
      <PageHeader title="Invoices" count={sales.length} exportName="Invoices" exportRows={sales.map((s) => ({ Invoice: s.no, Date: s.date, Customer: s.party?.name, Total: s.total, Received: s.paid, Balance: s.due, Status: s.status }))}
        actions={<><button className="btn btn-outline-light shadow" onClick={remind}><i className="ti ti-mail-forward me-1"></i>Send due reminders</button><Link to="/sales/new" className="btn btn-primary"><i className="ti ti-square-rounded-plus-filled me-1"></i>New Invoice</Link></>} />
      <div className="row">
        {sales.map((s) => (
          <div className="col-xxl-3 col-xl-4 col-md-6 d-flex" key={s.id}>
            <div className="card border shadow flex-fill"><div className="card-body">
              <div className="d-flex align-items-center justify-content-between mb-3 border-bottom pb-3">
                <div className="users-profile"><span className="badge badge-soft-info">{s.no}</span></div>
                <span className={`badge ${BADGE[s.status]}`}>{s.status}</span>
              </div>
              <div className="d-flex align-items-center mb-3">
                <span className="avatar avatar-rounded border flex-shrink-0 me-2 bg-primary-subtle text-primary justify-content-center">{s.party?.name[0]}</span>
                <h6 className="fs-14 fw-medium mb-0">{s.party?.name}</h6>
              </div>
              <div className="mb-3">
                <p className="text-default d-flex align-items-center mb-1"><i className="ti ti-report-money text-dark fs-16 me-1"></i>Total Value : <span className="text-dark ms-1">{money(s.total)}</span></p>
                <p className="text-default d-flex align-items-center mb-1"><i className="ti ti-calendar-event text-dark fs-16 me-1"></i>Date : <span className="text-dark ms-1">{fmtDate(s.date)}</span></p>
                <p className="text-default d-flex align-items-center mb-1"><i className="ti ti-calendar-stats text-dark fs-16 me-1"></i>Received : <span className="text-dark ms-1">{money(s.paid)}</span></p>
                <p className="text-default d-flex align-items-center mb-0"><i className="ti ti-calendar-stats text-dark fs-16 me-1"></i>Balance : <span className="text-dark ms-1">{money(s.due)}</span></p>
              </div>
              <button className="btn btn-outline-light shadow w-100" onClick={() => nav(`/invoices/${s.id}`)}><i className="ti ti-eye me-1"></i>View / Print</button>
            </div></div>
          </div>
        ))}
      </div>
    </>
  );
}
