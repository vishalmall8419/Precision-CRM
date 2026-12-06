import { useEffect, useState } from 'react';
import Drawer from './Drawer';
import Field, { Input } from './Field';
import QtyLines from './QtyLines';
import { useStore } from '../../store/StoreContext';
import { today, num, money } from '../../services/utils';

// Receive finished pieces (and scrap) back from a job-work vendor / own machine.
export default function ReceiveDrawer({ wo, onClose }) {
  const { state, receiveWorkOrder } = useStore();
  const [f, setF] = useState({ outputs: [], scraps: [], date: today(), rate: '' });
  useEffect(() => { if (wo) setF({ outputs: wo.outLines.length ? wo.outLines.map((o) => ({ productId: o.productId, qty: o.qty || '' })) : [{ productId: '', qty: '' }], scraps: [], date: today(), rate: wo.rate || '' }); }, [wo]);
  const inQty = wo ? wo.inputs.reduce((s, i) => s + i.qty, 0) : 0; const scrapQty = f.scraps.reduce((s, x) => s + num(x.qty), 0);
  const outQty = f.outputs.reduce((s, o) => s + num(o.qty), 0);
  const save = async () => {
    const outputs = f.outputs.filter((o) => o.productId && num(o.qty) > 0); if (!outputs.length) return alert('Enter received quantity.');
    if (await receiveWorkOrder(wo.id, { outputs, scraps: f.scraps.filter((s) => s.productId && num(s.qty) > 0), completedDate: f.date, rate: f.rate })) onClose();
  };
  return (
    <Drawer open={!!wo} onClose={onClose} title={<>Receive output<span className="text-danger ms-2">{wo?.no}</span></>} footer={<><button className="btn btn-light" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>Save &amp; add to stock</button></>}>
      {wo && <>
        <p className="fs-13">Sent: {wo.inLines.map((l) => `${l.product?.name} x${l.qty}`).join(', ')}</p>
        <h6>Pieces received</h6>
        <QtyLines lines={f.outputs} onChange={(outputs) => setF({ ...f, outputs })} products={state.products} allowEmpty={false} />
        <h6 className="mt-3">Scrap returned <small className="text-muted">(optional)</small></h6>
        <QtyLines lines={f.scraps} onChange={(scraps) => setF({ ...f, scraps })} products={state.products} filter={(p) => p.category === 'scrap'} placeholder="Scrap item" />
        <div className="row mt-3">
          <Field label="Received on"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Final rate per piece"><Input type="number" min="0" step="any" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></Field>
        </div>
        <div className="border rounded p-3 bg-light fs-13">Final charge: <b>{money(num(f.rate) * outQty)}</b>{wo.location === 'external' ? '' : ' (internal cost)'} · Scrap: <b>{inQty ? ((scrapQty / inQty) * 100).toFixed(1) : 0}%</b> of material</div>
      </>}
    </Drawer>
  );
}
