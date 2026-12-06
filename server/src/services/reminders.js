import { Sale, Customer, Purchase, WorkOrder, Vendor } from '../models/index.js';
import { inventory, paidMap, withPaid, billTotal } from './billing.js';
import { sendMail } from '../config/mailer.js';
import { dueReminderEmail, digestEmail } from './emailTemplates.js';
import { env } from '../config/env.js';

const dueBills = async (kind, Model) => {
  const m = await paidMap(kind);
  return (await Model.find()).map((b) => withPaid(b, m)).map((b) => ({ ...b, total: billTotal(b.items), due: Math.max(billTotal(b.items) - b.paid, 0) })).filter((b) => b.due > 0);
};
// Email every customer who still owes money (one mail per customer listing all their bills).
export async function sendCustomerDueReminders() {
  const bills = await dueBills('sale', Sale);
  const byParty = {};
  bills.forEach((b) => { (byParty[b.partyId] ||= []).push(b); });
  const result = { customers: 0, sent: 0, skipped: [] };
  for (const [pid, list] of Object.entries(byParty)) {
    result.customers++;
    const party = await Customer.findById(pid);
    if (!party?.email) { result.skipped.push(party?.name || pid); continue; }
    const r = await sendMail({ to: party.email, ...dueReminderEmail({ party, bills: list }) });
    if (r.sent) result.sent++;
  }
  return result;
}
export async function buildDigest() {
  const low = (await inventory()).filter((i) => i.status !== 'In Stock');
  const receivable = (await dueBills('sale', Sale)).reduce((s, b) => s + b.due, 0);
  const payable = (await dueBills('purchase', Purchase)).reduce((s, b) => s + b.due, 0);
  const wos = await WorkOrder.find({ status: 'in_process' });
  const pending = [];
  for (const w of wos) { const v = w.vendorId ? await Vendor.findById(w.vendorId) : null; pending.push({ no: w.no, process: w.process, where: v?.name || 'In-house', days: Math.floor((Date.now() - new Date(w.date)) / 864e5) }); }
  return { low, receivable, payable, pending };
}
export async function sendDigest(to = env.notifyEmail) {
  const d = await buildDigest();
  return { ...(await sendMail({ to, ...digestEmail(d) })), lowCount: d.low.length };
}
export function startScheduler() {
  if (!env.autoReminders) return;
  const DAY = 24 * 60 * 60 * 1000;
  setInterval(() => { sendDigest().catch((e) => console.error('digest failed', e.message)); }, DAY);
  console.log('Auto reminders enabled (daily digest)');
}
