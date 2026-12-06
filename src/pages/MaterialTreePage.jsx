import { useMemo, useRef, useState } from 'react';
import PageHeader from '../components/common/PageHeader';
import StatCard from '../components/common/StatCard';
import { useStore } from '../store/StoreContext';
import { money } from '../services/utils';
import { PROCESS_LABEL } from '../config/constants';

const COLW = 270, ROWH = 84, NW = 200, NH = 56;
const COLORS = { vendor: '#0DCAF0', raw: '#7F24E3', consumable: '#6f42c1', component: '#6c757d', semi: '#FFA200', finished: '#3AB37E', scrap: '#E41E07', wo: '#334155', customer: '#14b8a6' };
const fmt = (n) => +Number(n).toFixed(2);

// Material tree: follow ONE raw material from the supplier, through machining / plating / assembly, to finished goods, scrap and customers.
function buildGraph({ roots, products, purchases, workOrders, sales, vendors, customers, inventory }) {
  const nodes = new Map(), edges = new Map();
  const P = Object.fromEntries(products.map((p) => [p.id, p])); const inv = Object.fromEntries(inventory.map((i) => [i.id, i]));
  const addNode = (id, n) => { if (!nodes.has(id)) nodes.set(id, { id, ...n }); return nodes.get(id); };
  const addEdge = (a, b, qty, unit) => { const k = `${a}>${b}`; const e = edges.get(k) || { from: a, to: b, qty: 0, unit }; e.qty += qty; edges.set(k, e); };
  const prodNode = (id) => { const p = P[id]; const i = inv[id]; return addNode(`p:${id}`, { type: p?.category || 'raw', title: p?.name || '?', sub: i ? `${fmt(i.stock)} ${p.unit} in stock · ${money(i.avgCost)}` : '', badge: i?.rejected ? `↩ ${i.rejected} rejected held` : '' }); };
  const seen = new Set();
  const walk = (pid) => {
    if (seen.has(pid)) return; seen.add(pid); prodNode(pid);
    workOrders.filter((w) => w.process !== 'rework' && w.inputs.some((i) => i.productId === pid)).forEach((w) => {
      const outs = w.status === 'completed' ? w.outputs : w.plannedOutputs; const inQ = w.inputs.reduce((s, i) => s + i.qty, 0); const outQ = outs.reduce((s, o) => s + o.qty, 0);
      addNode(`w:${w.id}`, { type: 'wo', title: `${w.no} · ${PROCESS_LABEL[w.process].split(' ')[0]}${w.platingType ? ` (${w.platingType})` : ''}`, sub: `${w.party?.name || w.machine?.name || 'In-house'} · ${w.status === 'completed' ? `scrap ${w.scrapPct}% · ${money(w.unitCost)}/pc` : `in process ${w.days}d`}` });
      w.inputs.forEach((i) => { prodNode(i.productId); addEdge(`p:${i.productId}`, `w:${w.id}`, i.qty, P[i.productId]?.unit); });
      outs.forEach((o) => { prodNode(o.productId); addEdge(`w:${w.id}`, `p:${o.productId}`, o.qty, P[o.productId]?.unit); walk(o.productId); });
      w.scraps.forEach((s) => { prodNode(s.productId); addEdge(`w:${w.id}`, `p:${s.productId}`, s.qty, P[s.productId]?.unit); });
      void inQ; void outQ;
    });
    const byCust = {};
    sales.forEach((s) => s.items.filter((i) => i.productId === pid).forEach((i) => { const c = (byCust[s.partyId] ||= { qty: 0, amount: 0 }); c.qty += i.qty; c.amount += i.qty * i.rate; }));
    Object.entries(byCust).forEach(([cid, v]) => { addNode(`c:${cid}`, { type: 'customer', title: customers.find((c) => c.id === cid)?.name || 'Customer', sub: `${fmt(v.qty)} sold · ${money(v.amount)}` }); addEdge(`p:${pid}`, `c:${cid}`, v.qty, P[pid]?.unit); });
  };
  roots.forEach((rid) => {
    walk(rid);
    const byVendor = {}; purchases.forEach((b) => b.items.filter((i) => i.productId === rid).forEach((i) => { const v = (byVendor[b.partyId] ||= { qty: 0, amount: 0 }); v.qty += i.qty; v.amount += i.qty * i.rate; }));
    Object.entries(byVendor).forEach(([vid, v]) => { addNode(`v:${vid}`, { type: 'vendor', title: vendors.find((x) => x.id === vid)?.name || 'Vendor', sub: `${fmt(v.qty)} ${P[rid]?.unit} · ${money(v.amount)}` }); addEdge(`v:${vid}`, `p:${rid}`, v.qty, P[rid]?.unit); });
  });
  // levels (longest path from the left; capped so odd cycles cannot loop forever)
  const level = Object.fromEntries([...nodes.keys()].map((k) => [k, 0]));
  for (let n = 0; n < 40; n++) { let ch = false; edges.forEach((e) => { if (level[e.to] < level[e.from] + 1) { level[e.to] = level[e.from] + 1; ch = true; } }); if (!ch) break; }
  const cols = {}; nodes.forEach((n, id) => { n.level = level[id]; (cols[n.level] ||= []).push(n); });
  const order = Object.keys(cols).map(Number).sort((a, b) => a - b); const pos = {};
  order.forEach((lv) => {
    const list = cols[lv]; if (lv > 0) list.sort((a, b) => avgY(a, pos, edges) - avgY(b, pos, edges));
    list.forEach((n, i) => { n.x = 20 + lv * COLW; n.y = 20 + i * ROWH; pos[n.id] = n.y; });
  });
  const maxRows = Math.max(1, ...Object.values(cols).map((c) => c.length));
  return { nodes: [...nodes.values()], edges: [...edges.values()], width: 60 + (order.length || 1) * COLW, height: 60 + maxRows * ROWH };
}
const avgY = (n, pos, edges) => { const ys = []; edges.forEach((e) => { if (e.to === n.id && pos[e.from] !== undefined) ys.push(pos[e.from]); }); return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : 1e9; };

export default function MaterialTreePage() {
  const { state, purchases, sales, workOrders, inventory } = useStore();
  const materials = state.products.filter((p) => ['raw', 'consumable', 'component'].includes(p.category));
  const [sel, setSel] = useState('first'); const [zoom, setZoom] = useState(1); const [focus, setFocus] = useState(null); const svgRef = useRef(null);
  const rootIds = sel === 'all' ? materials.map((m) => m.id) : [sel === 'first' ? materials[0]?.id : sel].filter(Boolean);
  const g = useMemo(() => buildGraph({ roots: rootIds, products: state.products, purchases, workOrders, sales, vendors: state.vendors, customers: state.customers, inventory }), [sel, state, purchases, workOrders, sales, inventory]); // eslint-disable-line
  const N = Object.fromEntries(g.nodes.map((n) => [n.id, n]));
  // highlight = clicked node + everything upstream/downstream of it
  const lit = useMemo(() => {
    if (!focus) return null; const s = new Set([focus]);
    const go = (dir) => { const q = [focus]; while (q.length) { const c = q.pop(); g.edges.forEach((e) => { const [a, b] = dir === 'down' ? [e.from, e.to] : [e.to, e.from]; if (a === c && !s.has(b)) { s.add(b); q.push(b); } }); } };
    go('down'); go('up'); return s;
  }, [focus, g]);
  const dim = (id) => (lit && !lit.has(id) ? 0.15 : 1);
  const single = rootIds.length === 1 ? state.products.find((p) => p.id === rootIds[0]) : null; const inv = single && inventory.find((i) => i.id === single.id);
  const stats = useMemo(() => {
    if (!single) return null;
    const bought = purchases.flatMap((b) => b.items).filter((i) => i.productId === single.id).reduce((a, i) => ({ q: a.q + i.qty, v: a.v + i.qty * i.rate }), { q: 0, v: 0 });
    const woUsed = workOrders.filter((w) => w.process !== 'rework').flatMap((w) => w.inputs).filter((i) => i.productId === single.id).reduce((s, i) => s + i.qty, 0);
    const wos = workOrders.filter((w) => w.status === 'completed' && w.inputs.some((i) => i.productId === single.id));
    const scrap = wos.reduce((s, w) => s + w.scraps.reduce((a, x) => a + x.qty, 0), 0), made = wos.reduce((s, w) => s + w.outputs.reduce((a, x) => a + x.qty, 0), 0);
    const ids = new Set(g.nodes.filter((n) => n.id.startsWith('p:')).map((n) => n.id.slice(2))); const soldLines = sales.flatMap((b) => b.items).filter((i) => ids.has(i.productId) && i.productId !== single.id);
    return { bought, woUsed, scrapPct: woUsed ? (scrap / woUsed) * 100 : 0, made, sold: soldLines.reduce((s, i) => s + i.qty, 0), revenue: soldLines.reduce((s, i) => s + i.qty * i.rate, 0) };
  }, [single, g, purchases, workOrders, sales]);
  const download = () => { const blob = new Blob([new XMLSerializer().serializeToString(svgRef.current)], { type: 'image/svg+xml' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'material-tree.svg'; a.click(); };
  const curve = (a, b) => { const x1 = a.x + NW, y1 = a.y + NH / 2, x2 = b.x, y2 = b.y + NH / 2, mx = (x1 + x2) / 2; return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`; };
  const maxQ = Math.max(1, ...g.edges.map((e) => e.qty));

  return (
    <>
      <PageHeader title="Material Tree" actions={<>
        <select className="form-select" style={{ width: 240 }} value={sel === 'first' ? (materials[0]?.id || 'all') : sel} onChange={(e) => { setSel(e.target.value); setFocus(null); }}>
          <option value="all">All raw materials</option>{materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        <button className="btn btn-outline-light shadow" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.15).toFixed(2)))}><i className="ti ti-zoom-out"></i></button>
        <button className="btn btn-outline-light shadow" onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.15).toFixed(2)))}><i className="ti ti-zoom-in"></i></button>
        <button className="btn btn-outline-light shadow" onClick={download}><i className="ti ti-download me-1"></i>SVG</button></>} />
      {stats && (
        <div className="row g-3 mb-3">
          <StatCard icon="ti-shopping-cart" color="primary" label={`Bought · ${single.name}`} value={`${fmt(stats.bought.q)} ${single.unit}`} sub={money(stats.bought.v)} />
          <StatCard icon="ti-settings" color="warning" label="Sent to production" value={`${fmt(stats.woUsed)} ${single.unit}`} sub={`In stock ${fmt(inv?.stock || 0)} ${single.unit}`} />
          <StatCard icon="ti-trash-x" color="danger" label="Scrap generated" value={`${stats.scrapPct.toFixed(1)}%`} sub={`${fmt(stats.made)} pcs made`} />
          <StatCard icon="ti-currency-rupee" color="success" label="Sold from this material" value={money(stats.revenue)} sub={`${fmt(stats.sold)} units`} />
        </div>
      )}
      <div className="card"><div className="card-body">
        <div className="d-flex flex-wrap gap-3 fs-13 mb-2">{[['vendor', 'Vendor'], ['raw', 'Raw material'], ['wo', 'Work order'], ['semi', 'Semi-finished'], ['finished', 'Finished'], ['scrap', 'Scrap'], ['customer', 'Customer']].map(([k, l]) => <span key={k}><span style={{ background: COLORS[k], width: 12, height: 12, display: 'inline-block', borderRadius: 3 }} className="me-1"></span>{l}</span>)}
          <span className="ms-auto text-muted">Click a box to follow its whole chain</span></div>
        {g.nodes.length === 0 ? <p className="text-muted mb-0">No purchases or production recorded for this material yet.</p> : (
          <div style={{ overflow: 'auto', maxHeight: '70vh' }} className="border rounded">
            <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" width={g.width * zoom} height={g.height * zoom} viewBox={`0 0 ${g.width} ${g.height}`} style={{ background: 'var(--bs-body-bg)' }}>
              {g.edges.map((e) => { const a = N[e.from], b = N[e.to]; const on = !lit || (lit.has(e.from) && lit.has(e.to)); return (
                <g key={`${e.from}>${e.to}`} opacity={on ? 1 : 0.08}>
                  <path d={curve(a, b)} fill="none" stroke={COLORS[b.type === 'wo' ? a.type : b.type] || '#999'} strokeOpacity="0.55" strokeWidth={1.5 + (e.qty / maxQ) * 7} />
                  <text x={(a.x + NW + b.x) / 2} y={(a.y + b.y) / 2 + NH / 2 - 6} textAnchor="middle" fontSize="11" fill="#475569" stroke="var(--bs-body-bg)" strokeWidth="3" paintOrder="stroke">{fmt(e.qty)}{e.unit ? ` ${e.unit}` : ''}</text>
                </g>); })}
              {g.nodes.map((n) => (
                <g key={n.id} transform={`translate(${n.x},${n.y})`} opacity={dim(n.id)} style={{ cursor: 'pointer' }} onClick={() => setFocus(focus === n.id ? null : n.id)}>
                  <rect width={NW} height={NH} rx="10" fill="var(--bs-body-bg)" stroke={COLORS[n.type]} strokeWidth={focus === n.id ? 3 : 1.6} />
                  <rect width="7" height={NH} rx="3" fill={COLORS[n.type]} />
                  <text x="16" y="21" fontSize="12.5" fontWeight="600" fill="currentColor">{n.title.length > 26 ? `${n.title.slice(0, 25)}…` : n.title}</text>
                  <text x="16" y="38" fontSize="10.5" fill="#64748b">{n.sub.length > 34 ? `${n.sub.slice(0, 33)}…` : n.sub}</text>
                  {n.badge && <text x="16" y="51" fontSize="9.5" fill="#E41E07">{n.badge}</text>}
                </g>))}
            </svg>
          </div>)}
      </div></div>
    </>
  );
}
