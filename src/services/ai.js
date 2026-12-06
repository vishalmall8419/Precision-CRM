import { money, num } from './utils';
// Works offline with local rules. To use a real LLM, point AI_ENDPOINT to your Express route (keeps API key on server).
const AI_ENDPOINT = null; // e.g. '/api/ai/ask'

// 1) Pasted bill text -> line items. "Wheat Flour 500 kg 28" or "Oil, 20, ltr, 110"
export function parseBillText(text, products) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
    const m = line.match(/^(.*?)[\s,:-]+(\d+(?:\.\d+)?)\s*(kg|pcs|pc|ltr|l|litre|liter)?[\s,@xX*-]+(?:rs\.?|₹)?\s*(\d+(?:\.\d+)?)\s*$/i);
    if (!m) return null;
    const name = m[1].trim().toLowerCase();
    const product = products.find((p) => p.name.toLowerCase() === name) || products.find((p) => p.name.toLowerCase().includes(name) || name.includes(p.name.toLowerCase()));
    return { productId: product?.id || '', qty: num(m[2]), rate: num(m[4]), _name: m[1].trim(), _matched: !!product };
  }).filter(Boolean);
}
// 2) Column auto-mapping for imports: fuzzy match header names to fields.
export function autoMapColumns(headers, fields) {
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const alias = { name: ['name', 'party', 'vendor', 'customer', 'item', 'product'], phone: ['phone', 'mobile', 'contact'], qty: ['qty', 'quantity'], rate: ['rate', 'price', 'cost'], unit: ['unit', 'uom'], sku: ['sku', 'code'], date: ['date'], email: ['email'], address: ['address', 'city'] };
  const map = {};
  fields.forEach((f) => {
    const h = headers.find((x) => norm(x) === norm(f.key) || norm(x) === norm(f.label)) || headers.find((x) => (alias[f.key] || []).some((a) => norm(x).includes(a)));
    if (h) map[f.key] = h;
  });
  return map;
}
// 3) Ask-your-data: simple intent engine over the live store.
export async function ask(q, ctx) {
  if (AI_ENDPOINT) { const r = await fetch(AI_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q, ctx }) }); return (await r.json()).answer; }
  const t = q.toLowerCase();
  const { purchases, sales, inventory } = ctx;
  const sum = (a, k) => a.reduce((s, x) => s + x[k], 0);
  if (/(low|kam|khatam|reorder)/.test(t) && /(stock|maal|saman|inventory)/.test(t)) {
    const low = inventory.filter((i) => i.status !== 'In Stock');
    return low.length ? `Low/out of stock: ${low.map((i) => `${i.name} (${i.stock} ${i.unit})`).join(', ')}` : 'Sab items ka stock theek hai.';
  }
  if (/(vendor|supplier|purchase).*(due|baki|bakaya)|(due|baki).*(vendor|supplier)/.test(t)) return `Vendors ko dena baki: ${money(sum(purchases, 'due'))}`;
  if (/(customer|client|sale).*(due|baki|bakaya)|(due|baki).*(customer|client)|receivable/.test(t)) return `Customers se lena baki: ${money(sum(sales, 'due'))}`;
  if (/profit|munafa|nafa/.test(t)) return `Estimated gross profit (sales − purchases): ${money(sum(sales, 'total') - sum(purchases, 'total'))}`;
  if (/(total|kul).*(sale|bikri)/.test(t) || /sale/.test(t)) return `Total sales: ${money(sum(sales, 'total'))}, received: ${money(sum(sales, 'paid'))}`;
  if (/purchase|kharid/.test(t)) return `Total purchases: ${money(sum(purchases, 'total'))}, paid: ${money(sum(purchases, 'paid'))}`;
  if (/stock value|inventory value/.test(t)) return `Stock value: ${money(sum(inventory, 'value'))}`;
  return 'Try: "low stock", "vendor due", "customer due", "profit", "total sales", "stock value".';
}
