// Reads any uploaded file (bill photo, PDF, Word, Excel, CSV) and turns it into a structured "plan":
// who the vendor/customer is, which products, quantities, rates, paid amount... matched against existing records.
import mammoth from 'mammoth';
import { readSheets, toObjects } from './tabular.js';
import { Vendor, Customer, Product } from '../../models/index.js';
import { HttpError } from '../../middleware/error.js';
import { geminiJSON, aiEnabled } from './gemini.js';
import { num } from '../billing.js';

const DOC_TYPES = ['purchase_bill', 'sale_invoice', 'party_list', 'product_list', 'other'];
const PROMPT = (ctx) => `You are the data-entry brain of a valve manufacturing company's ERP (raw material brass/iron ore, lubricants, small parts like nuts and rubber seals, machined valve bodies, plated valves, finished valves, scrap). Read the attached document and return ONLY JSON:
{
 "documentType": one of ${JSON.stringify(DOC_TYPES)},   // purchase_bill = bill we RECEIVED from a supplier; sale_invoice = invoice WE issued to a customer
 "party": {"name","phone","email","gstin","address","role":"vendor"|"customer","kind":"material|jobwork|plating|trading|other","segment":"retailer|wholesaler|company|dealer|scrap|other"} or null,   // the OTHER side of the bill (supplier for purchase_bill, buyer for sale_invoice)
 "billNo": string|null, "date": "YYYY-MM-DD"|null, "total": number|null, "paid": number|null (amount already paid/advance if stated), "paymentMode": string|null, "notes": string|null,
 "items": [{"name","qty":number,"unit":"kg|pcs|ltr|mtr|set|box","rate":number,"amount":number,"category":"raw|consumable|component|semi|finished|scrap"}],
 "parties": [ {same fields as party} ],   // use for vendor/customer lists (excel of contacts)
 "products": [ {"name","sku","unit","category","purchaseRate","saleRate","reorderLevel"} ]   // use for product/stock lists
}
Rules: numbers must be plain numbers (no currency symbols or commas). Dates as YYYY-MM-DD (Indian dd/mm/yyyy format). If a value is missing use null. Do not invent data. Category guide: brass, iron ore, rods, steel = raw; lubricant/oil/grease = consumable; nut, bolt, rubber, seal, washer, spring = component; machined body = semi; valve = finished.
Existing suppliers/customers (reuse the exact spelling if it is the same): ${JSON.stringify(ctx.parties)}
Existing products (reuse the exact spelling if it is the same): ${JSON.stringify(ctx.products)}`;

// ---------- file -> parts for Gemini ----------
const sheetText = (sheets) => sheets.map((sh) => `# Sheet: ${sh.name}\n${sh.rows.slice(0, 400).map((r) => r.join(',')).join('\n')}`).join('\n\n');
async function toParts(file) {
  const buf = Buffer.from(file.data, 'base64'); const name = String(file.filename || '').toLowerCase(); const mime = file.mime || '';
  if (buf.length > 18 * 1024 * 1024) throw new HttpError(413, 'File is too large (max 18 MB)');
  if (mime.startsWith('image/') || mime === 'application/pdf' || /\.(png|jpe?g|webp|pdf)$/.test(name)) {
    const mt = mime || (name.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
    return { parts: [{ inline_data: { mime_type: mt, data: file.data } }], tabular: null };
  }
  if (/\.docx$/.test(name) || mime.includes('wordprocessingml')) return { parts: [{ text: `Document text:\n${(await mammoth.extractRawText({ buffer: buf })).value.slice(0, 60000)}` }], tabular: null };
  if (/\.(xlsx|xls|csv|tsv|txt)$/.test(name) || /sheet|excel|csv|text\/plain/.test(mime)) { const sheets = await readSheets(buf, name || 'data.csv'); return { parts: [{ text: `Spreadsheet content:\n${sheetText(sheets)}` }], tabular: sheets }; }
  throw new HttpError(400, 'Unsupported file. Use image, PDF, Word (.docx), Excel or CSV.');
}

// ---------- offline fallback for spreadsheets (no AI key) ----------
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ALIAS = { name: ['name', 'party', 'vendor', 'supplier', 'customer', 'client', 'item', 'product', 'material', 'description'], phone: ['phone', 'mobile', 'contact', 'whatsapp'], email: ['email', 'mail'], gstin: ['gstin', 'gst'], address: ['address', 'city', 'location'], qty: ['qty', 'quantity', 'nos'], rate: ['rate', 'price', 'cost', 'purchaserate'], unit: ['unit', 'uom'], amount: ['amount', 'total', 'value'], sku: ['sku', 'code'], category: ['category', 'type'], saleRate: ['salerate', 'sellingprice', 'mrp'], date: ['date'] };
function heuristic(sheets) {
  const rows = toObjects(sheets[0]?.rows || []);
  if (!rows.length) throw new HttpError(400, 'The file has no rows');
  const heads = Object.keys(rows[0]); const find = (k) => heads.find((h) => ALIAS[k].some((a) => norm(h) === a)) || heads.find((h) => ALIAS[k].some((a) => norm(h).includes(a)));
  const col = Object.fromEntries(Object.keys(ALIAS).map((k) => [k, find(k)]));
  const g = (r, k) => (col[k] ? r[col[k]] : '');
  if (col.name && col.qty && (col.rate || col.amount)) {
    return { documentType: 'purchase_bill', party: null, items: rows.filter((r) => g(r, 'name')).map((r) => ({ name: String(g(r, 'name')).trim(), qty: num(g(r, 'qty')) || 1, unit: g(r, 'unit') || 'pcs', rate: num(g(r, 'rate')) || (num(g(r, 'amount')) / (num(g(r, 'qty')) || 1)), category: g(r, 'category') || null })), warnings: ['AI key not set: columns were matched by header names. Please choose the vendor.'] };
  }
  if (col.name && (col.phone || col.email || col.gstin || col.address)) return { documentType: 'party_list', parties: rows.filter((r) => g(r, 'name')).map((r) => ({ name: String(g(r, 'name')).trim(), phone: String(g(r, 'phone') || ''), email: String(g(r, 'email') || ''), gstin: String(g(r, 'gstin') || ''), address: String(g(r, 'address') || ''), role: 'vendor' })), warnings: ['AI key not set: guessed as a contact list. Change vendor/customer below if needed.'] };
  if (col.name) return { documentType: 'product_list', products: rows.filter((r) => g(r, 'name')).map((r) => ({ name: String(g(r, 'name')).trim(), sku: String(g(r, 'sku') || ''), unit: g(r, 'unit') || 'pcs', category: g(r, 'category') || null, purchaseRate: num(g(r, 'rate')), saleRate: num(g(r, 'saleRate')) })), warnings: ['AI key not set: guessed as a product list.'] };
  throw new HttpError(400, 'Could not understand this sheet. Add a GEMINI_API_KEY for smart reading.');
}

// ---------- matching ----------
const clean = (s) => String(s || '').toLowerCase().replace(/\b(pvt|private|ltd|limited|llp|co|company|corp|and|the|m\/s|ms)\b/g, ' ').replace(/[^a-z0-9]/g, '');
const bigrams = (s) => { const b = new Map(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); b.set(g, (b.get(g) || 0) + 1); } return b; };
const dice = (a, b) => { if (!a || !b) return 0; if (a === b) return 1; if (a.length < 2 || b.length < 2) return 0; const A = bigrams(a), B = bigrams(b); let hit = 0; A.forEach((n, g) => { hit += Math.min(n, B.get(g) || 0); }); return (2 * hit) / (a.length - 1 + b.length - 1); };
const digits = (s) => String(s || '').replace(/\D/g, '').slice(-10);
function matchParty(p, list) {
  if (!p?.name) return null;
  const n = clean(p.name);
  let best = list.find((x) => (p.gstin && x.gstin && x.gstin.toLowerCase() === String(p.gstin).toLowerCase()) || (p.email && x.email && x.email === String(p.email).toLowerCase()) || (digits(p.phone).length === 10 && digits(x.phone) === digits(p.phone)) || clean(x.name) === n);
  if (!best) { let top = 0; list.forEach((x) => { const d = dice(n, clean(x.name)); if (d > top) { top = d; best = x; } }); if (top < 0.88) best = null; }
  return best ? { id: String(best._id), name: best.name } : null;
}
const matchProduct = (name, list) => {
  const n = clean(name); if (!n) return null;
  let best = list.find((x) => clean(x.name) === n);
  if (!best) { let top = 0; list.forEach((x) => { const d = dice(n, clean(x.name)); if (d > top) { top = d; best = x; } }); if (top < 0.9) best = null; }
  return best ? { id: String(best._id), name: best.name, unit: best.unit } : null;
};

export async function extractPlan(file) {
  const [vendors, customers, products] = await Promise.all([Vendor.find(), Customer.find(), Product.find()]);
  const { parts, tabular } = await toParts(file);
  let raw;
  if (aiEnabled()) raw = await geminiJSON([{ text: PROMPT({ parties: [...vendors, ...customers].slice(0, 300).map((p) => p.name), products: products.slice(0, 400).map((p) => p.name) }) }, ...parts]);
  else if (tabular) raw = heuristic(tabular);
  else throw new HttpError(400, 'Reading images / PDF / Word needs the free Gemini API key. Add GEMINI_API_KEY in server/.env (get it from Google AI Studio).');
  return buildPlan(raw, { vendors, customers, products }, { usedAI: aiEnabled() });
}
export function buildPlan(raw, { vendors, customers, products }, meta = {}) {
  const type = DOC_TYPES.includes(raw.documentType) ? raw.documentType : 'other';
  const role = (p) => (p?.role === 'customer' || type === 'sale_invoice' ? 'customer' : 'vendor');
  const withMatch = (p) => { const r = role(p); return { ...p, role: r, matchId: matchParty(p, r === 'vendor' ? vendors : customers)?.id || null, matchName: matchParty(p, r === 'vendor' ? vendors : customers)?.name || null }; };
  const items = (raw.items || []).filter((i) => i && i.name).map((i) => {
    const m = matchProduct(i.name, products); const qty = num(i.qty) || 1;
    const rate = num(i.rate) || (num(i.amount) ? num(i.amount) / qty : 0);
    return { name: String(i.name).trim(), qty, unit: i.unit || m?.unit || 'pcs', rate: +rate.toFixed(4), category: i.category || null, matchId: m?.id || null, matchName: m?.name || null };
  });
  const sum = items.reduce((s, i) => s + i.qty * i.rate, 0); const warnings = [...(raw.warnings || [])];
  if (raw.total && items.length && Math.abs(num(raw.total) - sum) > Math.max(2, num(raw.total) * 0.02)) warnings.push(`Bill total (${raw.total}) differs from sum of items (${sum.toFixed(2)}). Please check rates/GST.`);
  const productsList = (raw.products || []).filter((p) => p?.name).map((p) => ({ ...p, matchId: matchProduct(p.name, products)?.id || null, matchName: matchProduct(p.name, products)?.name || null }));
  return { documentType: type, usedAI: !!meta.usedAI, party: raw.party?.name ? withMatch(raw.party) : null, billNo: raw.billNo || null, date: raw.date || null, total: raw.total ?? null, paid: raw.paid ?? null, paymentMode: raw.paymentMode || null, notes: raw.notes || null, items, parties: (raw.parties || []).filter((p) => p?.name).map(withMatch), products: productsList, warnings };
}
