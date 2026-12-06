import { Purchase, Sale, Payment, Counter, Product } from '../models/index.js';
import { HttpError } from '../middleware/error.js';

export const KINDS = {
  purchase: { Model: Purchase, prefix: 'PUR', partyModel: 'vendors' },
  sale: { Model: Sale, prefix: 'INV', partyModel: 'customers' },
};
export const num = (v) => (Number.isFinite(+v) ? +v : 0);
export const billTotal = (items = []) => items.reduce((s, i) => s + num(i.qty) * num(i.rate), 0);
const round2 = (n) => Math.round(n * 100) / 100;

const PREFIX = { purchase: 'PUR', sale: 'INV', workorder: 'WO', rejection: 'REJ' };
export async function nextNo(kind) {
  const prefix = PREFIX[kind];
  const c = await Counter.findOneAndUpdate({ _id: kind }, { $inc: { seq: 1 } }, { upsert: true, new: true });
  return `${prefix}-${String(c.seq).padStart(4, '0')}`;
}
// paid = sum of payments (single source of truth, no drift).
export async function paidMap(kind) {
  const pays = await Payment.find({ kind }).select('refId amount');
  const m = {};
  pays.forEach((p) => { m[String(p.refId)] = (m[String(p.refId)] || 0) + p.amount; });
  return m;
}
export const withPaid = (bill, m) => ({ ...bill.toJSON(), paid: round2(m[String(bill._id)] || 0) });
export async function paidOf(kind, id) {
  const pays = await Payment.find({ kind, refId: id }).select('amount');
  return round2(pays.reduce((s, p) => s + p.amount, 0));
}
// stock comes from the costing replay (purchases + production - consumption - sales)
export { stockMap } from './costing.js';
import { stockMap } from './costing.js';
export async function assertStock(items, { excludeSaleId } = {}) {
  const stock = await stockMap({ excludeSaleId });
  const need = {};
  items.forEach((i) => { need[String(i.productId)] = (need[String(i.productId)] || 0) + num(i.qty); });
  for (const [pid, q] of Object.entries(need)) {
    if (q > (stock[pid] || 0)) {
      const p = await Product.findById(pid).select('name unit');
      throw new HttpError(400, `Not enough stock for ${p?.name || 'product'}: available ${stock[pid] || 0} ${p?.unit || ''}, requested ${q}`);
    }
  }
}
export async function cleanItems(items = []) {
  const clean = items.filter((i) => i.productId && num(i.qty) > 0).map((i) => ({ productId: i.productId, qty: num(i.qty), rate: num(i.rate) }));
  if (!clean.length) throw new HttpError(400, 'Add at least one item with quantity');
  const found = await Product.countDocuments({ _id: { $in: clean.map((i) => i.productId) } });
  if (found !== new Set(clean.map((i) => String(i.productId))).size) throw new HttpError(400, 'One or more products not found');
  return clean;
}
export { inventoryRows as inventory } from './costing.js';
