import { env } from '../config/env.js';
const inr = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const shell = (title, body) => `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden">
<div style="background:#E41E07;color:#fff;padding:16px 20px;font-size:18px;font-weight:bold">${env.company.name}</div>
<div style="padding:20px"><h2 style="margin:0 0 12px;font-size:18px">${title}</h2>${body}</div>
<div style="padding:12px 20px;background:#f8f9fa;color:#6b7280;font-size:12px">${[env.company.phone, env.company.address].filter(Boolean).join(' · ')}</div></div>`;

export function invoiceEmail({ sale, party, lines, receipts }) {
  const rows = lines.map((l) => `<tr><td style="padding:6px;border-bottom:1px solid #eee">${l.name}</td><td style="padding:6px;border-bottom:1px solid #eee">${l.qty} ${l.unit}</td><td style="padding:6px;border-bottom:1px solid #eee">${inr(l.rate)}</td><td style="padding:6px;border-bottom:1px solid #eee;text-align:right">${inr(l.qty * l.rate)}</td></tr>`).join('');
  const rec = receipts.length ? `<h4 style="margin:16px 0 6px">Payments received</h4>${receipts.map((r) => `<div>${r.date} · ${r.mode || ''} — <b>${inr(r.amount)}</b></div>`).join('')}` : '';
  return {
    subject: `Invoice ${sale.no} from ${env.company.name}`,
    html: shell(`Invoice ${sale.no}`, `<p>Dear ${party.name},</p><p>Date: ${sale.date}</p>
<table style="width:100%;border-collapse:collapse;font-size:14px"><tr style="background:#f3f4f6;text-align:left"><th style="padding:6px">Item</th><th style="padding:6px">Qty</th><th style="padding:6px">Rate</th><th style="padding:6px;text-align:right">Amount</th></tr>${rows}</table>
<p style="text-align:right;margin:12px 0 2px">Total: <b>${inr(sale.total)}</b></p><p style="text-align:right;margin:2px 0">Received: <b style="color:#16a34a">${inr(sale.paid)}</b></p>
<p style="text-align:right;margin:2px 0">Balance due: <b style="color:#dc2626">${inr(sale.due)}</b></p>${rec}<p>Thank you for your business.</p>`),
  };
}
export function dueReminderEmail({ party, bills }) {
  const total = bills.reduce((s, b) => s + b.due, 0);
  return {
    subject: `Payment reminder – ${inr(total)} pending`,
    html: shell('Payment reminder', `<p>Dear ${party.name},</p><p>The following invoices have a pending balance:</p>${bills.map((b) => `<div style="padding:6px 0;border-bottom:1px solid #eee">${b.no} (${b.date}) — due <b style="color:#dc2626">${inr(b.due)}</b></div>`).join('')}<p style="margin-top:12px">Total pending: <b>${inr(total)}</b>. Kindly arrange the payment at the earliest.</p>`),
  };
}
export function digestEmail({ low, receivable, payable, pending = [] }) {
  return {
    subject: `Daily summary – ${low.length} low-stock item(s)`,
    html: shell('Daily business summary', `<p>To receive from customers: <b>${inr(receivable)}</b><br/>To pay to vendors: <b>${inr(payable)}</b></p><h4>Pending production / job work (${pending.length})</h4>${pending.length ? pending.map((w) => `<div>${w.no} · ${w.process} · ${w.where} — <b>${w.days} day(s)</b></div>`).join('') : '<p>None.</p>'}<h4>Low / out of stock</h4>${low.length ? low.map((i) => `<div>${i.name}: <b>${i.stock} ${i.unit}</b> (${i.status})</div>`).join('') : '<p>All items are in stock.</p>'}`),
  };
}
export function resetEmail({ name, link }) {
  return { subject: 'Reset your password', html: shell('Reset password', `<p>Hi ${name},</p><p>Click the button to set a new password. The link is valid for 30 minutes.</p><p><a href="${link}" style="background:#E41E07;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Reset password</a></p><p style="font-size:12px;color:#6b7280">If you did not request this, ignore this email.</p>`) };
}
