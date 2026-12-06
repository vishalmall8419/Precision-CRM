// Google Drive invoice backup using OAuth2 refresh token (uploads to user's own Drive storage).
import path from 'path';
import { Readable } from 'stream';
import { google } from 'googleapis';
import { env } from '../config/env.js';
import { HttpError } from '../middleware/error.js';

export const MAX_INVOICE_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_EXT_MIME = {
  pdf: ['application/pdf'],
  jpg: ['image/jpeg', 'image/jpg'],
  jpeg: ['image/jpeg', 'image/jpg'],
  png: ['image/png'],
  webp: ['image/webp'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const folderCache = new Map();
const inflightFolder = new Map();
let cachedClient = null;
let cachedCredKey = '';

export function getDriveStatus() {
  const d = env.drive;
  const configured = Boolean(d.clientId && d.clientSecret && d.refreshToken && d.rootFolderId);
  const ready = d.enabled && configured;
  let reason = '';
  if (!d.enabled) reason = 'Google Drive backup band hai (GOOGLE_DRIVE_ENABLED=false)';
  else if (!configured) reason = 'Google Drive OAuth keys ya root folder ID .env me missing hai';
  return { enabled: d.enabled, configured, ready, reason };
}

function getDriveClient() {
  const d = env.drive;
  const credKey = `${d.clientId}|${d.clientSecret}|${d.refreshToken}`;
  if (!cachedClient || cachedCredKey !== credKey) {
    const auth = new google.auth.OAuth2(d.clientId, d.clientSecret, 'http://localhost:5000/oauth2callback');
    auth.setCredentials({ refresh_token: d.refreshToken });
    cachedClient = google.drive({ version: 'v3', auth });
    cachedCredKey = credKey;
  }
  return cachedClient;
}

const escapeQ = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

export function validateInvoiceFile({ filename, mime, data }) {
  if (!data) throw new HttpError(400, 'Invoice file data missing hai');
  const rawName = String(filename || '').trim();
  const ext = path.extname(rawName).toLowerCase().replace(/^\./, '');
  const allowedMimes = ALLOWED_EXT_MIME[ext];
  if (!allowedMimes) {
    throw new HttpError(400, 'Sirf PDF, JPG, JPEG, PNG, WEBP, DOCX, ya XLSX file upload kar sakte hain');
  }
  const cleanMime = String(mime || '').toLowerCase().split(';')[0].trim();
  if (!cleanMime || !allowedMimes.includes(cleanMime)) {
    throw new HttpError(400, `File MIME type (${cleanMime || 'unknown'}) aur extension (.${ext}) match nahi karte`);
  }
  const cleanB64 = String(data).includes(',') ? String(data).split(',')[1] : String(data);
  const buffer = Buffer.from(cleanB64, 'base64');
  if (!buffer.length) throw new HttpError(400, 'Khali file upload nahi ho sakti');
  if (buffer.length > MAX_INVOICE_BYTES) {
    throw new HttpError(413, 'File size 25 MB se zyada hai (max 25 MB allowed)');
  }
  return { buffer, mime: allowedMimes[0], ext, filename: rawName };
}

const cleanPart = (s, fallback) => {
  const cleaned = String(s || '')
    .replace(/[^a-zA-Z0-9 ._-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_');
  return cleaned || fallback;
};

export function buildFolderPath(dateStr) {
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) ? String(dateStr) : new Date().toISOString().slice(0, 10);
  const [year, mm] = iso.split('-');
  const mIdx = Math.max(0, Math.min(11, Number(mm) - 1));
  return `Purchase Invoices/${year}/${mm}-${MONTHS[mIdx]}`;
}

export function buildInvoiceName({ date, vendorName, billNo, total, ext }) {
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? String(date) : new Date().toISOString().slice(0, 10);
  const v = cleanPart(vendorName, 'Vendor');
  const b = cleanPart(billNo, 'Bill');
  const amt = Number.isFinite(Number(total)) ? Number(total).toFixed(2).replace(/\.00$/, '') : '0';
  const safeExt = String(ext || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${iso}_${v}_${b}_${amt}.${safeExt}`;
}

async function getOrCreateSingleFolder(drive, parentId, name) {
  const key = `${parentId}/${name}`;
  if (folderCache.has(key)) return folderCache.get(key);
  if (inflightFolder.has(key)) return inflightFolder.get(key);

  const p = (async () => {
    const q = `'${escapeQ(parentId)}' in parents and name = '${escapeQ(name)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const list = await drive.files.list({ q, fields: 'files(id, name)', pageSize: 1, spaces: 'drive' });
    if (list.data.files?.length) {
      const id = list.data.files[0].id;
      folderCache.set(key, id);
      return id;
    }
    const created = await drive.files.create({
      requestBody: { name, mimeType: 'application/vnd.google-apps.folder', parents: [parentId] },
      fields: 'id',
    });
    const id = created.data.id;
    folderCache.set(key, id);
    return id;
  })().finally(() => inflightFolder.delete(key));

  inflightFolder.set(key, p);
  return p;
}

export async function ensureFolder(folderPath) {
  const status = getDriveStatus();
  if (!status.ready) throw new Error(status.reason);
  const drive = getDriveClient();
  const parts = String(folderPath || '').split('/').map((s) => s.trim()).filter(Boolean);
  let parentId = env.drive.rootFolderId;
  for (const part of parts) {
    parentId = await getOrCreateSingleFolder(drive, parentId, part);
  }
  return parentId;
}

async function deduplicateName(drive, folderId, desiredName, excludeFileId = null) {
  const ext = path.extname(desiredName);
  const base = ext ? desiredName.slice(0, -ext.length) : desiredName;
  const q = `'${escapeQ(folderId)}' in parents and trashed = false and name contains '${escapeQ(base)}'`;
  const res = await drive.files.list({ q, fields: 'files(id, name)', pageSize: 100, spaces: 'drive' });
  const existing = new Set((res.data.files || []).filter((f) => f.id !== excludeFileId).map((f) => f.name));
  if (!existing.has(desiredName)) return desiredName;
  let n = 2;
  while (existing.has(`${base}_${n}${ext}`)) n++;
  return `${base}_${n}${ext}`;
}

export async function uploadInvoice({ buffer, mime, name, folderPath }) {
  const status = getDriveStatus();
  if (!status.ready) throw new Error(status.reason);
  const drive = getDriveClient();
  const folderId = await ensureFolder(folderPath);
  const finalName = await deduplicateName(drive, folderId, name);
  const res = await drive.files.create({
    requestBody: { name: finalName, parents: [folderId] },
    media: { mimeType: mime, body: Readable.from(buffer) },
    fields: 'id, name, webViewLink',
  });
  return { id: res.data.id, name: res.data.name, webViewLink: res.data.webViewLink };
}

export async function renameFile(fileId, newName) {
  const status = getDriveStatus();
  if (!status.ready || !fileId) return null;
  const drive = getDriveClient();
  const meta = await drive.files.get({ fileId, fields: 'id, name, parents, trashed' });
  if (meta.data.trashed) return null;
  const parentId = meta.data.parents?.[0];
  const finalName = parentId ? await deduplicateName(drive, parentId, newName, fileId) : newName;
  if (finalName === meta.data.name) return { id: meta.data.id, name: meta.data.name };
  const res = await drive.files.update({
    fileId,
    requestBody: { name: finalName },
    fields: 'id, name, webViewLink',
  });
  return { id: res.data.id, name: res.data.name, webViewLink: res.data.webViewLink };
}

export async function trashFile(fileId) {
  const status = getDriveStatus();
  if (!status.ready || !fileId) return null;
  const drive = getDriveClient();
  await drive.files.update({ fileId, requestBody: { trashed: true } });
  return { trashed: true };
}
