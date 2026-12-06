import { Select } from './Field';

// Product + quantity rows (no rate). Shows unit and how much stock is available, in red if short.
export default function QtyLines({ lines, onChange, products, stockOf, filter, placeholder = 'Select product', allowEmpty = true }) {
  const list = filter ? products.filter(filter) : products;
  const set = (i, patch) => onChange(lines.map((l, x) => (x === i ? { ...l, ...patch } : l)));
  return (
    <div>
      {lines.map((l, i) => {
        const p = products.find((x) => x.id === l.productId); const avail = p && stockOf ? stockOf(p.id) : null;
        return (
          <div className="row g-2 mb-2 align-items-center" key={i}>
            <div className="col-md-6"><Select value={l.productId} options={list.map((x) => ({ value: x.id, label: x.name }))} onChange={(e) => set(i, { productId: e.target.value })} placeholder={placeholder} /></div>
            <div className="col-md-3"><input className="form-control" type="number" min="0" step="any" placeholder="Qty" value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} /></div>
            <div className="col-md-2"><span className="badge badge-soft-info me-1">{p?.unit || '-'}</span>{avail !== null && <small className={+l.qty > avail ? 'text-danger' : 'text-muted'}>avail {+avail.toFixed(2)}</small>}</div>
            <div className="col-md-1">{(allowEmpty || lines.length > 1) && <button type="button" className="btn btn-icon btn-sm btn-outline-light" onClick={() => onChange(lines.filter((_, x) => x !== i))}><i className="ti ti-trash text-danger"></i></button>}</div>
          </div>
        );
      })}
      <button type="button" className="btn btn-outline-light shadow btn-sm" onClick={() => onChange([...lines, { productId: '', qty: '' }])}><i className="ti ti-plus me-1"></i>Add row</button>
    </div>
  );
}
