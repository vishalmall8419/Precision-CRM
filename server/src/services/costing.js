// Replays every stock movement in date order to get: current stock, weighted-average cost, stock value,
// cost of each work order's output, cost of goods sold per sale, and the stock movement ledger.
import { Product, Purchase, Sale, WorkOrder, Rejection } from '../models/index.js';
import { num } from './billing.js';

const PRIORITY = { purchase: 0, wo_out: 1, wo_in: 2, sale: 3, rej_in: 4, rej_out: 5 };
export const woCharge = (wo) => (wo.location === 'external' || num(wo.rate) > 0 ? num(wo.rate) * (wo.status === 'completed' ? wo.outputs.reduce((s, o) => s + o.qty, 0) : num(wo.plannedQty)) : 0);

export async function replay({ excludeSaleId, excludeWOId, excludePurchaseId } = {}) {
  const [products, purchases, sales, wos, rejs] = await Promise.all([Product.find(), Purchase.find(), Sale.find(), WorkOrder.find(), Rejection.find()]);
  const pmap = Object.fromEntries(products.map((p) => [String(p._id), p]));
  const ev = [];
  purchases.forEach((b) => { if (String(b._id) !== String(excludePurchaseId)) ev.push({ t: 'purchase', date: b.date, at: b.createdAt, doc: b }); });
  sales.forEach((b) => { if (String(b._id) !== String(excludeSaleId)) ev.push({ t: 'sale', date: b.date, at: b.createdAt, doc: b }); });
  wos.forEach((w) => {
    if (String(w._id) === String(excludeWOId)) return;
    ev.push({ t: 'wo_out', date: w.date, at: w.createdAt, doc: w });
    if (w.status === 'completed') ev.push({ t: 'wo_in', date: w.completedDate || w.date, at: w.updatedAt, doc: w });
  });
  rejs.forEach((r) => { ev.push({ t: 'rej_in', date: r.date, at: r.createdAt, doc: r }); if (r.disposition === 'restock' || r.disposition === 'scrap') ev.push({ t: 'rej_out', date: r.resolvedDate || r.date, at: r.updatedAt, doc: r }); });
  ev.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : PRIORITY[a.t] - PRIORITY[b.t] || a.at - b.at));

  const st = {}; // pid -> { qty, value, inQ, outQ }
  const S = (pid) => (st[pid] ||= { qty: 0, value: 0, inQ: 0, outQ: 0 });
  const avg = (pid) => { const s = S(pid); return s.qty > 0.00001 ? s.value / s.qty : num(pmap[pid]?.purchaseRate); };
  const take = (pid, q) => { const a = avg(pid); const s = S(pid); s.qty -= q; s.value -= q * a; s.outQ += q; return q * a; };
  const put = (pid, q, unitCost) => { const s = S(pid); s.qty += q; s.value += q * unitCost; s.inQ += q; };
  const moves = [], woCost = {}, saleCogs = {}, saleUnit = {}, rejBucket = {}, rejInfo = {};
  const RB = (pid) => (rejBucket[pid] ||= { qty: 0, value: 0 });

  for (const e of ev) {
    const d = e.doc, id = String(d._id);
    if (e.t === 'purchase') d.items.forEach((i) => { put(String(i.productId), i.qty, i.rate); moves.push({ date: d.date, productId: String(i.productId), type: 'Purchase IN', ref: d.no, qty: i.qty, rate: i.rate }); });
    if (e.t === 'sale') { saleCogs[id] = 0; d.items.forEach((i) => { const c = take(String(i.productId), i.qty); saleCogs[id] += c; saleUnit[`${id}:${i.productId}`] = i.qty ? c / i.qty : 0; moves.push({ date: d.date, productId: String(i.productId), type: 'Sale OUT', ref: d.no, qty: i.qty, rate: i.rate }); }); }
    if (e.t === 'wo_out') { woCost[id] = { material: 0 }; d.inputs.forEach((i) => { const pid = String(i.productId);
      if (d.rejectionId) { const b = RB(pid), u = b.qty > 0 ? b.value / b.qty : 0; woCost[id].material += i.qty * u; b.qty -= i.qty; b.value -= i.qty * u; moves.push({ date: d.date, productId: pid, type: 'Rejected OUT', ref: d.no, qty: i.qty, rate: u }); return; }
      const a = avg(pid); woCost[id].material += take(pid, i.qty); moves.push({ date: d.date, productId: pid, type: 'Production OUT', ref: d.no, qty: i.qty, rate: a }); }); }
    if (e.t === 'wo_in') {
      const c = woCost[id] || { material: 0 };
      const scrapValue = d.scraps.reduce((s, x) => s + x.qty * num(pmap[String(x.productId)]?.saleRate), 0);
      const charge = woCharge(d); const outQty = d.outputs.reduce((s, o) => s + o.qty, 0);
      c.charge = charge; c.scrapValue = scrapValue; c.total = Math.max(c.material + charge - scrapValue, 0); c.unitCost = outQty > 0 ? c.total / outQty : 0; c.outQty = outQty;
      d.outputs.forEach((o) => { put(String(o.productId), o.qty, c.unitCost); moves.push({ date: d.completedDate || d.date, productId: String(o.productId), type: 'Production IN', ref: d.no, qty: o.qty, rate: c.unitCost }); });
      d.scraps.forEach((x) => { const r = num(pmap[String(x.productId)]?.saleRate); put(String(x.productId), x.qty, r); moves.push({ date: d.completedDate || d.date, productId: String(x.productId), type: 'Scrap IN', ref: d.no, qty: x.qty, rate: r }); });
    }
    if (e.t === 'rej_in') {
      const pid = String(d.productId), u = saleUnit[`${d.saleId}:${pid}`] ?? avg(pid), b = RB(pid);
      b.qty += d.qty; b.value += d.qty * u; rejInfo[id] = { unitCost: u, value: d.qty * u, loss: 0 };
      moves.push({ date: d.date, productId: pid, type: 'Rejected IN', ref: d.no, qty: d.qty, rate: u });
    }
    if (e.t === 'rej_out') {
      const pid = String(d.productId), b = RB(pid), u = rejInfo[id]?.unitCost ?? 0;
      b.qty -= d.qty; b.value -= d.qty * u;
      if (d.disposition === 'restock') { put(pid, d.qty, u + num(d.reworkRate)); rejInfo[id].loss = 0; rejInfo[id].reworkCost = d.qty * num(d.reworkRate); moves.push({ date: d.resolvedDate || d.date, productId: pid, type: 'Rework IN', ref: d.no, qty: d.qty, rate: u + num(d.reworkRate) }); }
      if (d.disposition === 'scrap' && d.scrapProductId) { const sp = String(d.scrapProductId), r = num(pmap[sp]?.saleRate); put(sp, d.scrapQty, r); rejInfo[id].loss = d.qty * u - d.scrapQty * r; moves.push({ date: d.resolvedDate || d.date, productId: sp, type: 'Scrap IN', ref: d.no, qty: d.scrapQty, rate: r }); }
    }
  }
  moves.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return { products, pmap, st, avg, woCost, saleCogs, moves, rejBucket, rejInfo };
}
export async function stockMap(opts) { const { products, st } = await replay(opts); return Object.fromEntries(products.map((p) => [String(p._id), +(st[String(p._id)]?.qty || 0).toFixed(4)])); }
export function inventoryFromReplay({ products, st, avg, rejBucket }) {
  return products.map((p) => {
    const id = String(p._id), s = st[id] || { qty: 0, value: 0, inQ: 0, outQ: 0 }; const stock = +s.qty.toFixed(4);
    return { ...p.toJSON(), inQ: s.inQ, outQ: s.outQ, stock, rejected: +(rejBucket[id]?.qty || 0).toFixed(4), avgCost: +avg(id).toFixed(2), value: +Math.max(s.value, 0).toFixed(2), status: stock <= 0 ? 'Out of Stock' : stock <= p.reorderLevel ? 'Low Stock' : 'In Stock' };
  });
}
export async function inventoryRows() { return inventoryFromReplay(await replay()); }
