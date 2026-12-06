// Single place for every data change. Used by the REST routes, the Google Sheet sync and the AI importer,
// so all of them follow exactly the same business rules (stock, overpayment, used-record protection).
import { Vendor, Customer, Product, Machine, Purchase, Sale, Payment, WorkOrder, Rejection } from '../models/index.js';
import { HttpError } from '../middleware/error.js';
import { KINDS, num, billTotal, nextNo, paidMap, withPaid, paidOf, assertStock, cleanItems, stockMap } from './billing.js';
import { replay, inventoryRows, inventoryFromReplay, woCharge } from './costing.js';
import { sendInvoice } from './invoice.js';
import path from 'path';
import { getDriveStatus, validateInvoiceFile, buildFolderPath, buildInvoiceName, uploadInvoice, renameFile, trashFile } from './drive.js';

const today = () => new Date().toISOString().slice(0, 10);
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
const plain = (x) => JSON.parse(JSON.stringify(x));

// ---------- everything the app needs in one call ----------
export async function loadAll() {
  const [vendors, customers, products, machines, purchases, sales, workOrders, rejections, payments, pm, sm, wm, rep] = await Promise.all([
    Vendor.find().sort('name'), Customer.find().sort('name'), Product.find().sort('name'), Machine.find().sort('name'), Purchase.find().sort('date'), Sale.find().sort('date'), WorkOrder.find().sort('date'), Rejection.find().sort('date'), Payment.find().sort('date'),
    paidMap('purchase'), paidMap('sale'), paidMap('workorder'), replay(),
  ]);
  const inventory = inventoryFromReplay(rep); // one pass over the data (no second replay)
  const woById = Object.fromEntries(workOrders.map((w) => [String(w._id), w]));
  const wos = workOrders.map((w) => {
    const id = String(w._id), c = rep.woCost[id] || {}, charge = w.location === 'external' ? woCharge(w) : 0, paid = wm[id] || 0;
    const inQty = w.inputs.reduce((s, i) => s + i.qty, 0), scrapQty = w.scraps.reduce((s, i) => s + i.qty, 0);
    return { ...w.toJSON(), charge, paid: +paid.toFixed(2), due: Math.max(charge - paid, 0), internalCost: w.location === 'inhouse' ? woCharge(w) : 0, materialCost: c.material || 0, unitCost: c.unitCost || 0, scrapValue: c.scrapValue || 0, scrapPct: inQty ? +((scrapQty / inQty) * 100).toFixed(1) : 0 };
  });
  const rejs = rejections.map((r) => {
    const id = String(r._id), info = rep.rejInfo[id] || {}, wo = r.workOrderId ? woById[String(r.workOrderId)] : null;
    const status = !r.disposition ? 'received' : r.disposition === 'vendor_rework' && wo?.status !== 'completed' ? 'at_vendor' : 'resolved';
    return { ...r.toJSON(), status, unitCost: +(info.unitCost || 0).toFixed(2), value: +(info.value || 0).toFixed(2), loss: +(info.loss || 0).toFixed(2), reworkCost: +(info.reworkCost || 0).toFixed(2) };
  });
  return { vendors, customers, products, machines, purchases: purchases.map((b) => withPaid(b, pm)), sales: sales.map((b) => ({ ...withPaid(b, sm), cogs: +(rep.saleCogs[String(b._id)] || 0).toFixed(2) })), workOrders: wos, rejections: rejs, payments, inventory, movements: rep.moves };
}
export { inventoryRows as inventory };

// ---------- master data ----------
export const MASTER = {
  vendors: { Model: Vendor, fields: ['name', 'phone', 'email', 'gstin', 'address', 'kind'], used: async (id) => (await Purchase.exists({ partyId: id })) || (await WorkOrder.exists({ vendorId: id })) },
  customers: { Model: Customer, fields: ['name', 'phone', 'email', 'gstin', 'address', 'segment'], used: async (id) => (await Sale.exists({ partyId: id })) || (await Rejection.exists({ customerId: id })) },
  products: { Model: Product, fields: ['name', 'sku', 'unit', 'category', 'purchaseRate', 'saleRate', 'reorderLevel', 'bom'], used: async (id) => (await Purchase.exists({ 'items.productId': id })) || (await Sale.exists({ 'items.productId': id })) || (await WorkOrder.exists({ $or: [{ 'inputs.productId': id }, { 'outputs.productId': id }, { 'scraps.productId': id }] })) || (await Rejection.exists({ $or: [{ productId: id }, { scrapProductId: id }] })) || (await Product.exists({ 'bom.productId': id })) },
  machines: { Model: Machine, fields: ['name', 'type', 'note'], used: (id) => WorkOrder.exists({ machineId: id }) },
};
const UNIT_ALIAS = { kg: 'kg', kgs: 'kg', kilogram: 'kg', pcs: 'pcs', pc: 'pcs', piece: 'pcs', pieces: 'pcs', nos: 'pcs', no: 'pcs', ltr: 'ltr', l: 'ltr', litre: 'ltr', liter: 'ltr', ltrs: 'ltr', mtr: 'mtr', m: 'mtr', meter: 'mtr', metre: 'mtr', set: 'set', sets: 'set', box: 'box', boxes: 'box' };
const CAT_ALIAS = { raw: 'raw', 'raw material': 'raw', rawmaterial: 'raw', material: 'raw', consumable: 'consumable', lubricant: 'consumable', oil: 'consumable', component: 'component', part: 'component', parts: 'component', 'small part': 'component', semi: 'semi', 'semi finished': 'semi', 'semi-finished': 'semi', semifinished: 'semi', finished: 'finished', 'finished goods': 'finished', product: 'finished', valve: 'finished', scrap: 'scrap' };
const KIND_ALIAS = { material: 'material', supplier: 'material', jobwork: 'jobwork', 'job work': 'jobwork', machining: 'jobwork', plating: 'plating', trading: 'trading', other: 'other' };
const SEG_ALIAS = { retailer: 'retailer', wholesaler: 'wholesaler', company: 'company', dealer: 'dealer', scrap: 'scrap', 'scrap dealer': 'scrap', other: 'other' };
const low = (v) => String(v ?? '').toLowerCase().trim();
export const normalizeMaster = (coll, row) => {
  const o = pick(row, MASTER[coll].fields);
  if (coll === 'products') {
    if (o.unit !== undefined) o.unit = UNIT_ALIAS[low(o.unit)] || o.unit;
    if (o.category !== undefined) o.category = CAT_ALIAS[low(o.category)] || (o.category === '' ? undefined : o.category);
    ['purchaseRate', 'saleRate', 'reorderLevel'].forEach((k) => { if (o[k] !== undefined) o[k] = num(o[k]); });
    if (o.bom !== undefined) o.bom = (Array.isArray(o.bom) ? o.bom : []).filter((b) => b.productId && num(b.qty) > 0).map((b) => ({ productId: b.productId, qty: num(b.qty) }));
  }
  if (coll === 'vendors' && o.kind !== undefined) o.kind = KIND_ALIAS[low(o.kind)] || (o.kind === '' ? undefined : o.kind);
  if (coll === 'customers' && o.segment !== undefined) o.segment = SEG_ALIAS[low(o.segment)] || (o.segment === '' ? undefined : o.segment);
  Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]);
  return o;
};
export const createMaster = (coll, row) => MASTER[coll].Model.create(normalizeMaster(coll, row));
export async function updateMaster(coll, id, row) {
  const doc = await MASTER[coll].Model.findByIdAndUpdate(id, normalizeMaster(coll, row), { new: true, runValidators: true });
  if (!doc) throw new HttpError(404, 'Not found'); return doc;
}
export async function deleteMaster(coll, id) {
  if (await MASTER[coll].used(id)) throw new HttpError(409, 'Cannot delete: it is used in bills / production. Edit it instead.');
  await MASTER[coll].Model.findByIdAndDelete(id);
}

// ---------- purchase & sale bills ----------
export async function attachPurchaseInvoice(purchaseId, fileObj, { strictDriveReady = false } = {}) {
  const status = getDriveStatus();
  if (!status.ready) {
    if (strictDriveReady) throw new HttpError(400, status.reason);
    return null;
  }
  const { buffer, mime, ext } = validateInvoiceFile(fileObj);
  const bill = await Purchase.findById(purchaseId);
  if (!bill) throw new HttpError(404, 'Purchase bill nahi mila');
  const vendor = await Vendor.findById(bill.partyId);
  const total = billTotal(bill.items);
  const folderPath = buildFolderPath(bill.date);
  const name = buildInvoiceName({ date: bill.date, vendorName: vendor?.name, billNo: bill.refNo || bill.no, total, ext });
  try {
    const uploaded = await uploadInvoice({ buffer, mime, name, folderPath });
    if (bill.driveFileId && bill.driveFileId !== uploaded.id) {
      trashFile(bill.driveFileId).catch((e) => console.error('[drive] old file trash failed:', e.message));
    }
    await Purchase.findByIdAndUpdate(purchaseId, {
      $set: { driveFileId: uploaded.id, driveUrl: uploaded.webViewLink || '', driveFileName: uploaded.name, driveStatus: 'uploaded', driveError: '' },
      $unset: { drivePendingFile: 1 },
    });
    return { ...uploaded, driveStatus: 'uploaded' };
  } catch (err) {
    console.error('[drive] invoice upload failed:', err.message);
    const set = { driveStatus: 'failed', driveError: err.message };
    if (buffer.length <= 10 * 1024 * 1024) {
      set.drivePendingFile = { filename: fileObj.filename, mime, data: buffer.toString('base64') };
    }
    await Purchase.findByIdAndUpdate(purchaseId, { $set: set });
    return { driveStatus: 'failed', driveError: err.message };
  }
}

export async function retryPurchaseInvoice(purchaseId, fileObj) {
  const status = getDriveStatus();
  if (!status.ready) throw new HttpError(400, status.reason);
  const bill = await Purchase.findById(purchaseId).select('+drivePendingFile');
  if (!bill) throw new HttpError(404, 'Purchase bill nahi mila');
  const source = fileObj?.data ? fileObj : bill.drivePendingFile;
  if (!source?.data) throw new HttpError(400, 'Retry ke liye original file nahi mili, kripya file dobara select karein');
  const res = await attachPurchaseInvoice(purchaseId, source, { strictDriveReady: true });
  if (res?.driveStatus === 'failed') throw new HttpError(502, `Drive upload fail hua: ${res.driveError}`);
  return res;
}

export async function createBill(kind, b, { notify = true } = {}) {
  const { Model, partyModel } = KINDS[kind];
  if (!(await MASTER[partyModel].Model.exists({ _id: b.partyId }))) throw new HttpError(400, 'Select a valid party');
  if (kind === 'purchase' && b.invoiceFile?.data && getDriveStatus().ready) validateInvoiceFile(b.invoiceFile);
  const items = await cleanItems(b.items);
  const total = billTotal(items), paid = num(b.paid);
  if (paid < 0 || paid > total + 0.001) throw new HttpError(400, 'Paid amount cannot exceed the bill total');
  if (b.refNo && (await Model.exists({ partyId: b.partyId, refNo: String(b.refNo).trim() }))) throw new HttpError(409, `Bill ${b.refNo} from this party is already recorded`);
  if (kind === 'sale') await assertStock(items);
  const bill = await Model.create({ no: await nextNo(kind), refNo: b.refNo ? String(b.refNo).trim() : undefined, date: b.date || today(), partyId: b.partyId, items, mode: b.mode, note: b.note });
  if (paid > 0) await Payment.create({ date: bill.date, kind, refId: bill._id, partyId: bill.partyId, amount: paid, mode: b.mode, note: 'Paid at billing' });
  let drive = null;
  if (kind === 'purchase' && b.invoiceFile?.data) {
    drive = await attachPurchaseInvoice(bill._id, b.invoiceFile);
  }
  const freshBill = drive ? await Model.findById(bill._id) : bill;
  // New sale: invoice PDF goes to the customer automatically (email + WhatsApp) unless switched off.
  const sent = kind === 'sale' && notify ? await sendInvoice(bill._id, { email: b.emailInvoice !== false, whatsapp: b.whatsappInvoice !== false }) : undefined;
  return { ...freshBill.toJSON(), paid, notify: sent, drive };
}
export async function updateBill(kind, id, b) {
  const { Model, partyModel } = KINDS[kind];
  const bill = await Model.findById(id);
  if (!bill) throw new HttpError(404, 'Not found');
  const items = await cleanItems(b.items);
  const paid = await paidOf(kind, bill._id);
  if (billTotal(items) + 0.001 < paid) throw new HttpError(400, `Total cannot be less than amount already ${kind === 'sale' ? 'received' : 'paid'} (${paid})`);
  if (!(await MASTER[partyModel].Model.exists({ _id: b.partyId }))) throw new HttpError(400, 'Select a valid party');
  if (kind === 'sale') await assertStock(items, { excludeSaleId: bill._id });
  const old = bill.toObject();
  Object.assign(bill, { date: b.date || bill.date, partyId: b.partyId, ...(b.refNo !== undefined ? { refNo: String(b.refNo).trim() || undefined } : {}), items, mode: b.mode ?? bill.mode, note: b.note });
  await bill.save();
  if (kind === 'purchase' && Object.values(await stockMap()).some((v) => v < -0.0001)) {
    Object.assign(bill, { items: old.items }); await bill.save();
    throw new HttpError(400, 'Cannot reduce this purchase: stock already used or sold would go negative');
  }
  await Payment.updateMany({ kind, refId: bill._id }, { partyId: bill.partyId });
  if (kind === 'purchase' && bill.driveFileId && getDriveStatus().ready) {
    try {
      const vendor = await Vendor.findById(bill.partyId);
      const ext = path.extname(bill.driveFileName || '.pdf').replace(/^\./, '') || 'pdf';
      const newName = buildInvoiceName({ date: bill.date, vendorName: vendor?.name, billNo: bill.refNo || bill.no, total: billTotal(bill.items), ext });
      const stripDup = (n) => n.replace(/(_\d+)?(\.[^.]+)$/, '$2');
      if (stripDup(bill.driveFileName || '') !== newName) {
        const renamed = await renameFile(bill.driveFileId, newName);
        if (renamed?.name) {
          bill.driveFileName = renamed.name;
          if (renamed.webViewLink) bill.driveUrl = renamed.webViewLink;
          await bill.save();
        }
      }
    } catch (e) { console.error('[drive] rename on purchase update failed:', e.message); }
  }
  return { ...bill.toJSON(), paid };
}
export async function deleteBill(kind, id) {
  const { Model } = KINDS[kind];
  const bill = await Model.findById(id);
  if (!bill) throw new HttpError(404, 'Not found');
  if (kind === 'purchase' && Object.values(await stockMap({ excludePurchaseId: bill._id })).some((v) => v < -0.0001)) throw new HttpError(400, 'Cannot delete: items from this purchase are already used or sold');
  await bill.deleteOne();
  await Payment.deleteMany({ kind, refId: bill._id });
  if (kind === 'purchase' && bill.driveFileId && getDriveStatus().ready) {
    trashFile(bill.driveFileId).catch((e) => console.error('[drive] trash on purchase delete failed:', e.message));
  }
}

// ---------- work orders (machining / plating / assembly, in-house or job work) ----------
const cleanLines = async (lines = [], { allowZero = false, label = 'items' } = {}) => {
  const out = lines.filter((l) => l.productId && (allowZero ? num(l.qty) >= 0 : num(l.qty) > 0)).map((l) => ({ productId: l.productId, qty: num(l.qty) }));
  const ids = [...new Set(out.map((l) => String(l.productId)))];
  if (ids.length && (await Product.countDocuments({ _id: { $in: ids } })) !== ids.length) throw new HttpError(400, `Some ${label} products were not found`);
  return out;
};
async function ensureVariant(inputId, platingType) {
  const base = await Product.findById(inputId); if (!base) throw new HttpError(400, 'Input product not found');
  const name = `${base.name} - ${platingType}`;
  const found = await Product.findOne({ name }); if (found) return found;
  return Product.create({ name, sku: base.sku ? `${base.sku}-${platingType.slice(0, 3).toUpperCase()}` : undefined, unit: base.unit, category: base.category === 'semi' ? 'semi' : 'finished', purchaseRate: base.purchaseRate, saleRate: base.saleRate, reorderLevel: base.reorderLevel, bom: [] });
}
export async function createWorkOrder(b) {
  if (!['machining', 'plating', 'assembly', 'other'].includes(b.process)) throw new HttpError(400, 'Invalid process');
  const location = b.process === 'plating' ? 'external' : b.location === 'external' ? 'external' : 'inhouse';
  if (location === 'external' && !(await Vendor.exists({ _id: b.vendorId }))) throw new HttpError(400, 'Select the job-work vendor');
  if (b.machineId && !(await Machine.exists({ _id: b.machineId }))) throw new HttpError(400, 'Machine not found');
  const inputs = await cleanLines(b.inputs, { label: 'input' });
  if (!inputs.length) throw new HttpError(400, 'Add at least one input material');
  await assertStock(inputs);
  let plannedOutputs = await cleanLines(b.plannedOutputs || b.outputs, { allowZero: true, label: 'output' });
  const platingType = b.process === 'plating' ? String(b.platingType || '').trim() : undefined;
  if (b.process === 'plating') {
    if (!platingType) throw new HttpError(400, 'Enter plating type (Chrome / Nickel ...)');
    if (!plannedOutputs.length) { plannedOutputs = []; for (const i of inputs) plannedOutputs.push({ productId: (await ensureVariant(i.productId, platingType))._id, qty: i.qty }); } // auto plated variant
  }
  const outputs = (b.outputs || []).length ? await cleanLines(b.outputs, { label: 'output' }) : [];
  const done = outputs.length > 0;
  const wo = await WorkOrder.create({
    no: await nextNo('workorder'), date: b.date || today(), process: b.process, location, machineId: location === 'inhouse' ? b.machineId : undefined, vendorId: location === 'external' ? b.vendorId : undefined, platingType,
    inputs, outputs, scraps: done ? await cleanLines(b.scraps, { label: 'scrap' }) : [], plannedOutputs, plannedQty: num(b.plannedQty) || plannedOutputs.reduce((s, o) => s + o.qty, 0) || outputs.reduce((s, o) => s + o.qty, 0),
    rate: num(b.rate), status: done ? 'completed' : 'in_process', completedDate: done ? (b.completedDate || b.date || today()) : undefined, mode: b.mode, note: b.note,
  });
  const charge = wo.location === 'external' ? woCharge(wo) : 0, paid = num(b.paid);
  if (paid > 0) {
    if (!charge) throw new HttpError(400, 'Set the job-work rate before paying');
    if (paid > charge + 0.001) { await wo.deleteOne(); throw new HttpError(400, 'Paid amount cannot exceed the job-work charge'); }
    await Payment.create({ date: wo.date, kind: 'workorder', refId: wo._id, partyId: wo.vendorId, amount: paid, mode: b.mode, note: 'Advance / paid at order' });
  }
  return wo.toJSON();
}
export async function receiveWorkOrder(id, b) {
  const wo = await WorkOrder.findById(id); if (!wo) throw new HttpError(404, 'Work order not found');
  if (wo.status === 'completed') throw new HttpError(400, 'Already received');
  const outputs = await cleanLines(b.outputs, { label: 'output' });
  if (!outputs.length) throw new HttpError(400, 'Enter the quantity received');
  wo.outputs = outputs; wo.scraps = await cleanLines(b.scraps, { label: 'scrap' }); wo.status = 'completed'; wo.completedDate = b.completedDate || today();
  if (b.rate !== undefined && b.rate !== '') wo.rate = num(b.rate);
  await wo.save();
  return wo.toJSON();
}
export async function updateWorkOrder(id, b) {
  const wo = await WorkOrder.findById(id); if (!wo) throw new HttpError(404, 'Work order not found');
  if (wo.status === 'completed') throw new HttpError(400, 'Completed work orders cannot be edited. Delete and re-create if needed.');
  Object.assign(wo, pick(b, ['date', 'note', 'mode', 'platingType']));
  if (b.rate !== undefined) wo.rate = num(b.rate);
  if (b.plannedQty !== undefined) wo.plannedQty = num(b.plannedQty);
  if (wo.location === 'external' && b.vendorId) wo.vendorId = b.vendorId;
  if (wo.location === 'inhouse' && b.machineId) wo.machineId = b.machineId;
  await wo.save();
  if (wo.vendorId) await Payment.updateMany({ kind: 'workorder', refId: wo._id }, { partyId: wo.vendorId });
  return wo.toJSON();
}
export async function deleteWorkOrder(id) {
  const wo = await WorkOrder.findById(id); if (!wo) throw new HttpError(404, 'Work order not found');
  if (Object.values(await stockMap({ excludeWOId: wo._id })).some((v) => v < -0.0001)) throw new HttpError(400, 'Cannot delete: its output is already used or sold');
  await Payment.deleteMany({ kind: 'workorder', refId: wo._id });
  await wo.deleteOne();
}

// ---------- payments (vendor bills, job-work charges, customer receipts) ----------
export async function addPayment({ kind, refId, amount, mode, date, note }) {
  let doc, total, partyId;
  if (kind === 'workorder') { doc = await WorkOrder.findById(refId); if (doc) { total = doc.location === 'external' ? woCharge(doc) : 0; partyId = doc.vendorId; } }
  else { const K = KINDS[kind]; if (!K) throw new HttpError(400, 'Invalid payment type'); doc = await K.Model.findById(refId); if (doc) { total = billTotal(doc.items); partyId = doc.partyId; } }
  if (!doc) throw new HttpError(404, 'Bill not found');
  const due = total - (await paidOf(kind, doc._id));
  const amt = num(amount);
  if (amt <= 0) throw new HttpError(400, 'Enter a valid amount');
  if (amt > due + 0.001) throw new HttpError(400, `Amount exceeds balance due (${due.toFixed(2)})`);
  return Payment.create({ date: date || today(), kind, refId: doc._id, partyId, amount: amt, mode, note });
}

// ---------- rejected / returned goods ----------
export async function createRejection(b) {
  const sale = await Sale.findById(b.saleId); if (!sale) throw new HttpError(400, 'Select the sale (invoice) the goods were sold on');
  const item = sale.items.find((i) => String(i.productId) === String(b.productId)); if (!item) throw new HttpError(400, 'That product is not on this invoice');
  const qty = num(b.qty); const already = (await Rejection.find({ saleId: sale._id, productId: item.productId })).reduce((s, r) => s + r.qty, 0);
  if (qty <= 0) throw new HttpError(400, 'Enter the rejected quantity');
  if (qty + already > item.qty + 0.0001) throw new HttpError(400, `Only ${item.qty - already} left to reject on this invoice line`);
  const maxCredit = qty * item.rate; const credit = Math.min(Math.max(num(b.creditAmount ?? maxCredit), 0), maxCredit);
  const due = Math.max(billTotal(sale.items) - (await paidOf('sale', sale._id)), 0), apply = Math.min(credit, due);
  const rej = await Rejection.create({ no: await nextNo('rejection'), date: b.date || today(), saleId: sale._id, customerId: sale.partyId, productId: item.productId, qty, reason: String(b.reason || '').slice(0, 300), creditAmount: credit, refundDue: +(credit - apply).toFixed(2), note: b.note });
  if (apply > 0) await Payment.create({ date: rej.date, kind: 'sale', refId: sale._id, partyId: sale.partyId, amount: apply, mode: 'Credit note', note: `Credit note ${rej.no}` });
  return rej.toJSON();
}
export async function resolveRejection(id, b) {
  const rej = await Rejection.findById(id); if (!rej) throw new HttpError(404, 'Not found');
  if (rej.disposition) throw new HttpError(400, 'Already decided');
  const rep = await replay(); if ((rep.rejBucket[String(rej.productId)]?.qty || 0) < rej.qty - 0.0001) throw new HttpError(400, 'Rejected stock is not available');
  const date = b.date || today();
  if (b.disposition === 'restock') Object.assign(rej, { disposition: 'restock', reworkRate: num(b.reworkRate), resolvedDate: date });
  else if (b.disposition === 'scrap') {
    const sp = await Product.findById(b.scrapProductId); if (!sp || sp.category !== 'scrap') throw new HttpError(400, 'Choose a scrap product');
    if (num(b.scrapQty) < 0) throw new HttpError(400, 'Scrap quantity is invalid');
    Object.assign(rej, { disposition: 'scrap', scrapProductId: sp._id, scrapQty: num(b.scrapQty), resolvedDate: date });
  } else if (b.disposition === 'vendor_rework') {
    if (!(await Vendor.exists({ _id: b.vendorId }))) throw new HttpError(400, 'Select the rework vendor');
    const wo = await WorkOrder.create({ no: await nextNo('workorder'), date, process: 'rework', location: 'external', vendorId: b.vendorId, inputs: [{ productId: rej.productId, qty: rej.qty }], plannedOutputs: [{ productId: rej.productId, qty: rej.qty }], plannedQty: rej.qty, rate: num(b.reworkRate), rejectionId: rej._id, note: `Rework of ${rej.no}` });
    Object.assign(rej, { disposition: 'vendor_rework', vendorId: b.vendorId, workOrderId: wo._id, reworkRate: num(b.reworkRate), resolvedDate: date });
  } else throw new HttpError(400, 'Choose what to do: rework & restock, send to vendor, or scrap');
  await rej.save(); return rej.toJSON();
}
export async function deleteRejection(id) {
  const rej = await Rejection.findById(id); if (!rej) throw new HttpError(404, 'Not found');
  if (rej.disposition) throw new HttpError(400, 'Decided rejections cannot be deleted');
  await Payment.deleteMany({ kind: 'sale', refId: rej.saleId, mode: 'Credit note', note: `Credit note ${rej.no}` });
  await rej.deleteOne();
}
