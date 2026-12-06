import mongoose from 'mongoose';
import { jsonPlugin } from './plugin.js';
import { cachePlugin } from '../services/cache.js';
const { Schema, model } = mongoose;
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name, required: true });
const make = (name, def, opts = {}) => { const s = new Schema(def, { timestamps: true, ...opts }); s.plugin(jsonPlugin); s.plugin(cachePlugin); (opts.indexes || []).forEach((i) => s.index(i)); return model(name, s); };

export const User = make('User', {
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['admin', 'super_admin'], default: 'admin' },
  active: { type: Boolean, default: true },
  resetTokenHash: { type: String, select: false },
  resetExpires: { type: Date, select: false },
  failedLogins: { type: Number, default: 0 }, lockUntil: Date,
  tokenVersion: { type: Number, default: 0 }, // bump to log the user out of every device
  refreshTokens: { type: [{ _id: false, hash: String, exp: Date, ua: String }], select: false, default: [] },
});
const partyDef = { name: { type: String, required: true, trim: true }, phone: String, email: { type: String, lowercase: true, trim: true }, gstin: String, address: String };
// vendor kind: who we buy from / send work to. customer segment: who we sell to.
export const Vendor = make('Vendor', { ...partyDef, kind: { type: String, enum: ['material', 'jobwork', 'plating', 'trading', 'other'], default: 'material' } });
export const Customer = make('Customer', { ...partyDef, segment: { type: String, enum: ['retailer', 'wholesaler', 'company', 'dealer', 'scrap', 'other'], default: 'other' } });
export const Product = make('Product', {
  name: { type: String, required: true, trim: true }, sku: String,
  unit: { type: String, enum: ['kg', 'pcs', 'ltr', 'mtr', 'set', 'box'], required: true },
  // raw = brass/iron ore, consumable = lubricants, component = nuts/rubber/small parts, semi = machined body etc, finished = sellable valves, scrap = by-product
  category: { type: String, enum: ['raw', 'consumable', 'component', 'semi', 'finished', 'scrap'], default: 'raw' },
  purchaseRate: { type: Number, default: 0, min: 0 }, saleRate: { type: Number, default: 0, min: 0 }, reorderLevel: { type: Number, default: 0, min: 0 },
  // bill of materials: what is needed to make 1 unit of this product
  bom: [{ _id: false, productId: { type: Schema.Types.ObjectId, required: true }, qty: { type: Number, required: true, min: 0 } }],
});
// A customer returns a sold product (defect). It waits in a "rejected" bucket until decided: restock after rework, rework at a vendor, or scrap.
export const Rejection = make('Rejection', {
  no: { type: String, required: true, unique: true }, date: { type: String, required: true },
  saleId: { type: Schema.Types.ObjectId, required: true }, customerId: { type: Schema.Types.ObjectId, required: true }, productId: { type: Schema.Types.ObjectId, required: true },
  qty: { type: Number, required: true, min: 0.0001 }, reason: { type: String, maxlength: 300 },
  creditAmount: { type: Number, default: 0, min: 0 }, refundDue: { type: Number, default: 0, min: 0 },
  disposition: { type: String, enum: ['restock', 'vendor_rework', 'scrap'] }, resolvedDate: String,
  reworkRate: { type: Number, default: 0, min: 0 }, vendorId: Schema.Types.ObjectId, workOrderId: Schema.Types.ObjectId,
  scrapProductId: Schema.Types.ObjectId, scrapQty: { type: Number, default: 0, min: 0 }, note: { type: String, maxlength: 500 },
});
export const Machine = make('Machine', { name: { type: String, required: true, trim: true }, type: { type: String, enum: ['CNC', 'BMC', 'VMC', 'Lathe', 'Other'], default: 'CNC' }, note: String });
const lineDef = { _id: false, productId: ref('Product'), qty: { type: Number, required: true, min: 0.0001 } };
// Work order = one production step: machining / plating / assembly, in-house or at an outside vendor (job work).
export const WorkOrder = make('WorkOrder', {
  no: { type: String, required: true, unique: true },
  date: { type: String, required: true },
  process: { type: String, enum: ['machining', 'plating', 'assembly', 'rework', 'other'], required: true },
  rejectionId: Schema.Types.ObjectId, // set when this order reworks rejected goods
  location: { type: String, enum: ['inhouse', 'external'], required: true },
  machineId: Schema.Types.ObjectId, vendorId: Schema.Types.ObjectId,
  platingType: String,
  inputs: [lineDef], outputs: [{ ...lineDef, qty: { type: Number, required: true, min: 0 } }], scraps: [lineDef],
  plannedQty: { type: Number, default: 0 },
  plannedOutputs: [{ _id: false, productId: { type: Schema.Types.ObjectId, required: true }, qty: { type: Number, default: 0 } }],
  rate: { type: Number, default: 0, min: 0 }, // job charge per good output piece
  status: { type: String, enum: ['in_process', 'completed'], default: 'in_process' },
  completedDate: String, mode: String, note: String,
});
const billDef = (partyModel) => ({
  no: { type: String, required: true, unique: true },
  refNo: String, // supplier's own bill number (used to block duplicate entry)
  date: { type: String, required: true },
  partyId: ref(partyModel),
  items: [{ _id: false, productId: ref('Product'), qty: { type: Number, required: true, min: 0.0001 }, rate: { type: Number, required: true, min: 0 } }],
  mode: String, note: String,
});
export const Purchase = make('Purchase', {
  ...billDef('Vendor'),
  driveFileId: String,
  driveUrl: String,
  driveFileName: String,
  driveStatus: { type: String, enum: ['none', 'uploaded', 'failed'], default: 'none' },
  driveError: String,
  drivePendingFile: { type: { _id: false, filename: String, mime: String, data: String }, select: false },
});
export const Sale = make('Sale', billDef('Customer'));
[Purchase, Sale].forEach((M) => { M.schema.index({ date: -1 }); M.schema.index({ partyId: 1, date: -1 }); });
export const Payment = make('Payment', {
  date: { type: String, required: true },
  kind: { type: String, enum: ['purchase', 'sale', 'workorder'], required: true },
  refId: { type: Schema.Types.ObjectId, required: true }, partyId: { type: Schema.Types.ObjectId, required: true },
  amount: { type: Number, required: true, min: 0.01 }, mode: String, note: String,
});
Rejection.schema.index({ saleId: 1 }); Payment.schema.index({ kind: 1, refId: 1 }); Payment.schema.index({ partyId: 1, date: -1 }); Payment.schema.index({ date: -1 });
WorkOrder.schema.index({ status: 1, date: -1 }); WorkOrder.schema.index({ vendorId: 1 });
export const AuditLog = model('AuditLog', new Schema({ at: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 365 }, userId: String, name: String, role: String, ip: String, method: String, path: String, status: Number, ms: Number, note: String }, { versionKey: false }));
export const Counter = model('Counter', new Schema({ _id: String, seq: { type: Number, default: 0 } }));
// Stores what the Google Sheet looked like after our last push (to detect which side changed).
export const SyncState = model('SyncState', new Schema({ _id: String, data: Schema.Types.Mixed }, { minimize: false }));
