import { Router } from 'express';
import { wrap } from '../middleware/error.js';
import { env } from '../config/env.js';
import { status, runCycle, sheetUrl } from '../services/sheets/sync.js';

export const sheetsRoutes = Router();
sheetsRoutes.get('/sheets/status', (req, res) => res.json({ ...status, url: sheetUrl(), pollSeconds: env.sheets.pollSeconds, allowDelete: env.sheets.allowDelete }));
sheetsRoutes.post('/sheets/sync', wrap(async (req, res) => { const r = await runCycle('manual'); res.json({ ...r, status: { ...status } }); }));

// Optional instant sync: a Google Apps Script "onEdit" trigger calls this (see server/google-apps-script.gs).
export const sheetsWebhook = (req, res) => {
  const secret = env.sheets.webhookSecret;
  if (!secret || (req.headers['x-webhook-secret'] || req.query.secret) !== secret) return res.status(403).json({ message: 'Forbidden' });
  runCycle('webhook'); res.json({ ok: true });
};
