// Describes every Google Sheet tab: columns, types, which are read-only (computed), and how DB rows map to sheet rows.
import { num } from '../billing.js';

export const EDITABLE = ['Vendors', 'Customers', 'Products', 'Purchases', 'Sales'];
export const ALL_TABS = [...EDITABLE, 'WorkOrders', 'Payments', 'Inventory', 'Sync Log'];

const c = (h, t = 's', ro = false) => ({ h, t, ro });
const PARTY = (last) => [c('ID'), c('Name'), c('Phone'), c('Email'), c('GSTIN'), c('Address'), c(last)];
const BILL = (party) => [c('ID'), c('Bill No', 's', true), c('Date', 'd'), c(party), c('Product'), c('Qty', 'n'), c('Unit', 's', true), c('Rate', 'n'), c('Amount', 'n', true), c('Bill Total', 'n', true), c('Paid', 'n'), c('Due', 'n', true), c('Status', 's', true), c('Note')];
export const COLS = {
  Vendors: PARTY('Type'), Customers: PARTY('Segment'),
  Products: [c('ID'), c('Name'), c('SKU'), c('Unit'), c('Category'), c('Purchase Rate', 'n'), c('Sale Rate', 'n'), c('Reorder Level', 'n'), c('Stock', 'n', true), c('Avg Cost', 'n', true), c('Status', 's', true)],
  WorkOrders: ['No', 'Date', 'Process', 'Where', 'Inputs', 'Outputs', 'Scrap', 'Charge', 'Paid', 'Due', 'Status'].map((h) => c(h, 's', true)),
  Purchases: BILL('Vendor'), Sales: BILL('Customer'),
  Payments: ['ID', 'Date', 'Type', 'Bill No', 'Party', 'Amount', 'Mode', 'Note'].map((h) => c(h, 's', true)),
  Inventory: ['Product', 'Category', 'Unit', 'Purchased/Produced', 'Sold/Used', 'In Stock', 'Avg Cost', 'Status', 'Stock Value'].map((h) => c(h, 's', true)),
  'Sync Log': ['Time', 'Tab', 'Reference', 'Result', 'Message'].map((h) => c(h, 's', true)),
};
export const MASTER_TABS = { Vendors: 'vendors', Customers: 'customers', Products: 'products' };
export const BILL_TABS = { Purchases: 'purchase', Sales: 'sale' };
const MASTER_FIELDS = { vendors: ['name', 'phone', 'email', 'gstin', 'address', 'kind'], customers: ['name', 'phone', 'email', 'gstin', 'address', 'segment'], products: ['name', 'sku', 'unit', 'category', 'purchaseRate', 'saleRate', 'reorderLevel'] };

// ---- cell normalisation (so "12", 12 and 12.0 compare equal; typed dates become YYYY-MM-DD) ----
const serialToISO = (n) => new Date(Date.UTC(1899, 11, 30) + n * 864e5).toISOString().slice(0, 10);
export function cell(v, t = 's') {
  if (v === undefined || v === null || v === '') return '';
  if (t === 'n') { const n = Number(v); return Number.isFinite(n) ? String(Math.round(n * 10000) / 10000) : String(v).trim(); }
  if (t === 'd') {
    if (typeof v === 'number') return serialToISO(v);
    const s = String(v).trim(); let m;
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; // DD/MM/YYYY (India)
    return s;
  }
  return String(v).trim();
}
export const blank = (row) => !row || row.every((x) => x === '' || x === undefined || x === null);
// key of the user-editable columns of a master row (ID and read-only columns left out)
export const masterKey = (tab, row) => COLS[tab].map((col, i) => (i === 0 || col.ro ? null : cell(row[i], col.t))).filter((x) => x !== null).join('\u0001');
export const masterFields = (tab, row) => {
  const coll = MASTER_TABS[tab]; const cols = COLS[tab];
  const out = {};
  MASTER_FIELDS[coll].forEach((f) => { const i = cols.findIndex((x) => x.h.replace(/ /g, '').toLowerCase() === f.toLowerCase() || x.h.toLowerCase() === { purchaseRate: 'purchase rate', saleRate: 'sale rate', reorderLevel: 'reorder level', kind: 'type' }[f]); out[f] = i >= 0 ? cell(row[i], cols[i].t) : ''; });
  return out;
};
// bill row -> comparable tuple of editable item columns
export const billItemKey = (row) => [cell(row[2], 'd'), cell(row[3]), cell(row[4]), cell(row[5], 'n'), cell(row[7], 'n'), cell(row[13])];

// ---- DB -> sheet rows ----
export function buildTables(db, inv) {
  const t = {};
  const party = (tab, list, last) => [COLS[tab].map((x) => x.h), ...list.map((p) => [p.id, p.name, p.phone || '', p.email || '', p.gstin || '', p.address || '', p[last] || ''])];
  t.Vendors = party('Vendors', db.vendors, 'kind'); t.Customers = party('Customers', db.customers, 'segment');
  const stock = Object.fromEntries(inv.map((i) => [i.id, i]));
  t.Products = [COLS.Products.map((x) => x.h), ...db.products.map((p) => [p.id, p.name, p.sku || '', p.unit, p.category || '', p.purchaseRate, p.saleRate, p.reorderLevel, stock[p.id]?.stock ?? 0, stock[p.id]?.avgCost ?? 0, stock[p.id]?.status || ''])];
  const bills = (list, parties, kind) => [COLS[kind === 'purchase' ? 'Purchases' : 'Sales'].map((x) => x.h), ...list.flatMap((b) => {
    const total = b.items.reduce((s, i) => s + i.qty * i.rate, 0), due = Math.max(total - b.paid, 0);
    const status = b.paid <= 0 ? 'Unpaid' : b.paid >= total ? 'Paid' : 'Partially Paid';
    const pname = parties.find((p) => p.id === String(b.partyId))?.name || '';
    return b.items.map((i) => { const p = db.products.find((x) => x.id === String(i.productId)); return [b.id, b.no, b.date, pname, p?.name || '', i.qty, p?.unit || '', i.rate, i.qty * i.rate, total, b.paid, due, status, b.note || '']; });
  })];
  t.Purchases = bills(db.purchases, db.vendors, 'purchase'); t.Sales = bills(db.sales, db.customers, 'sale');
  const billNo = (p) => (p.kind === 'purchase' ? db.purchases : db.sales).find((b) => b.id === String(p.refId))?.no || '';
  const pn = (p) => (p.kind === 'purchase' ? db.vendors : db.customers).find((x) => x.id === String(p.partyId))?.name || '';
  t.Payments = [COLS.Payments.map((x) => x.h), ...db.payments.map((p) => [p.id, p.date, p.kind === 'purchase' ? 'Paid to vendor' : 'Received', billNo(p), pn(p), p.amount, p.mode || '', p.note || ''])];
  t.Inventory = [COLS.Inventory.map((x) => x.h), ...inv.map((i) => [i.name, i.category || '', i.unit, i.inQ, i.outQ, i.stock, i.avgCost ?? 0, i.status, i.value])];
  const pn2 = (id) => db.products.find((x) => x.id === String(id))?.name || '';
  const lines = (l) => (l || []).map((x) => `${pn2(x.productId)} x${x.qty}`).join(', ');
  const where = (w) => (w.location === 'external' ? db.vendors.find((v) => v.id === String(w.vendorId))?.name : db.machines?.find((m) => m.id === String(w.machineId))?.name || 'In-house') || '';
  t.WorkOrders = [COLS.WorkOrders.map((x) => x.h), ...(db.workOrders || []).map((w) => [w.no, w.date, w.process + (w.platingType ? ` (${w.platingType})` : ''), where(w), lines(w.inputs), lines(w.status === 'completed' ? w.outputs : w.plannedOutputs), lines(w.scraps), w.charge, w.paid, w.due, w.status === 'completed' ? 'Completed' : 'In process'])];
  return t;
}
// ---- snapshot of what we wrote (used to tell sheet edits from CRM edits) ----
export function snapshotOf(tab, rows) {
  const body = rows.slice(1);
  if (MASTER_TABS[tab]) return { rows: Object.fromEntries(body.map((r) => [String(r[0]), masterKey(tab, r)])) };
  if (BILL_TABS[tab]) {
    const g = {};
    body.forEach((r) => { (g[r[0]] ||= { items: [], p: num(r[10]) }).items.push(billItemKey(r)); });
    return { bills: Object.fromEntries(Object.entries(g).map(([id, v]) => [id, { s: JSON.stringify(v.items), p: v.p }])) };
  }
  return {};
}
