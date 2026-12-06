// Reads .xlsx / .csv / .tsv / .txt into rows without the vulnerable "xlsx" package.
import ExcelJS from 'exceljs';
import { HttpError } from '../../middleware/error.js';

const val = (v) => { if (v === null || v === undefined) return ''; if (v instanceof Date) return v.toISOString().slice(0, 10); if (typeof v === 'object') { if ('result' in v) return val(v.result); if (v.richText) return v.richText.map((t) => t.text).join(''); if ('text' in v) return v.text; if ('hyperlink' in v) return v.hyperlink; return ''; } return v; };
export function parseCSV(text, delim) {
  const first = text.split('\n', 1)[0]; const d = delim || ((first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',');
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === d) { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (c !== '\r') cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim() !== ''));
}
export async function readSheets(buf, filename = '') {
  const name = filename.toLowerCase();
  if (/\.xls$/.test(name)) throw new HttpError(400, 'Old .xls files are not supported. Save the file as .xlsx or .csv and upload again.');
  if (/\.xlsx$/.test(name)) {
    const wb = new ExcelJS.Workbook();
    try { await wb.xlsx.load(buf); } catch { throw new HttpError(400, 'This Excel file could not be read'); }
    return wb.worksheets.slice(0, 3).map((ws) => { const rows = []; ws.eachRow({ includeEmpty: false }, (r) => { if (rows.length < 2000) rows.push(r.values.slice(1).map(val)); }); return { name: ws.name, rows }; });
  }
  return [{ name: 'Sheet1', rows: parseCSV(buf.toString('utf8').replace(/^\uFEFF/, '')).slice(0, 2000) }];
}
// first row with >= 2 filled cells is the header
export function toObjects(rows) {
  const h = rows.findIndex((r) => r.filter((x) => String(x).trim() !== '').length >= 2); if (h < 0) return [];
  const head = rows[h].map((x, i) => String(x).trim() || `Column${i + 1}`);
  return rows.slice(h + 1).map((r) => Object.fromEntries(head.map((k, i) => [k, r[i] ?? '']))).filter((o) => Object.values(o).some((x) => String(x).trim() !== ''));
}
