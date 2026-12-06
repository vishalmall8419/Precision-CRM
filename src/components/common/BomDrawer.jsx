import { useEffect, useState } from 'react';
import Drawer from './Drawer';
import { Select } from './Field';
import { useStore } from '../../store/StoreContext';

// Bill of materials: what goes into ONE unit of a product (e.g. 1 valve = 1 body + 2 nuts + 1 seal).
export default function BomDrawer({ product, onClose }) {
  const { state, upsert } = useStore(); const [rows, setRows] = useState([]);
  useEffect(() => { if (product) setRows((product.bom || []).map((b) => ({ ...b }))); }, [product]);
  if (!product) return <Drawer open={false} onClose={onClose} title="" />;
  const others = state.products.filter((p) => p.id !== product.id);
  const set = (i, patch) => setRows(rows.map((r, x) => (x === i ? { ...r, ...patch } : r)));
  const save = async () => { if (await upsert('products', { ...product, bom: rows.filter((r) => r.productId && +r.qty > 0) })) onClose(); };
  return (
    <Drawer open={!!product} onClose={onClose} title={<>Bill of materials<span className="text-danger ms-2">{product.name}</span></>}
      footer={<><button className="btn btn-light" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>Save BOM</button></>}>
      <p className="fs-13">Quantity needed to make <b>1 {product.unit}</b> of {product.name}. Work orders use this to auto-fill materials.</p>
      {rows.map((r, i) => {
        const p = state.products.find((x) => x.id === r.productId);
        return (
          <div className="row g-2 mb-2 align-items-center" key={i}>
            <div className="col-7"><Select value={r.productId} options={others.map((x) => ({ value: x.id, label: x.name }))} onChange={(e) => set(i, { productId: e.target.value })} placeholder="Material / part" /></div>
            <div className="col-3"><input className="form-control" type="number" min="0" step="any" value={r.qty} onChange={(e) => set(i, { qty: e.target.value })} /></div>
            <div className="col-1"><span className="badge badge-soft-info">{p?.unit || '-'}</span></div>
            <div className="col-1"><button className="btn btn-icon btn-sm btn-outline-light" onClick={() => setRows(rows.filter((_, x) => x !== i))}><i className="ti ti-trash text-danger"></i></button></div>
          </div>
        );
      })}
      <button className="btn btn-outline-light shadow" onClick={() => setRows([...rows, { productId: '', qty: '' }])}><i className="ti ti-plus me-1"></i>Add material</button>
    </Drawer>
  );
}
