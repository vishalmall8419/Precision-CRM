// Automatic updates to people when money moves: receipt to customer, payment advice to vendor.
import { Sale, Purchase, WorkOrder, Customer, Vendor } from '../models/index.js';
import { billTotal, paidOf } from './billing.js';
import { woCharge } from './costing.js';
import { sendMail } from '../config/mailer.js';
import { sendWhatsAppText } from './whatsapp.js';
import { env } from '../config/env.js';

const inr = (v) => `Rs. ${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const html = (title, body) => `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden"><div style="background:#E41E07;color:#fff;padding:14px 20px;font-weight:bold">${env.company.name}</div><div style="padding:20px"><h3 style="margin:0 0 10px">${title}</h3>${body}</div></div>`;

export async function notifyPayment(p) {
  const kind = p.kind; let party, ref, total;
  if (kind === 'sale') { const b = await Sale.findById(p.refId); party = await Customer.findById(p.partyId); ref = b?.no; total = b && billTotal(b.items); }
  else if (kind === 'purchase') { const b = await Purchase.findById(p.refId); party = await Vendor.findById(p.partyId); ref = b?.no; total = b && billTotal(b.items); }
  else { const w = await WorkOrder.findById(p.refId); party = await Vendor.findById(p.partyId); ref = w?.no; total = w && woCharge(w); }
  if (!party || !ref) return;
  const paid = await paidOf(kind, p.refId); const due = Math.max((total || 0) - paid, 0);
  const received = kind === 'sale';
  const title = received ? `Payment received - ${inr(p.amount)}` : `Payment made - ${inr(p.amount)}`;
  const line = received ? `Thank you! We received ${inr(p.amount)} (${p.mode || 'payment'}) against invoice ${ref}.` : `We have paid ${inr(p.amount)} (${p.mode || 'payment'}) against ${ref}.`;
  const balance = due > 0 ? `Balance due: ${inr(due)}.` : 'The account for this bill is now fully settled.';
  const tasks = [];
  if (party.email) tasks.push(sendMail({ to: party.email, subject: `${title} (${ref})`, html: html(title, `<p>Dear ${party.name},</p><p>${line}</p><p><b>${balance}</b></p><p>Date: ${p.date}</p>`) }));
  if (party.phone) tasks.push(sendWhatsAppText({ phone: party.phone, text: `Namaste ${party.name},\n${line}\n${balance}\n- ${env.company.name}` }));
  await Promise.allSettled(tasks);
}
