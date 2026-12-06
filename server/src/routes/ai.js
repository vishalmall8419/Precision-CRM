import { Router } from 'express';
import { wrap, HttpError } from '../middleware/error.js';
import { aiEnabled, geminiText, geminiJSON } from '../services/ai/gemini.js';
import { extractPlan } from '../services/ai/extract.js';
import { commitPlan } from '../services/ai/commit.js';
import * as ops from '../services/ops.js';
import { env } from '../config/env.js';
import { transcribe, whisperEnabled } from '../services/ai/whisper.js';

export const aiRoutes = Router();
aiRoutes.get('/ai/status', (req, res) => res.json({ configured: aiEnabled(), model: env.gemini.model, voice: whisperEnabled() }));
aiRoutes.post('/ai/extract', wrap(async (req, res) => {
  const { filename, mime, data } = req.body || {};
  if (!data) throw new HttpError(400, 'No file received');
  res.json(await extractPlan({ filename, mime, data }));
}));
aiRoutes.post('/ai/commit', wrap(async (req, res) => { if (!req.body?.plan) throw new HttpError(400, 'No plan'); res.json(await commitPlan(req.body.plan, req.body.file)); }));

// "Ask your data": Gemini answers from a compact snapshot of the business (never sends raw secrets).
aiRoutes.post('/ai/ask', wrap(async (req, res) => {
  const q = String(req.body?.q || '').slice(0, 500); if (!q) throw new HttpError(400, 'Ask something');
  const db = JSON.parse(JSON.stringify(await ops.loadAll())); const sum = (a, k) => a.reduce((s, x) => s + (x[k] || 0), 0);
  const total = (b) => b.items.reduce((s, i) => s + i.qty * i.rate, 0);
  const name = (list, id) => list.find((x) => x.id === id)?.name;
  const snapshot = {
    receivableFromCustomers: sum(db.sales.map((b) => ({ d: total(b) - b.paid })), 'd'), payableToVendors: sum(db.purchases.map((b) => ({ d: total(b) - b.paid })), 'd') + sum(db.workOrders, 'due'),
    salesTotal: sum(db.sales.map((b) => ({ t: total(b) })), 't'), costOfGoodsSold: sum(db.sales, 'cogs'),
    stock: db.inventory.map((i) => ({ name: i.name, category: i.category, unit: i.unit, stock: i.stock, avgCost: i.avgCost, status: i.status })),
    pendingJobWork: db.workOrders.filter((w) => w.status === 'in_process').map((w) => ({ no: w.no, process: w.process, vendor: name(db.vendors, String(w.vendorId)), since: w.date, charge: w.charge, due: w.due })),
    customerDues: db.sales.filter((b) => total(b) - b.paid > 0).map((b) => ({ customer: name(db.customers, String(b.partyId)), invoice: b.no, due: total(b) - b.paid })),
    vendorDues: db.purchases.filter((b) => total(b) - b.paid > 0).map((b) => ({ vendor: name(db.vendors, String(b.partyId)), bill: b.no, due: total(b) - b.paid })),
  };
  const answer = await geminiText([{ text: `You are the assistant of a valve manufacturing company. Answer the owner's question using ONLY this JSON data. Reply in short simple Hinglish (Hindi in English letters), numbers in rupees. If data is missing say so.\nDATA: ${JSON.stringify(snapshot).slice(0, 30000)}\nQUESTION: ${q}` }]);
  res.json({ answer });
}));

// Voice -> text (Whisper). Body: { data: base64 audio, mime }
aiRoutes.post('/ai/transcribe', wrap(async (req, res) => { res.json({ text: await transcribe(req.body || {}) }); }));

// Global search brain: understands a free-form (Hindi/English/Hinglish) query and says which page to open and what to filter by.
const PAGES = {
  '/': 'Dashboard (overall summary, profit, charts)', '/sales': 'Sales bills / customer invoices list', '/purchases': 'Purchase bills from vendors',
  '/customers': 'Customers (who buy from us, dues to receive)', '/vendors': 'Vendors / suppliers (who we buy from, job-work parties)',
  '/products': 'Product master list (raw material, finished goods, SKU)', '/inventory': 'Inventory: current stock, low stock, stock movements',
  '/payments': 'Payments received / paid', '/invoices': 'Invoices (PDF, send by email/WhatsApp)', '/production': 'Work orders / job work / production',
  '/machines': 'Machines', '/rejections': 'Rejected goods / returns', '/material-tree': 'Material tree (raw -> finished flow)',
  '/activity': 'Activity log (who changed what)', '/import-export': 'Smart import of bills/files', '/ai': 'AI assistant chat to ask questions about business data',
};
aiRoutes.post('/ai/search', wrap(async (req, res) => {
  const q = String(req.body?.q || '').trim().slice(0, 300); if (!q) throw new HttpError(400, 'Type something to search');
  const names = String(req.body?.hint || '').slice(0, 4000); // a few known record names from the client, helps spelling / matching
  const out = await geminiJSON([{ text: `You route search queries inside a valve-manufacturing business app (purchase, sales, stock, job work, payments).
PAGES: ${JSON.stringify(PAGES)}
The user query may be Hindi, English or Hinglish, may contain spelling mistakes or speech-to-text errors.
Return JSON: {"page": one of the page paths above, "q": a SHORT keyword (a name, bill number, product, status like "due"/"low", or "" if everything should show) to filter that page's table, "reason": one short Hinglish sentence}.
Rules: pick the page that best matches the intent (e.g. "rahul ka baki paisa" -> /customers q "rahul"; "kam stock" -> /inventory q "low"; "job work pending" -> /production q "in_process"). Keep the person's/product's name as written (fix obvious typos using KNOWN NAMES). Never invent a page.
KNOWN NAMES: ${names}
QUERY: ${q}` }]);
  const page = Object.hasOwn(PAGES, out?.page) ? out.page : '/ai';
  res.json({ page, q: String(out?.q ?? '').slice(0, 100), reason: String(out?.reason || '') });
}));
