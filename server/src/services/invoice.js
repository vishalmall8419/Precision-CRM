import { Sale, Customer, Product, Payment } from '../models/index.js';
import { HttpError } from '../middleware/error.js';
import { billTotal } from './billing.js';
import { sendMail } from '../config/mailer.js';
import { invoiceEmail } from './emailTemplates.js';
import { buildInvoicePdf } from './invoicePdf.js';
import { sendWhatsAppInvoice } from './whatsapp.js';
import { env } from '../config/env.js';

export async function loadInvoice(id) {
  const sale = await Sale.findById(id); if (!sale) throw new HttpError(404, 'Invoice not found');
  const party = await Customer.findById(sale.partyId);
  const products = await Product.find({ _id: { $in: sale.items.map((i) => i.productId) } });
  const receipts = (await Payment.find({ kind: 'sale', refId: sale._id }).sort('date')).map((p) => ({ date: p.date, mode: p.mode, amount: p.amount }));
  const total = billTotal(sale.items), paid = receipts.reduce((s, p) => s + p.amount, 0);
  const lines = sale.items.map((i) => { const p = products.find((x) => String(x._id) === String(i.productId)); return { name: p?.name || 'Item', unit: p?.unit || '', qty: i.qty, rate: i.rate }; });
  return { sale: { no: sale.no, date: sale.date, total, paid, due: Math.max(total - paid, 0) }, party: party || { name: 'Customer' }, lines, receipts };
}
export async function invoicePdf(id) { const data = await loadInvoice(id); return { data, pdf: await buildInvoicePdf(data), filename: `${data.sale.no}.pdf` }; }

const inr = (v) => `Rs. ${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
function whatsappMessage({ sale, party, lines, receipts }) {
  const items = lines.slice(0, 6).map((l) => `- ${l.name}: ${l.qty} ${l.unit} x ${inr(l.rate)}`).join('\n') + (lines.length > 6 ? `\n- +${lines.length - 6} more item(s)` : '');
  return [`Namaste ${party.name},`, '', `Thank you for your purchase from *${env.company.name}*.`, `Invoice *${sale.no}* (${sale.date}) is attached as PDF.`, '', items, '',
    `Total: *${inr(sale.total)}*`, receipts.length ? `Received: ${inr(sale.paid)}` : null, sale.due > 0 ? `Balance due: *${inr(sale.due)}*` : 'Fully paid. Thank you!', '', env.company.phone ? `For any query call ${env.company.phone}` : null]
    .filter((x) => x !== null).join('\n');
}
const attempt = async (fn) => { try { return await fn(); } catch (e) { return { sent: false, reason: e.message }; } };
// Sends the PDF invoice by email and/or WhatsApp. Never throws: each channel reports its own result.
export async function sendInvoice(id, { email = true, whatsapp = true } = {}) {
  const { data, pdf, filename } = await invoicePdf(id);
  const out = {};
  if (email) out.email = await attempt(async () => {
    if (!data.party.email) return { sent: false, reason: 'Customer has no email address' };
    return sendMail({ to: data.party.email, ...invoiceEmail(data), attachments: [{ filename, content: pdf, contentType: 'application/pdf' }] });
  });
  if (whatsapp) out.whatsapp = await attempt(() => sendWhatsAppInvoice({
    phone: data.party.phone, pdf, filename, customerName: data.party.name, invoiceNo: data.sale.no, total: data.sale.total, due: data.sale.due,
    caption: whatsappMessage(data),
  }));
  return out;
}
