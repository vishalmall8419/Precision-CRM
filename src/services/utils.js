import { CURRENCY } from '../config/constants';
export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const today = () => new Date().toISOString().slice(0, 10);
export const num = (v) => (Number.isFinite(+v) ? +v : 0);
export const money = (v) => `${CURRENCY}${num(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
export const lineTotal = (it) => num(it.qty) * num(it.rate);
export const billTotal = (items = []) => items.reduce((s, it) => s + lineTotal(it), 0);
export const payStatus = (total, paid) => (num(paid) <= 0 ? 'Unpaid' : num(paid) >= num(total) ? 'Paid' : 'Partially Paid');
export const STATUS_BADGE = { Paid: 'badge-soft-success', 'Partially Paid': 'badge-soft-warning', Unpaid: 'badge-soft-danger', 'In Stock': 'badge-soft-success', 'Low Stock': 'badge-soft-warning', 'Out of Stock': 'badge-soft-danger' };

export const INVOICE_ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx';
export function readInvoiceFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('File select nahi hui'));
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['pdf', 'jpg', 'jpeg', 'png', 'webp', 'docx', 'xlsx'].includes(ext)) {
      return reject(new Error('Sirf PDF, JPG, JPEG, PNG, WEBP, DOCX, ya XLSX file allowed hai'));
    }
    if (file.size > 25 * 1024 * 1024) {
      return reject(new Error('File size 25 MB se zyada hai (max 25 MB)'));
    }
    const r = new FileReader();
    r.onload = () => resolve({ filename: file.name, mime: file.type, data: String(r.result).split(',')[1] });
    r.onerror = () => reject(new Error('File read nahi ho payi'));
    r.readAsDataURL(file);
  });
}
