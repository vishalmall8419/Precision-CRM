import { useEffect, useState } from 'react';
import Drawer from './Drawer';
import Field, { Input, Select } from './Field';
import { PAY_MODES } from '../../config/constants';
import { KIND, WORKORDER_KIND } from '../../config/kinds';
import { money, today, num } from '../../services/utils';
import { useStore } from '../../store/StoreContext';

// Pay a due (purchase) or receive a due (sale). Creates a payment/receipt row.
export default function PaymentDrawer({ kind, bill, onClose }) {
  const { addPayment } = useStore();
  const k = kind === 'workorder' ? WORKORDER_KIND : KIND[kind];
  const [f, setF] = useState({ amount: '', mode: 'Cash', date: today(), note: '' });
  useEffect(() => { if (bill) setF({ amount: bill.due, mode: 'Cash', date: today(), note: '' }); }, [bill]);
  const save = async () => {
    const amt = Math.min(num(f.amount), bill.due);
    if (amt <= 0) return;
    if (await addPayment({ kind, refId: bill.id, amount: amt, mode: f.mode, date: f.date, note: f.note })) onClose();
  };
  return (
    <Drawer open={!!bill} onClose={onClose} title={<>{k.payVerb} payment<span className="text-danger ms-2">{bill?.no}</span></>}
      footer={<><button className="btn btn-light" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>Save payment</button></>}>
      {bill && (
        <>
          <div className="card shadow mb-3"><div className="card-body d-flex justify-content-between flex-wrap gap-2">
            <div><p className="fs-13 mb-1">{k.partyLabel}</p><h6>{bill.party?.name}</h6></div>
            <div><p className="fs-13 mb-1">Total</p><h6>{money(bill.total)}</h6></div>
            <div><p className="fs-13 mb-1">{k.paidLabel}</p><h6>{money(bill.paid)}</h6></div>
            <div><p className="fs-13 mb-1 text-danger">Balance due</p><h6 className="text-danger">{money(bill.due)}</h6></div>
          </div></div>
          <div className="row">
            <Field label="Amount" required><Input type="number" value={f.amount} max={bill.due} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
            <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
            <Field label="Payment mode"><Select value={f.mode} options={PAY_MODES.map((m) => ({ value: m, label: m }))} onChange={(e) => setF({ ...f, mode: e.target.value })} /></Field>
            <Field label="Note"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
          </div>
        </>
      )}
    </Drawer>
  );
}
