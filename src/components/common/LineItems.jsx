import { Select } from './Field';
import { lineTotal, money } from '../../services/utils';

// Editable item rows with unit (kg / pcs / ltr) shown from the chosen product.
export default function LineItems({ items, products, rateKey, onChange, hint }) {
  const set = (i, patch) => onChange(items.map((it, x) => (x === i ? { ...it, ...patch } : it)));
  const pick = (i, id) => { const p = products.find((x) => x.id === id); set(i, { productId: id, rate: p ? p[rateKey] : '' }); };
  return (
    <div className="table-responsive">
      <table className="table table-nowrap mb-2">
        <thead><tr><th style={{ minWidth: 220 }}>Product</th><th style={{ width: 120 }}>Qty</th><th style={{ width: 70 }}>Unit</th><th style={{ width: 130 }}>Rate</th><th style={{ width: 130 }}>Amount</th><th></th></tr></thead>
        <tbody>
          {items.map((it, i) => {
            const p = products.find((x) => x.id === it.productId);
            return (
              <tr key={i}>
                <td><Select value={it.productId} options={products.map((x) => ({ value: x.id, label: x.name }))} onChange={(e) => pick(i, e.target.value)} placeholder="Select product" /></td>
                <td><input className="form-control" type="number" min="0" value={it.qty} onChange={(e) => set(i, { qty: e.target.value })} /></td>
                <td><span className="badge badge-soft-info">{p?.unit || '-'}</span></td>
                <td><input className="form-control" type="number" min="0" value={it.rate} onChange={(e) => set(i, { rate: e.target.value })} />{hint && it.productId && <small className={`d-block ${hint(it).bad ? 'text-danger' : 'text-muted'}`}>{hint(it).text}</small>}</td>
                <td>{money(lineTotal(it))}</td>
                <td><button type="button" className="btn btn-icon btn-sm btn-outline-light" onClick={() => onChange(items.filter((_, x) => x !== i))}><i className="ti ti-trash text-danger"></i></button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <button type="button" className="btn btn-outline-light shadow" onClick={() => onChange([...items, { productId: '', qty: '', rate: '' }])}><i className="ti ti-plus me-1"></i>Add item</button>
    </div>
  );
}
