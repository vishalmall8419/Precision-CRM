import { useState } from 'react';
import PageHeader from '../components/common/PageHeader';
import SheetsSyncCard from '../components/common/SheetsSyncCard';
import SmartUpload from '../components/common/SmartUpload';
import { IMPORT_TARGETS } from '../config/fields';
import { useStore } from '../store/StoreContext';
import { exportCSV, exportExcel, readFile, readGoogleSheet, templateRows } from '../services/importExport';
import { autoMapColumns } from '../services/ai';

// Import wizard: file / Google Sheet -> AI auto column-mapping -> review -> save. Works for any master entity.
export default function ImportExportPage() {
  const store = useStore();
  const [target, setTarget] = useState('products');
  const [rows, setRows] = useState([]); const [map, setMap] = useState({}); const [url, setUrl] = useState(''); const [msg, setMsg] = useState('');
  const t = IMPORT_TARGETS[target]; const headers = rows[0] ? Object.keys(rows[0]) : [];
  const load = (r) => { setRows(r); setMap(autoMapColumns(Object.keys(r[0] || {}), t.fields)); setMsg(`${r.length} rows loaded. Columns auto-matched (AI) — review below.`); };
  const onFile = async (e) => { try { const f = e.target.files[0]; if (f) load(await readFile(f)); } catch (x) { setMsg(x.message); } };
  const onSheet = async () => { try { load(await readGoogleSheet(url)); } catch (x) { setMsg(x.message); } };
  const commit = async () => {
    const out = rows.map((r) => Object.fromEntries(t.fields.map((f) => [f.key, map[f.key] ? r[map[f.key]] : ''])).valueOf()).filter((r) => r.name);
    const r = await store.bulk(target, out);
    if (r) { setMsg(`${r.inserted} ${t.label} imported${r.failed?.length ? `, ${r.failed.length} rows failed (row ${r.failed.slice(0, 5).map((x) => x.row).join(', ')}…)` : ''}.`); setRows([]); }
  };
  const dataset = { vendors: store.state.vendors, customers: store.state.customers, products: store.state.products, purchases: store.purchases.map((b) => ({ no: b.no, date: b.date, vendor: b.party?.name, total: b.total, paid: b.paid, due: b.due })), sales: store.sales.map((b) => ({ no: b.no, date: b.date, customer: b.party?.name, total: b.total, paid: b.paid, due: b.due })), stock: store.inventory.map(({ name, unit, inQ, outQ, stock, status }) => ({ name, unit, inQ, outQ, stock, status })) };
  return (
    <>
      <PageHeader title="Smart Import / Export" />
      <div className="card mb-3"><div className="card-header"><h6 className="mb-0"><i className="ti ti-sparkles me-1"></i>Smart import (AI) — give any file, data is placed automatically</h6></div><div className="card-body"><SmartUpload /></div></div>
      <SheetsSyncCard />
      <div className="row">
        <div className="col-xl-7 d-flex"><div className="card flex-fill"><div className="card-header"><h6 className="mb-0">Manual import (choose columns yourself)</h6></div><div className="card-body">
          <div className="row">
            <div className="col-md-4 mb-3"><label className="form-label">Import into</label><select className="form-select" value={target} onChange={(e) => { setTarget(e.target.value); setRows([]); }}>{Object.entries(IMPORT_TARGETS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
            <div className="col-md-8 mb-3"><label className="form-label">CSV / Excel file</label><input className="form-control" type="file" accept=".csv,.xlsx,.xls" onChange={onFile} /></div>
          </div>
          <label className="form-label">Or Google Sheet link (shared: anyone with link)</label>
          <div className="input-group mb-2"><input className="form-control" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/..." /><button className="btn btn-outline-light shadow" onClick={onSheet}>Fetch</button></div>
          <a href="#" className="fs-13" onClick={(e) => { e.preventDefault(); exportCSV(templateRows(t.fields), `${target}-template`); }}>Download blank template</a>
          {msg && <div className="alert alert-info mt-3 mb-0">{msg}</div>}
          {rows.length > 0 && <>
            <h6 className="mt-4">Column mapping <span className="badge badge-soft-primary ms-1"><i className="ti ti-sparkles"></i> AI matched</span></h6>
            <div className="row">{t.fields.map((f) => <div className="col-md-4 mb-2" key={f.key}><label className="form-label fs-13">{f.label}</label><select className="form-select" value={map[f.key] || ''} onChange={(e) => setMap({ ...map, [f.key]: e.target.value })}><option value="">— skip —</option>{headers.map((h) => <option key={h}>{h}</option>)}</select></div>)}</div>
            <div className="table-responsive"><table className="table table-nowrap"><thead><tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.slice(0, 5).map((r, i) => <tr key={i}>{headers.map((h) => <td key={h}>{String(r[h])}</td>)}</tr>)}</tbody></table></div>
            <button className="btn btn-primary" onClick={commit}>Import {rows.length} rows</button>
          </>}
        </div></div></div>
        <div className="col-xl-5 d-flex"><div className="card flex-fill"><div className="card-header"><h6 className="mb-0">Export data</h6></div><div className="card-body">
          {Object.entries(dataset).map(([k, v]) => (
            <div key={k} className="d-flex justify-content-between align-items-center border-bottom py-2"><span className="text-capitalize">{k} <small className="text-muted">({v.length})</small></span>
              <span className="d-flex gap-2"><button className="btn btn-sm btn-outline-light shadow" disabled={!v.length} onClick={() => exportExcel(v, k)}>Excel</button><button className="btn btn-sm btn-outline-light shadow" disabled={!v.length} onClick={() => exportCSV(v, k)}>CSV</button></span></div>
          ))}
          
        </div></div></div>
      </div>
    </>
  );
}
