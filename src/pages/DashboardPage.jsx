import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import Chart from '../components/charts/Chart';
import { useStore } from '../store/StoreContext';
import { api } from '../services/api';
import { exportExcel } from '../services/importExport';
import { money, fmtDate } from '../services/utils';
import { CAT_LABEL } from '../config/constants';

const iso = (d) => d.toISOString().slice(0, 10); const addDays = (n) => iso(new Date(Date.now() + n * 864e5));
const PRESETS = [
  { k: 'today', label: 'Today', from: () => addDays(0), gran: 'hour' }, { k: '7d', label: '7 days', from: () => addDays(-6), gran: 'day' }, { k: '30d', label: '30 days', from: () => addDays(-29), gran: 'day' },
  { k: '90d', label: '90 days', from: () => addDays(-89), gran: 'week' }, { k: 'ytd', label: 'This year', from: () => `${new Date().getUTCFullYear()}-01-01`, gran: 'month' }, { k: '3y', label: '3 years', from: () => addDays(-1094), gran: 'year' },
];
const GRANS = [['hour', 'Hourly'], ['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly']];
const short = (g, l) => (g === 'hour' ? `${l.slice(8, 10)}/${l.slice(5, 7)} ${l.slice(11, 13)}h` : g === 'day' ? l.slice(5) : g === 'week' ? `wk ${l.slice(5)}` : l);
const compact = (v) => (Math.abs(v) >= 1e7 ? `${(v / 1e7).toFixed(1)}Cr` : Math.abs(v) >= 1e5 ? `${(v / 1e5).toFixed(1)}L` : Math.abs(v) >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v * 100) / 100}`);
const Box = ({ title, children, cols = 'col-xl-4', right }) => (<div className={`${cols} d-flex`}><div className="card flex-fill"><div className="card-header d-flex justify-content-between align-items-center"><h6 className="mb-0">{title}</h6>{right}</div><div className="card-body">{children}</div></div></div>);
const NoData = () => <p className="text-muted fs-13 mb-0 py-4 text-center">No data in this range.</p>;
const hbar = (items, key = 'amount', label = 'Amount') => (items?.length ? <Chart type="bar" height={Math.max(200, items.length * 38 + 40)} series={[{ name: label, data: items.map((i) => i[key]) }]} categories={items.map((i) => i.name)} options={{ plotOptions: { bar: { horizontal: true, borderRadius: 4, barHeight: '60%' } }, legend: { show: false }, yaxis: { labels: { maxWidth: 140 } }, xaxis: { labels: { formatter: compact } } }} /> : <NoData />);
const donut = (items, key = 'amount', nameMap = (n) => n) => (items?.length ? <Chart type="donut" height={260} series={items.map((i) => i[key])} options={{ labels: items.map((i) => nameMap(i.name)), legend: { position: 'bottom' }, stroke: { width: 1 }, plotOptions: { pie: { donut: { size: '62%' } } } }} /> : <NoData />);

function Kpi({ label, icon, color, value, prev, series, labels, invert, sub, fmt = money }) {
  const d = prev !== undefined && prev !== null ? (prev ? ((value - prev) / Math.abs(prev)) * 100 : value ? 100 : 0) : null; const good = d === null ? null : invert ? d <= 0 : d >= 0;
  return (
    <div className="col-xxl-2 col-xl-3 col-md-4 col-6 d-flex"><div className="card flex-fill mb-0"><div className="card-body py-3">
      <div className="d-flex align-items-center gap-2 mb-1"><span className={`avatar avatar-sm bg-${color}-subtle text-${color} border border-${color}`}><i className={`ti ${icon}`}></i></span><span className="fs-13 fw-medium">{label}</span></div>
      <h4 className="mb-0">{fmt(value)}</h4>
      <div className="d-flex align-items-center justify-content-between fs-12">
        <span className="text-muted">{sub}</span>
        {d !== null && <span className={good ? 'text-success' : 'text-danger'}><i className={`ti ${d >= 0 ? 'ti-arrow-up-right' : 'ti-arrow-down-right'}`}></i>{Math.abs(d).toFixed(0)}%</span>}
      </div>
      {series && <Chart type="area" height={42} series={[{ name: label, data: series }]} categories={labels} colors={[color === 'primary' ? '#E41E07' : color === 'success' ? '#3AB37E' : color === 'warning' ? '#FFA200' : color === 'danger' ? '#E41E07' : '#7F24E3']} options={{ chart: { sparkline: { enabled: true } }, tooltip: { enabled: false }, fill: { opacity: 0.25 }, stroke: { width: 1.5 } }} />}
    </div></div></div>
  );
}

// ONE dashboard for Admin and Super Admin. Numbers are computed (and cached) on the server for any range / hour-day-week-month-year view.
export default function DashboardPage() {
  const { state } = useStore();
  const [preset, setPreset] = useState('30d'); const [from, setFrom] = useState(addDays(-29)); const [to, setTo] = useState(addDays(0)); const [gran, setGran] = useState('day');
  const [A, setA] = useState(null); const [err, setErr] = useState(''); const [feed, setFeed] = useState([]);
  const pick = (p) => { setPreset(p.k); setFrom(p.from()); setTo(addDays(0)); setGran(p.gran); };
  useEffect(() => {
    let live = true; setErr('');
    const t = setTimeout(() => api.get(`/analytics?from=${from}&to=${to}&gran=${gran}`).then((r) => { if (live && r) setA(r); }).catch((e) => live && (setErr(e.message))), 250);
    return () => { live = false; clearTimeout(t); };
  }, [from, to, gran, state]);
  useEffect(() => { api.get('/auth/audit?limit=8').then((r) => setFeed(r || [])).catch(() => {}); }, [state]);
  useEffect(() => { const t = setInterval(() => setPreset((p) => p), 60000); return () => clearInterval(t); }, []);
  const L = useMemo(() => (A ? A.labels.map((l) => short(A.range.gran, l)) : []), [A]);
  const exportAll = () => A && exportExcel(A.labels.map((l, i) => ({ Period: l, Sales: A.series.sales[i], Purchases: A.series.purchases[i], 'Job work': A.series.jobwork[i], Profit: A.series.profit[i], 'Cash in': A.series.cashIn[i], 'Cash out': A.series.cashOut[i], Produced: A.series.produced[i], Scrap: A.series.scrap[i], Rejected: A.series.rejected[i] })), `Dashboard_${from}_to_${to}`);
  const k = A?.kpis, p = A?.previous, n = A?.now, S = A?.series, B = A?.breakdown;
  const net = A ? A.labels.map((_, i) => +(S.cashIn[i] - S.cashOut[i]).toFixed(2)) : [];

  return (
    <>
      <PageHeader title="Dashboard" actions={<>
        <div className="btn-group">{PRESETS.map((x) => <button key={x.k} className={`btn btn-sm ${preset === x.k ? 'btn-primary' : 'btn-outline-light shadow'}`} onClick={() => pick(x)}>{x.label}</button>)}</div>
        <input type="date" className="form-control" style={{ width: 140 }} value={from} max={to} onChange={(e) => { setPreset('custom'); setFrom(e.target.value); }} />
        <input type="date" className="form-control" style={{ width: 140 }} value={to} min={from} onChange={(e) => { setPreset('custom'); setTo(e.target.value); }} />
        <select className="form-select" style={{ width: 120 }} value={gran} onChange={(e) => setGran(e.target.value)}>{GRANS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <button className="btn btn-outline-light shadow" onClick={exportAll} disabled={!A}><i className="ti ti-package-export me-1"></i>Export</button></>} />
      {err && <div className="alert alert-warning">{err}</div>}
      {!A ? <p className="p-4 text-center text-muted">Loading numbers…</p> : (<>
        <p className="fs-13 text-muted">Showing <b>{fmtDate(from)}</b> to <b>{fmtDate(to)}</b> · {GRANS.find((g) => g[0] === gran)[1]} view · compared with {fmtDate(A.previousRange.from)} – {fmtDate(A.previousRange.to)}{gran === 'hour' ? ' · hours are by entry time' : ''}</p>
        <div className="row g-3 mb-3">
          <Kpi label="Sales" icon="ti-trending-up" color="success" value={k.sales} prev={p.sales} series={S.sales} labels={L} sub={`${k.salesCount} invoice${k.salesCount === 1 ? '' : 's'}`} />
          <Kpi label="Purchases" icon="ti-shopping-cart" color="purple" value={k.purchases} prev={p.purchases} series={S.purchases} labels={L} invert sub="Material bought" />
          <Kpi label="Profit" icon="ti-coin" color="primary" value={k.profit} prev={p.profit} series={S.profit} labels={L} sub="After cost & returns" />
          <Kpi label="Cash in" icon="ti-arrow-down-left" color="success" value={k.cashIn} prev={p.cashIn} series={S.cashIn} labels={L} sub="Received" />
          <Kpi label="Cash out" icon="ti-arrow-up-right" color="warning" value={k.cashOut} prev={p.cashOut} series={S.cashOut} labels={L} invert sub="Paid" />
          <Kpi label="Job-work cost" icon="ti-tool" color="info" value={k.jobwork} prev={p.jobwork} series={S.jobwork} labels={L} invert sub="Machining / plating" />
          <Kpi label="Produced" icon="ti-settings" color="primary" value={k.produced} prev={p.produced} series={S.produced} labels={L} fmt={compact} sub="pieces received" />
          <Kpi label="Scrap" icon="ti-trash-x" color="danger" value={k.scrapQty} prev={p.scrapQty} series={S.scrap} labels={L} invert fmt={compact} sub="kg / units" />
          <Kpi label="Rejected" icon="ti-arrow-back-up" color="danger" value={k.rejectedQty} prev={p.rejectedQty} series={S.rejected} labels={L} invert fmt={compact} sub={`${k.rejectionRate}% of sold`} />
          <Kpi label="Credit notes" icon="ti-receipt-refund" color="warning" value={k.creditNotes} prev={p.creditNotes} invert sub={`Loss ${money(k.rejectionLoss)}`} />
          <Kpi label="Customers owe" icon="ti-hourglass" color="warning" value={n.receivable} sub={`Refund due ${money(n.refundDue)}`} />
          <Kpi label="We owe vendors" icon="ti-alert-circle" color="danger" value={n.payable} sub="Bills + job work" />
        </div>
        <div className="row g-3 mb-3">
          <Kpi label="Stock value" icon="ti-box" color="primary" value={n.stockValue} sub={`${n.lowStock} low / out`} />
          <Kpi label="Work in process" icon="ti-loader" color="warning" value={n.wip.length} fmt={String} sub={`${n.wip.filter((w) => w.days > 7).length} older than 7 days`} />
          <Kpi label="Returns held" icon="ti-hourglass-empty" color="danger" value={n.rejectedHeld} fmt={String} sub={money(n.rejectedHeldValue)} />
          <Kpi label="Gross margin" icon="ti-percentage" color="success" value={k.sales ? ((k.sales - k.cogs) / k.sales) * 100 : 0} fmt={(v) => `${v.toFixed(1)}%`} sub="Sales − material cost" />
          <Kpi label="Avg invoice" icon="ti-receipt" color="info" value={k.salesCount ? k.sales / k.salesCount : 0} sub="Per sale" />
          <Kpi label="Net cash" icon="ti-scale" color="success" value={k.cashIn - k.cashOut} sub="In − out" />
        </div>
        <div className="row g-3 mb-3">
          <Box cols="col-xl-8" title="Sales, purchases & profit" right={<Link to="/sales" className="fs-13">Sales →</Link>}><Chart type="area" height={310} series={[{ name: 'Sales', data: S.sales }, { name: 'Purchases', data: S.purchases }, { name: 'Profit', data: S.profit }]} categories={L} options={{ yaxis: { labels: { formatter: compact } }, fill: { type: 'gradient', gradient: { opacityFrom: 0.35, opacityTo: 0.02 } } }} /></Box>
          <Box title="Stock value by category" right={<Link to="/inventory" className="fs-13">Inventory →</Link>}>{donut(n.stockByCategory, 'amount', (x) => CAT_LABEL[x] || x)}</Box>
        </div>
        <div className="row g-3 mb-3">
          <Box cols="col-xl-6" title="Cash flow (in vs out) & net"><Chart type="line" height={280} series={[{ name: 'Cash in', type: 'column', data: S.cashIn }, { name: 'Cash out', type: 'column', data: S.cashOut }, { name: 'Net', type: 'line', data: net }]} categories={L} colors={['#3AB37E', '#FFA200', '#7F24E3']} options={{ yaxis: { labels: { formatter: compact } }, stroke: { width: [0, 0, 3] } }} /></Box>
          <Box cols="col-xl-6" title="Production, scrap & rejections" right={<Link to="/production" className="fs-13">Work orders →</Link>}><Chart type="bar" height={280} series={[{ name: 'Produced', data: S.produced }, { name: 'Scrap', data: S.scrap }, { name: 'Rejected', data: S.rejected }]} categories={L} colors={['#3AB37E', '#FFA200', '#E41E07']} options={{ chart: { stacked: false }, plotOptions: { bar: { borderRadius: 3 } } }} /></Box>
        </div>
        <div className="row g-3 mb-3">
          <Box title="Top customers">{hbar(B.topCustomers)}</Box>
          <Box title="Sales by customer type">{donut(B.bySegment)}</Box>
          <Box title="Top selling products">{hbar(B.topProducts, 'amount')}</Box>
        </div>
        <div className="row g-3 mb-3">
          <Box title="Purchases by category">{donut(B.purchasesByCategory, 'amount', (x) => CAT_LABEL[x] || x)}</Box>
          <Box title="Where money goes (vendors)">{hbar(B.topVendors)}</Box>
          <Box title="Job work by process">{hbar(B.jobworkByProcess)}</Box>
        </div>
        <div className="row g-3 mb-3">
          <Box cols="col-xl-6" title="Customers owe — ageing" right={<span className="fs-13 text-muted">{money(n.receivable)}</span>}>
            <Chart type="bar" height={200} series={[{ name: 'Due', data: n.agingReceivable }]} categories={['0-30 d', '31-60 d', '61-90 d', '90+ d']} colors={['#FFA200']} options={{ legend: { show: false }, plotOptions: { bar: { borderRadius: 4, distributed: true } }, colors: ['#3AB37E', '#FFA200', '#fd7e14', '#E41E07'], yaxis: { labels: { formatter: compact } } }} />
            {n.topDebtors.map((d) => <div key={d.name} className="d-flex justify-content-between border-top py-1 fs-13"><span>{d.name}</span><b className="text-danger">{money(d.amount)}</b></div>)}</Box>
          <Box cols="col-xl-6" title="We owe vendors — ageing" right={<span className="fs-13 text-muted">{money(n.payable)}</span>}>
            <Chart type="bar" height={200} series={[{ name: 'Due', data: n.agingPayable }]} categories={['0-30 d', '31-60 d', '61-90 d', '90+ d']} options={{ legend: { show: false }, plotOptions: { bar: { borderRadius: 4, distributed: true } }, colors: ['#3AB37E', '#FFA200', '#fd7e14', '#E41E07'], yaxis: { labels: { formatter: compact } } }} />
            {n.topCreditors.map((d) => <div key={d.name} className="d-flex justify-content-between border-top py-1 fs-13"><span>{d.name}</span><b className="text-danger">{money(d.amount)}</b></div>)}</Box>
        </div>
        <div className="row g-3 mb-3">
          <Box title="Return reasons" right={<Link to="/rejections" className="fs-13">Returns →</Link>}>{hbar(B.rejectionReasons, 'qty', 'Pieces')}</Box>
          <Box title="Return decisions">{donut(B.rejectionByDisposition, 'qty', (x) => ({ restock: 'Reworked & restocked', vendor_rework: 'Rework at vendor', scrap: 'Scrapped', pending: 'Waiting' }[x] || x))}</Box>
          <Box title="Most returned products">{hbar(B.rejectionByProduct, 'qty', 'Pieces')}</Box>
        </div>
        <div className="row g-3 mb-3">
          <Box title="Work in process" right={<Link to="/production" className="fs-13">Open →</Link>}>
            {n.wip.length ? n.wip.slice(0, 8).map((w) => <div key={w.no} className="d-flex justify-content-between border-bottom py-1 fs-13"><span>{w.no} · {w.process}<small className="d-block text-muted">{w.where}</small></span><b className={w.days > 7 ? 'text-danger' : ''}>{w.days}d</b></div>) : <p className="text-muted fs-13 mb-0">Nothing pending.</p>}</Box>
          <Box title="Scrap by item">{hbar(B.scrapByProduct, 'qty', 'Scrap')}</Box>
          <Box title="Recent activity" right={<Link to="/activity" className="fs-13">All →</Link>}>
            {feed.length ? feed.map((f) => <div key={f._id} className="border-bottom py-1 fs-12"><b>{f.name || '—'}</b> <span className="badge badge-soft-info">{f.method}</span> {f.path.replace('/api/', '')}<small className="d-block text-muted">{new Date(f.at).toLocaleString()}</small></div>) : <p className="text-muted fs-13 mb-0">No activity yet.</p>}</Box>
        </div>
      </>)}
    </>
  );
}
