import { billTotal, num, payStatus } from '../services/utils';
// Every page reads derived data from these pure functions => single pipeline. Stock/cost come from the server (costing engine).
export const enrich = (txns, parties, products) => txns.map((t) => {
  const total = billTotal(t.items); const paid = num(t.paid);
  return { ...t, total, paid, due: Math.max(total - paid, 0), status: payStatus(total, paid), profit: t.cogs !== undefined ? total - t.cogs : undefined, party: parties.find((p) => p.id === t.partyId), lines: t.items.map((i) => ({ ...i, product: products.find((p) => p.id === i.productId) })) };
});
export const enrichWO = (wos, vendors, machines, products) => wos.map((w) => ({
  ...w, party: vendors.find((v) => v.id === w.vendorId), machine: machines.find((m) => m.id === w.machineId),
  total: w.charge, // so PaymentDrawer can treat it like a bill
  inLines: w.inputs.map((i) => ({ ...i, product: products.find((p) => p.id === i.productId) })),
  outLines: (w.status === 'completed' ? w.outputs : w.plannedOutputs).map((i) => ({ ...i, product: products.find((p) => p.id === i.productId) })),
  scrapLines: w.scraps.map((i) => ({ ...i, product: products.find((p) => p.id === i.productId) })),
  days: w.status === 'in_process' ? Math.floor((Date.now() - new Date(w.date)) / 864e5) : 0,
}));
// Statement of account for one vendor / customer, with running balance.
export function partyLedger({ type, id, bills, workOrders = [], payments }) {
  const rows = [];
  bills.filter((b) => b.partyId === id).forEach((b) => rows.push({ date: b.date, ref: b.no, desc: type === 'vendor' ? `Purchase ${b.refNo ? `(bill ${b.refNo})` : ''}` : 'Sale / Invoice', bill: b.total, pay: 0 }));
  if (type === 'vendor') workOrders.filter((w) => w.vendorId === id && w.charge > 0).forEach((w) => rows.push({ date: w.date, ref: w.no, desc: `Job work - ${w.process}${w.platingType ? ` (${w.platingType})` : ''}`, bill: w.charge, pay: 0 }));
  payments.filter((p) => p.partyId === id).forEach((p) => rows.push({ date: p.date, ref: '', desc: `${type === 'vendor' ? 'Paid' : 'Received'} - ${p.mode || ''} ${p.note ? `(${p.note})` : ''}`, bill: 0, pay: p.amount }));
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.bill ? -1 : 1));
  let bal = 0; return rows.map((r) => { bal += r.bill - r.pay; return { ...r, balance: bal }; });
}
export const monthly = (txns) => {
  const m = {};
  txns.forEach((t) => { const k = t.date.slice(0, 7); m[k] = (m[k] || 0) + billTotal(t.items); });
  return m;
};
