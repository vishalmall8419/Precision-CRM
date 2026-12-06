import { Router } from 'express';
import { Payment } from '../models/index.js';
import { cached, getVersion } from '../services/cache.js';
import { wrap } from '../middleware/error.js';
import { KINDS } from '../services/billing.js';
import { sendInvoice, invoicePdf } from '../services/invoice.js';
import { sendCustomerDueReminders, sendDigest } from '../services/reminders.js';
import * as ops from '../services/ops.js';
import { notifyPayment } from '../services/notify.js';
import { analytics } from '../services/analytics.js';
import { getDriveStatus } from '../services/drive.js';
import { env } from '../config/env.js';

const r = Router();

// Whole app state. Cached until any write happens, answered with 304 when the browser already has the latest.
r.get('/bootstrap', wrap(async (req, res) => {
  const etag = `W/"v${getVersion()}"`;
  res.set({ ETag: etag, 'Cache-Control': 'private, no-cache' });
  if (req.headers['if-none-match'] === etag) return res.status(304).end();
  res.type('json').send(await cached('bootstrap', async () => JSON.stringify(await ops.loadAll())));
}));

r.get('/analytics', wrap(async (req, res) => { const to = req.query.to || new Date().toISOString().slice(0, 10); const from = req.query.from || new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10); res.json(await analytics({ from, to, gran: req.query.gran || 'day' })); }));

// ---------- Master data: vendors, customers, products ----------
Object.keys(ops.MASTER).forEach((coll) => {
  r.post(`/${coll}`, wrap(async (req, res) => res.status(201).json(await ops.createMaster(coll, req.body))));
  r.put(`/${coll}/:id`, wrap(async (req, res) => res.json(await ops.updateMaster(coll, req.params.id, req.body))));
  r.delete(`/${coll}/:id`, wrap(async (req, res) => { await ops.deleteMaster(coll, req.params.id); res.json({ ok: true }); }));
  // Bulk import (CSV / Excel / Google Sheet rows parsed by the browser)
  r.post(`/${coll}/bulk`, wrap(async (req, res) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 5000) : [];
    let inserted = 0; const failed = [];
    for (let i = 0; i < rows.length; i++) { try { await ops.createMaster(coll, rows[i]); inserted++; } catch (e) { failed.push({ row: i + 1, message: e.message }); } }
    res.json({ inserted, failed });
  }));
});

// ---------- Purchases & Sales ----------
Object.keys(KINDS).forEach((kind) => {
  const base = kind === 'purchase' ? '/purchases' : '/sales';
  r.post(base, wrap(async (req, res) => res.status(201).json(await ops.createBill(kind, req.body || {}))));
  r.put(`${base}/:id`, wrap(async (req, res) => res.json(await ops.updateBill(kind, req.params.id, req.body || {}))));
  r.delete(`${base}/:id`, wrap(async (req, res) => { await ops.deleteBill(kind, req.params.id); res.json({ ok: true }); }));
});

// ---------- Google Drive purchase invoice backup ----------
r.get('/drive/status', (req, res) => res.json(getDriveStatus()));
r.post('/purchases/:id/invoice', wrap(async (req, res) => res.json(await ops.attachPurchaseInvoice(req.params.id, req.body || {}, { strictDriveReady: true }))));
r.post('/purchases/:id/invoice/retry', wrap(async (req, res) => res.json(await ops.retryPurchaseInvoice(req.params.id, req.body))));

// ---------- Production: work orders (machining / plating / assembly) ----------
r.post('/workorders', wrap(async (req, res) => res.status(201).json(await ops.createWorkOrder(req.body || {}))));
r.put('/workorders/:id', wrap(async (req, res) => res.json(await ops.updateWorkOrder(req.params.id, req.body || {}))));
r.post('/workorders/:id/receive', wrap(async (req, res) => res.json(await ops.receiveWorkOrder(req.params.id, req.body || {}))));
r.delete('/workorders/:id', wrap(async (req, res) => { await ops.deleteWorkOrder(req.params.id); res.json({ ok: true }); }));

// ---------- Rejected / returned goods ----------
r.post('/rejections', wrap(async (req, res) => res.status(201).json(await ops.createRejection(req.body || {}))));
r.post('/rejections/:id/resolve', wrap(async (req, res) => res.json(await ops.resolveRejection(req.params.id, req.body || {}))));
r.delete('/rejections/:id', wrap(async (req, res) => { await ops.deleteRejection(req.params.id); res.json({ ok: true }); }));

// ---------- Payments ----------
r.post('/payments', wrap(async (req, res) => {
  const p = await ops.addPayment(req.body || {});
  if (env.autoPaymentNotices) notifyPayment(p).catch((e) => console.error('payment notice failed', e.message)); // customer receipt / vendor advice, in background
  res.status(201).json(p);
}));
r.delete('/payments/:id', wrap(async (req, res) => { await Payment.findByIdAndDelete(req.params.id); res.json({ ok: true }); }));

// ---------- Invoice PDF / Email / WhatsApp ----------
r.get('/sales/:id/pdf', wrap(async (req, res) => { const { pdf, filename } = await invoicePdf(req.params.id); res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${filename}"` }).send(pdf); }));
r.post('/sales/:id/email', wrap(async (req, res) => res.json((await sendInvoice(req.params.id, { email: true, whatsapp: false })).email)));
r.post('/sales/:id/whatsapp', wrap(async (req, res) => res.json((await sendInvoice(req.params.id, { email: false, whatsapp: true })).whatsapp)));
r.post('/notifications/due-reminders', wrap(async (req, res) => res.json(await sendCustomerDueReminders())));
r.post('/notifications/digest', wrap(async (req, res) => res.json(await sendDigest(req.user.email))));
export default r;
