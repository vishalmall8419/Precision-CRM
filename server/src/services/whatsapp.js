// WhatsApp Business Cloud API (Meta). Sends the invoice PDF as a document.
// Needs WHATSAPP_TOKEN + WHATSAPP_PHONE_ID. For first contact with a customer, Meta requires an approved
// template (set WHATSAPP_TEMPLATE_NAME); free-form documents only work inside the 24h reply window.
import { env } from '../config/env.js';

export const whatsappEnabled = () => !!(env.whatsapp.token && env.whatsapp.phoneId);
export function normalizePhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = env.whatsapp.countryCode + d;
  return d;
}
const call = async (path, init) => {
  const res = await fetch(`${env.whatsapp.apiBase}/${env.whatsapp.version}/${path}`, { ...init, headers: { Authorization: `Bearer ${env.whatsapp.token}`, ...(init.headers || {}) } });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error?.message || `WhatsApp API error ${res.status}`);
  return j;
};
export async function sendWhatsAppInvoice({ phone, pdf, filename, caption, customerName, invoiceNo, total, due }) {
  if (!whatsappEnabled()) return { sent: false, reason: 'WhatsApp is not configured (set WHATSAPP_TOKEN and WHATSAPP_PHONE_ID)' };
  const to = normalizePhone(phone);
  if (!to) return { sent: false, reason: 'Customer has no phone number' };
  const fd = new FormData();
  fd.append('messaging_product', 'whatsapp'); fd.append('type', 'application/pdf');
  fd.append('file', new Blob([pdf], { type: 'application/pdf' }), filename);
  const media = await call(`${env.whatsapp.phoneId}/media`, { method: 'POST', body: fd });
  const message = env.whatsapp.template
    ? { type: 'template', template: { name: env.whatsapp.template, language: { code: env.whatsapp.templateLang }, components: [
        { type: 'header', parameters: [{ type: 'document', document: { id: media.id, filename } }] },
        { type: 'body', parameters: [customerName, invoiceNo, total, due].map((t) => ({ type: 'text', text: String(t) })) } ] } }
    : { type: 'document', document: { id: media.id, filename, caption } };
  const out = await call(`${env.whatsapp.phoneId}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', to, ...message }) });
  return { sent: true, id: out.messages?.[0]?.id };
}

export async function sendWhatsAppText({ phone, text }) {
  if (!whatsappEnabled()) return { sent: false, reason: 'WhatsApp is not configured' };
  const to = normalizePhone(phone); if (!to) return { sent: false, reason: 'No phone number' };
  const out = await call(`${env.whatsapp.phoneId}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text } }) });
  return { sent: true, id: out.messages?.[0]?.id };
}
