import PDFDocument from 'pdfkit';
import { env } from '../config/env.js';

const rs = (v) => `Rs. ${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
// Builds a one-document PDF invoice in memory. (Built-in fonts have no rupee glyph, so "Rs." is used.)
export function buildInvoicePdf({ sale, party, lines, receipts }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject);

    doc.rect(0, 0, 595, 70).fill('#E41E07');
    doc.fillColor('#fff').fontSize(20).font('Helvetica-Bold').text(env.company.name, 40, 24);
    doc.fillColor('#111').fontSize(11).font('Helvetica');
    doc.fontSize(10).fillColor('#555').text([env.company.phone, env.company.address].filter(Boolean).join('  |  '), 40, 80);

    doc.fillColor('#111').fontSize(16).font('Helvetica-Bold').text(`INVOICE ${sale.no}`, 40, 110);
    doc.fontSize(10).font('Helvetica').fillColor('#555').text(`Date: ${sale.date}`, 40, 132);
    doc.fillColor('#111').font('Helvetica-Bold').text('Billed to', 380, 110).font('Helvetica').text(party.name, 380, 125);
    doc.fillColor('#555').text([party.phone, party.address].filter(Boolean).join('\n'), 380, 139, { width: 175 });

    let y = 190;
    const col = { item: 40, qty: 270, rate: 370, amt: 470 };
    doc.rect(40, y, 515, 22).fill('#f3f4f6'); doc.fillColor('#111').font('Helvetica-Bold').fontSize(10);
    doc.text('Item', col.item + 6, y + 6).text('Qty', col.qty, y + 6).text('Rate', col.rate, y + 6).text('Amount', col.amt, y + 6, { width: 80, align: 'right' });
    y += 28; doc.font('Helvetica').fillColor('#111');
    lines.forEach((l) => {
      doc.text(l.name, col.item + 6, y, { width: 220 }).text(`${l.qty} ${l.unit}`, col.qty, y).text(rs(l.rate), col.rate, y).text(rs(l.qty * l.rate), col.amt, y, { width: 80, align: 'right' });
      y += 20; doc.moveTo(40, y - 4).lineTo(555, y - 4).strokeColor('#eee').stroke();
    });
    y += 10;
    const total = (label, val, color = '#111', bold = false) => { doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fillColor('#111').text(label, 370, y).fillColor(color).text(rs(val), 470, y, { width: 85, align: 'right' }); y += 18; };
    total('Total', sale.total, '#111', true); total('Received', sale.paid, '#16a34a'); total('Balance due', sale.due, sale.due > 0 ? '#dc2626' : '#16a34a', true);

    if (receipts.length) {
      y += 12; doc.font('Helvetica-Bold').fillColor('#111').text('Payments received', 40, y); y += 16; doc.font('Helvetica').fillColor('#333');
      receipts.forEach((r) => { doc.text(`${r.date}  -  ${r.mode || ''}`, 46, y).text(rs(r.amount), 470, y, { width: 85, align: 'right' }); y += 15; });
    }
    doc.fontSize(9).fillColor('#888').text('Thank you for your business.', 40, 780, { align: 'center', width: 515 });
    doc.end();
  });
}
