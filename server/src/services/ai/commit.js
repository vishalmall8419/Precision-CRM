// Applies a (user-reviewed) plan: registers new vendors/customers/products and records the bill.
// Ledger and stock update automatically because they are derived from bills and payments.
import { HttpError } from '../../middleware/error.js';
import { Purchase } from '../../models/index.js';
import * as ops from '../ops.js';
import { num } from '../billing.js';

const partyBody = (p) => ({ name: String(p.name).trim(), phone: p.phone || '', email: p.email || '', gstin: p.gstin || '', address: p.address || '', ...(p.role === 'customer' ? { segment: p.segment } : { kind: p.kind }) });
async function ensureParty(p, report) {
  if (p.matchId) { report.matched.parties++; return p.matchId; }
  if (!p.name) throw new HttpError(400, 'Party name is missing');
  const coll = p.role === 'customer' ? 'customers' : 'vendors';
  const doc = await ops.createMaster(coll, partyBody(p)); report.created[coll]++; return String(doc._id);
}
async function ensureProduct(i, report, { purchase }) {
  if (i.matchId) { report.matched.products++; return i.matchId; }
  const doc = await ops.createMaster('products', { name: String(i.name).trim(), unit: i.unit || 'pcs', category: i.category || (purchase ? 'raw' : 'finished'), sku: i.sku, purchaseRate: purchase ? num(i.rate ?? i.purchaseRate) : num(i.purchaseRate), saleRate: purchase ? num(i.saleRate) : num(i.rate ?? i.saleRate), reorderLevel: num(i.reorderLevel) });
  report.created.products++; return String(doc._id);
}
export async function commitPlan(plan, file = null) {
  const report = { created: { vendors: 0, customers: 0, products: 0, bills: 0 }, matched: { parties: 0, products: 0 }, bill: null, warnings: [] };
  const type = plan.documentType;
  for (const p of plan.parties || []) { try { await ensureParty(p, report); } catch (e) { report.warnings.push(`${p.name}: ${e.message}`); } }
  for (const p of plan.products || []) { try { await ensureProduct(p, report, { purchase: true }); } catch (e) { report.warnings.push(`${p.name}: ${e.message}`); } }
  const billList = Array.isArray(plan.bills) && plan.bills.length ? plan.bills : ((type === 'purchase_bill' || type === 'sale_invoice') && (plan.items || []).length ? [plan] : []);
  const createdPurchases = [];
  for (const b of billList) {
    const kind = (b.documentType || type) === 'sale_invoice' ? 'sale' : 'purchase';
    if (!b.party?.name && !b.party?.matchId) throw new HttpError(400, `Choose the ${kind === 'purchase' ? 'vendor' : 'customer'} for this bill`);
    const partyId = await ensureParty({ ...b.party, role: kind === 'purchase' ? 'vendor' : 'customer' }, report);
    const items = [];
    for (const i of b.items || []) items.push({ productId: await ensureProduct(i, report, { purchase: kind === 'purchase' }), qty: num(i.qty), rate: num(i.rate) });
    const made = await ops.createBill(kind, { partyId, refNo: b.billNo, date: b.date || undefined, items, paid: num(b.paid), mode: b.paymentMode || 'AI import', note: b.notes || 'Imported with AI' }, { notify: false });
    report.created.bills++;
    report.bill = { id: made.id, no: made.no, kind };
    if (kind === 'purchase') createdPurchases.push(made.id);
  }
  if (createdPurchases.length && file?.data) {
    try {
      const driveRes = await ops.attachPurchaseInvoice(createdPurchases[0], file);
      if (driveRes) {
        if (report.bill) report.bill.drive = driveRes;
        if (driveRes.driveStatus === 'failed') report.warnings.push(`Drive upload fail: ${driveRes.driveError}`);
        if (createdPurchases.length > 1 && driveRes.driveFileId) {
          await Purchase.updateMany(
            { _id: { $in: createdPurchases.slice(1) } },
            { $set: { driveFileId: driveRes.driveFileId, driveUrl: driveRes.webViewLink || '', driveFileName: driveRes.name, driveStatus: 'uploaded', driveError: '' } }
          );
        }
      }
    } catch (e) {
      report.warnings.push(`Drive upload skip/fail: ${e.message}`);
    }
  }
  return report;
}
