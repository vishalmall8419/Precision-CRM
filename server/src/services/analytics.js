// Dashboard numbers: time series (hour / day / week / month / year), KPIs with previous-period comparison,
// breakdowns and receivable/payable aging. Computed from the cached app state, cached again per query.
import { cached } from './cache.js';
import { loadAll } from './ops.js';
import { HttpError } from '../middleware/error.js';

const DAY = 864e5, iso = (d) => d.toISOString().slice(0, 10);
const num = (v) => (Number.isFinite(+v) ? +v : 0);
const total = (b) => b.items.reduce((s, i) => s + i.qty * i.rate, 0);
const monday = (s) => { const d = new Date(`${s}T00:00:00Z`); const w = (d.getUTCDay() + 6) % 7; return iso(new Date(d - w * DAY)); };
const keyOf = (g, date, ts) => (g === 'hour' ? String(ts || '').slice(0, 13) + ':00' : g === 'day' ? date : g === 'week' ? monday(date) : g === 'month' ? date.slice(0, 7) : date.slice(0, 4));
function buckets(g, from, to) {
  const out = [], a = new Date(`${from}T00:00:00Z`), b = new Date(`${to}T23:59:59Z`);
  if (g === 'hour') for (let t = +a; t <= +b; t += 36e5) out.push(new Date(t).toISOString().slice(0, 13) + ':00');
  else if (g === 'day') for (let t = +a; t <= +b; t += DAY) out.push(iso(new Date(t)));
  else if (g === 'week') for (let t = +new Date(`${monday(from)}T00:00:00Z`); t <= +b; t += 7 * DAY) out.push(iso(new Date(t)));
  else if (g === 'month') for (let y = a.getUTCFullYear(), m = a.getUTCMonth(); new Date(Date.UTC(y, m, 1)) <= b; m++) { if (m > 11) { m = 0; y++; } out.push(`${y}-${String(m + 1).padStart(2, '0')}`); }
  else for (let y = a.getUTCFullYear(); y <= b.getUTCFullYear(); y++) out.push(String(y));
  return out;
}
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const group = (rows, keyFn, valFns, top = 8) => { const m = new Map(); rows.forEach((r) => { const k = keyFn(r) || 'Unknown'; const e = m.get(k) || { name: k, count: 0, ...Object.fromEntries(Object.keys(valFns).map((n) => [n, 0])) }; e.count++; Object.entries(valFns).forEach(([n, f]) => { e[n] += f(r); }); m.set(k, e); }); return [...m.values()].sort((a, b) => (b.amount ?? b.qty ?? 0) - (a.amount ?? a.qty ?? 0)).slice(0, top).map((e) => ({ ...e, ...Object.fromEntries(Object.keys(valFns).map((n) => [n, +e[n].toFixed(2)])) })); };

export async function analytics({ from, to, gran = 'day' }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(to || '') || from > to) throw new HttpError(400, 'Choose a valid date range');
  if (!['hour', 'day', 'week', 'month', 'year'].includes(gran)) throw new HttpError(400, 'Invalid granularity');
  const labels = buckets(gran, from, to);
  if (labels.length > 800) throw new HttpError(400, `Too many points (${labels.length}). Pick a shorter range or a coarser view (day / week / month).`);
  return cached(`an:${from}:${to}:${gran}`, async () => {
    const D = JSON.parse(await cached('bootstrap', async () => JSON.stringify(await loadAll())));
    const cust = Object.fromEntries(D.customers.map((c) => [c.id, c])), vend = Object.fromEntries(D.vendors.map((v) => [v.id, v])), prod = Object.fromEntries(D.products.map((p) => [p.id, p]));
    const inR = (d, a = from, b = to) => d >= a && d <= b;
    // --- series ---
    const idx = Object.fromEntries(labels.map((l, i) => [l, i])); const S = Object.fromEntries(['sales', 'purchases', 'jobwork', 'cashIn', 'cashOut', 'cogs', 'produced', 'scrap', 'rejected', 'credit'].map((k) => [k, labels.map(() => 0)]));
    const add = (name, date, ts, v) => { if (!date || !inR(date)) return; const i = idx[keyOf(gran, date, ts)]; if (i !== undefined) S[name][i] += v; };
    D.sales.forEach((b) => { add('sales', b.date, b.createdAt, total(b)); add('cogs', b.date, b.createdAt, b.cogs); });
    D.purchases.forEach((b) => add('purchases', b.date, b.createdAt, total(b)));
    D.workOrders.forEach((w) => { if (w.location === 'external') add('jobwork', w.date, w.createdAt, w.charge); if (w.status === 'completed') { const d = w.completedDate || w.date; add('produced', d, w.updatedAt, sum(w.outputs, (o) => o.qty)); add('scrap', d, w.updatedAt, sum(w.scraps, (o) => o.qty)); } });
    D.payments.forEach((p) => { if (p.mode === 'Credit note') return; add(p.kind === 'sale' ? 'cashIn' : 'cashOut', p.date, p.createdAt, p.amount); });
    D.rejections.forEach((r) => { add('rejected', r.date, r.createdAt, r.qty); add('credit', r.date, r.createdAt, r.creditAmount); });
    const recovered = (r) => r.value - r.loss;
    const profit = labels.map((_, i) => +(S.sales[i] - S.cogs[i] - S.credit[i]).toFixed(2));
    // --- KPIs for any range ---
    const kpi = (a, b) => {
      const sales = D.sales.filter((x) => inR(x.date, a, b)), pur = D.purchases.filter((x) => inR(x.date, a, b)), rej = D.rejections.filter((x) => inR(x.date, a, b)), wos = D.workOrders.filter((w) => inR(w.date, a, b));
      const done = D.workOrders.filter((w) => w.status === 'completed' && inR(w.completedDate || w.date, a, b)), pays = D.payments.filter((p) => inR(p.date, a, b) && p.mode !== 'Credit note');
      const s = sum(sales, total), cogs = sum(sales, (x) => x.cogs), credit = sum(rej, (r) => r.creditAmount), soldQty = sum(sales, (x) => sum(x.items, (i) => i.qty)), rejQty = sum(rej, (r) => r.qty);
      return { sales: s, salesCount: sales.length, purchases: sum(pur, total), jobwork: sum(wos.filter((w) => w.location === 'external'), (w) => w.charge), cashIn: sum(pays.filter((p) => p.kind === 'sale'), (p) => p.amount), cashOut: sum(pays.filter((p) => p.kind !== 'sale'), (p) => p.amount),
        cogs, creditNotes: credit, profit: s - credit - cogs + sum(rej, recovered), produced: sum(done, (w) => sum(w.outputs, (o) => o.qty)), scrapQty: sum(done, (w) => sum(w.scraps, (o) => o.qty)), rejectedQty: rejQty, rejectionRate: soldQty ? +((rejQty / soldQty) * 100).toFixed(2) : 0, rejectionLoss: sum(rej, (r) => r.loss) };
    };
    const span = Math.round((new Date(to) - new Date(from)) / DAY) + 1; const pTo = iso(new Date(new Date(from) - DAY)), pFrom = iso(new Date(new Date(from) - span * DAY));
    // --- snapshot "right now" ---
    const todayS = iso(new Date()); const age = (d) => Math.floor((new Date(todayS) - new Date(d)) / DAY); const bucket = (n) => (n <= 30 ? 0 : n <= 60 ? 1 : n <= 90 ? 2 : 3);
    const aging = (rows) => { const a = [0, 0, 0, 0]; rows.forEach((r) => { if (r.due > 0) a[bucket(age(r.date))] += r.due; }); return a.map((x) => +x.toFixed(2)); };
    const salesDue = D.sales.map((b) => ({ date: b.date, due: Math.max(total(b) - b.paid, 0), id: b.id, party: cust[b.partyId]?.name, no: b.no })), purDue = D.purchases.map((b) => ({ date: b.date, due: Math.max(total(b) - b.paid, 0), party: vend[b.partyId]?.name, no: b.no }));
    const woDue = D.workOrders.filter((w) => w.due > 0).map((w) => ({ date: w.date, due: w.due, party: vend[w.vendorId]?.name, no: w.no }));
    const stockByCat = group(D.inventory, (i) => i.category, { amount: (i) => i.value }, 10);
    const sRange = D.sales.filter((x) => inR(x.date)), pRange = D.purchases.filter((x) => inR(x.date));
    const lines = (list) => list.flatMap((b) => b.items.map((i) => ({ ...i, bill: b })));
    return {
      range: { from, to, gran }, labels,
      series: { ...S, profit, scrap: S.scrap },
      kpis: kpi(from, to), previous: kpi(pFrom, pTo), previousRange: { from: pFrom, to: pTo },
      now: {
        receivable: +sum(salesDue, (x) => x.due).toFixed(2), payable: +(sum(purDue, (x) => x.due) + sum(woDue, (x) => x.due)).toFixed(2), refundDue: sum(D.rejections, (r) => r.refundDue),
        stockValue: sum(D.inventory, (i) => i.value), stockByCategory: stockByCat, lowStock: D.inventory.filter((i) => i.status !== 'In Stock').length,
        wip: D.workOrders.filter((w) => w.status === 'in_process').map((w) => ({ no: w.no, process: w.process, where: vend[w.vendorId]?.name || 'In-house', days: age(w.date), qty: sum(w.inputs, (i) => i.qty) })),
        rejectedHeld: D.rejections.filter((r) => r.status === 'received' || r.status === 'at_vendor').length, rejectedHeldValue: sum(D.rejections.filter((r) => r.status !== 'resolved'), (r) => r.value),
        agingReceivable: aging(salesDue), agingPayable: aging([...purDue, ...woDue]), topDebtors: group(salesDue.filter((x) => x.due > 0), (x) => x.party, { amount: (x) => x.due }, 6), topCreditors: group([...purDue, ...woDue].filter((x) => x.due > 0), (x) => x.party, { amount: (x) => x.due }, 6),
      },
      breakdown: {
        topCustomers: group(sRange, (b) => cust[b.partyId]?.name, { amount: total }), bySegment: group(sRange, (b) => cust[b.partyId]?.segment || 'other', { amount: total }),
        topProducts: group(lines(sRange), (i) => prod[i.productId]?.name, { qty: (i) => i.qty, amount: (i) => i.qty * i.rate }),
        topVendors: group([...pRange.map((b) => ({ v: vend[b.partyId]?.name, a: total(b) })), ...D.workOrders.filter((w) => w.location === 'external' && inR(w.date)).map((w) => ({ v: vend[w.vendorId]?.name, a: w.charge }))], (x) => x.v, { amount: (x) => x.a }),
        purchasesByCategory: group(lines(pRange), (i) => prod[i.productId]?.category, { amount: (i) => i.qty * i.rate }),
        jobworkByProcess: group(D.workOrders.filter((w) => w.location === 'external' && inR(w.date)), (w) => w.process, { amount: (w) => w.charge }),
        payModes: group(D.payments.filter((p) => inR(p.date) && p.mode !== 'Credit note'), (p) => p.mode, { amount: (p) => p.amount }),
        rejectionReasons: group(D.rejections.filter((r) => inR(r.date)), (r) => String(r.reason || 'Not given').toLowerCase().slice(0, 40), { qty: (r) => r.qty, amount: (r) => r.creditAmount }),
        rejectionByProduct: group(D.rejections.filter((r) => inR(r.date)), (r) => prod[r.productId]?.name, { qty: (r) => r.qty, amount: (r) => r.loss }),
        rejectionByDisposition: group(D.rejections.filter((r) => inR(r.date)), (r) => r.disposition || 'pending', { qty: (r) => r.qty, amount: (r) => r.value }),
        scrapByProduct: group(D.workOrders.filter((w) => w.status === 'completed' && inR(w.completedDate || w.date)).flatMap((w) => w.scraps), (s) => prod[s.productId]?.name, { qty: (s) => s.qty }),
      },
    };
  });
}
