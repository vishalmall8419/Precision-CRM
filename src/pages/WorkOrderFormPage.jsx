import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import Field, { Input, Select } from '../components/common/Field';
import QtyLines from '../components/common/QtyLines';
import { useStore } from '../store/StoreContext';
import { PROCESSES, PROCESS_ICON, PAY_MODES, CAT_LABEL } from '../config/constants';
import { money, today, num } from '../services/utils';

const blankLines = () => [{ productId: '', qty: '' }];
// One form for machining (CNC/BMC, in-house or job work), plating and assembly.
export default function WorkOrderFormPage() {
  const { state, inventory, saveWorkOrder } = useStore(); const nav = useNavigate();
  const [f, setF] = useState({ process: 'machining', location: 'inhouse', machineId: '', vendorId: '', platingType: 'Chrome', date: today(), inputs: blankLines(), target: { productId: '', qty: '' }, rate: '', paid: '', mode: 'Cash', note: '', done: false, outputs: blankLines(), scraps: [], completedDate: today() });
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const inv = useMemo(() => Object.fromEntries(inventory.map((i) => [i.id, i])), [inventory]);
  const stockOf = (id) => inv[id]?.stock ?? 0;
  const plating = f.process === 'plating'; const external = plating || f.location === 'external';
  const vendors = state.vendors.filter((v) => (plating ? v.kind === 'plating' : f.process === 'machining' ? v.kind === 'jobwork' : true));
  const vendorOpts = (vendors.length ? vendors : state.vendors).map((v) => ({ value: v.id, label: v.name }));
  const scrapProducts = state.products.filter((p) => p.category === 'scrap');

  const fillBom = () => {
    const t = state.products.find((p) => p.id === f.target.productId); const q = num(f.target.qty);
    if (!t || !q) return alert('Choose the product to make and quantity first.');
    if (!t.bom?.length) return alert(`"${t.name}" has no bill of materials yet. Set it from Products -> Bill of materials.`);
    set({ inputs: t.bom.map((b) => ({ productId: b.productId, qty: +(b.qty * q).toFixed(4) })), outputs: [{ productId: t.id, qty: q }] });
  };
  const outQty = f.done ? f.outputs.reduce((s, o) => s + num(o.qty), 0) : num(f.target.qty) || 0;
  const material = f.inputs.reduce((s, i) => s + num(i.qty) * (inv[i.productId]?.avgCost || 0), 0);
  const charge = num(f.rate) * (outQty || f.inputs.reduce((s, i) => s + num(i.qty), 0));
  const scrapVal = f.done ? f.scraps.reduce((s, x) => s + num(x.qty) * (state.products.find((p) => p.id === x.productId)?.saleRate || 0), 0) : 0;
  const unitCost = outQty ? Math.max(material + charge - scrapVal, 0) / outQty : 0;
  const short = f.inputs.filter((i) => i.productId && num(i.qty) > stockOf(i.productId)).map((i) => state.products.find((p) => p.id === i.productId)?.name);

  const save = async () => {
    if (external && !f.vendorId) return alert('Select the vendor.');
    const body = { process: f.process, location: external ? 'external' : 'inhouse', machineId: f.machineId || undefined, vendorId: f.vendorId || undefined, platingType: plating ? f.platingType : undefined, date: f.date,
      inputs: f.inputs.filter((i) => i.productId && num(i.qty) > 0), rate: num(f.rate), paid: num(f.paid), mode: f.mode, note: f.note,
      plannedOutputs: f.target.productId && num(f.target.qty) ? [{ productId: f.target.productId, qty: num(f.target.qty) }] : undefined, plannedQty: num(f.target.qty) || undefined };
    if (f.done && !plating) { body.outputs = f.outputs.filter((o) => o.productId && num(o.qty) > 0); body.scraps = f.scraps.filter((o) => o.productId && num(o.qty) > 0); body.completedDate = f.completedDate; }
    if (await saveWorkOrder(body)) nav('/production');
  };
  return (
    <>
      <PageHeader title="New Work Order" crumbs={[{ label: 'Work Orders', to: '/production' }]} />
      <div className="card"><div className="card-body">
        <div className="d-flex gap-2 flex-wrap mb-3">
          {Object.entries(PROCESSES).map(([k, l]) => <button key={k} type="button" className={`btn ${f.process === k ? 'btn-primary' : 'btn-outline-light shadow'}`} onClick={() => set({ process: k, location: k === 'plating' ? 'external' : f.location, done: k === 'plating' ? false : f.done })}><i className={`ti ${PROCESS_ICON[k]} me-1`}></i>{l}</button>)}
        </div>
        <div className="row">
          {!plating && <Field label="Where is the work done?" col="col-md-3"><Select value={f.location} options={[{ value: 'inhouse', label: 'In our own machine' }, { value: 'external', label: 'Outside company (job work)' }]} onChange={(e) => set({ location: e.target.value })} placeholder="" /></Field>}
          {!external && <Field label="Machine (CNC / BMC)" col="col-md-3"><Select value={f.machineId} options={state.machines.map((m) => ({ value: m.id, label: `${m.name} (${m.type})` }))} onChange={(e) => set({ machineId: e.target.value })} placeholder="Select machine" /></Field>}
          {external && <Field label={plating ? 'Plating vendor' : 'Job-work vendor'} required col="col-md-3"><Select value={f.vendorId} options={vendorOpts} onChange={(e) => set({ vendorId: e.target.value })} placeholder="Select vendor" /></Field>}
          {plating && <Field label="Plating type" required col="col-md-3"><Input list="platings" value={f.platingType} onChange={(e) => set({ platingType: e.target.value })} /><datalist id="platings"><option>Chrome</option><option>Nickel</option><option>Zinc</option><option>Black Chrome</option></datalist></Field>}
          <Field label="Date" col="col-md-3"><Input type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} /></Field>
        </div>
        {!plating && (
          <div className="border rounded p-3 mb-3 bg-light">
            <h6 className="mb-2"><i className="ti ti-wand me-1"></i>Auto-fill materials from BOM</h6>
            <div className="row g-2 align-items-end">
              <div className="col-md-5"><label className="form-label fs-13">Product to make</label><Select value={f.target.productId} options={state.products.filter((p) => p.bom?.length).map((p) => ({ value: p.id, label: p.name }))} onChange={(e) => set({ target: { ...f.target, productId: e.target.value } })} placeholder="Products having a BOM" /></div>
              <div className="col-md-3"><label className="form-label fs-13">Quantity</label><Input type="number" min="0" value={f.target.qty} onChange={(e) => set({ target: { ...f.target, qty: e.target.value } })} /></div>
              <div className="col-md-4"><button type="button" className="btn btn-outline-light shadow" onClick={fillBom}>Fill materials</button></div>
            </div>
          </div>
        )}
        <h6>Materials sent / consumed</h6>
        <QtyLines lines={f.inputs} onChange={(inputs) => set({ inputs })} products={state.products} stockOf={stockOf} placeholder={plating ? 'Product to plate' : 'Raw material / part'} allowEmpty={false} />
        {short.length > 0 && <div className="alert alert-warning mt-2 mb-0">Stock kam hai: {short.join(', ')}</div>}
        {plating && <p className="fs-13 text-muted mt-2 mb-0"><i className="ti ti-info-circle me-1"></i>The plated version (e.g. "Valve - {f.platingType}") is created automatically and added to stock when you receive the plated pieces.</p>}
        <hr />
        <div className="row">
          <Field label={external ? 'Job-work rate per piece' : 'Internal machining cost per piece (optional)'} col="col-md-3"><Input type="number" min="0" step="any" value={f.rate} onChange={(e) => set({ rate: e.target.value })} /></Field>
          {plating && <Field label="Expected pieces back" col="col-md-3"><Input type="number" min="0" value={f.target.qty} onChange={(e) => set({ target: { ...f.target, qty: e.target.value } })} /></Field>}
          {external && <><Field label="Paid now (advance)" col="col-md-3"><Input type="number" min="0" value={f.paid} onChange={(e) => set({ paid: e.target.value })} /></Field><Field label="Payment mode" col="col-md-3"><Select value={f.mode} options={PAY_MODES.map((m) => ({ value: m, label: m }))} onChange={(e) => set({ mode: e.target.value })} placeholder="" /></Field></>}
        </div>
        {!plating && (
          <div className="form-check mb-3"><input className="form-check-input" type="checkbox" id="done" checked={f.done} onChange={(e) => set({ done: e.target.checked })} /><label className="form-check-label" htmlFor="done">Work is already completed — enter output &amp; scrap now (otherwise receive it later)</label></div>
        )}
        {f.done && !plating && (
          <div className="border rounded p-3 mb-3">
            <h6>Finished output</h6>
            <QtyLines lines={f.outputs} onChange={(outputs) => set({ outputs })} products={state.products} placeholder="Product made" allowEmpty={false} />
            <h6 className="mt-3">Scrap / by-product <small className="text-muted">(saved as scrap stock)</small></h6>
            <QtyLines lines={f.scraps} onChange={(scraps) => set({ scraps })} products={state.products} filter={(p) => p.category === 'scrap'} placeholder={scrapProducts.length ? 'Scrap item' : 'Create a Scrap product first'} />
            <div className="row mt-3"><Field label="Completed on" col="col-md-3"><Input type="date" value={f.completedDate} onChange={(e) => set({ completedDate: e.target.value })} /></Field></div>
          </div>
        )}
        <Field label="Note" col="col-12"><Input value={f.note} onChange={(e) => set({ note: e.target.value })} /></Field>
        <div className="border rounded p-3 bg-light d-flex flex-wrap gap-4">
          <div><small className="text-muted d-block">Material cost (avg)</small><b>{money(material)}</b></div>
          <div><small className="text-muted d-block">{external ? 'Job-work charge' : 'Internal cost'}</small><b>{money(charge)}</b></div>
          {scrapVal > 0 && <div><small className="text-muted d-block">Scrap credit</small><b>-{money(scrapVal)}</b></div>}
          <div><small className="text-muted d-block">Estimated cost / piece</small><b className="text-primary">{outQty ? money(unitCost) : '—'}</b></div>
        </div>
        <div className="d-flex justify-content-end gap-2 mt-4"><button className="btn btn-light" onClick={() => nav('/production')}>Cancel</button><button className="btn btn-primary" onClick={save}>Save work order</button></div>
      </div></div>
    </>
  );
}
