// Import / export helpers. Excel is handled by "exceljs" (loaded only when needed); CSV by a tiny parser.
const excel = () => import('exceljs').then((m) => m.default || m);
export const toCSV = (rows) => {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]); const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
};
const download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); URL.revokeObjectURL(a.href); };
export const exportCSV = (rows, name) => download(new Blob([toCSV(rows)], { type: 'text/csv' }), `${name}.csv`);
export const exportExcel = async (rows, name) => {
  const ExcelJS = await excel(); const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet(name.slice(0, 31));
  if (rows.length) { const cols = Object.keys(rows[0]); ws.columns = cols.map((c) => ({ header: c, key: c, width: Math.min(40, Math.max(12, c.length + 2)) })); ws.addRows(rows); ws.getRow(1).font = { bold: true }; }
  download(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${name}.xlsx`);
};
// Google Sheets: copy tab-separated rows, paste directly into a sheet.
export const copyForSheets = async (rows) => {
  if (!rows.length) return; const cols = Object.keys(rows[0]);
  await navigator.clipboard.writeText([cols.join('\t'), ...rows.map((r) => cols.map((c) => r[c]).join('\t'))].join('\n'));
};
export function parseCSV(text) {
  const first = text.split('\n', 1)[0]; const d = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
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
const cellVal = (v) => { if (v == null) return ''; if (v instanceof Date) return v.toISOString().slice(0, 10); if (typeof v === 'object') { if ('result' in v) return cellVal(v.result); if (v.richText) return v.richText.map((t) => t.text).join(''); if ('text' in v) return v.text; return ''; } return v; };
const toObjects = (rows) => { if (!rows.length) return []; const head = rows[0].map((h, i) => String(h).trim() || `Column${i + 1}`); return rows.slice(1).map((r) => Object.fromEntries(head.map((k, i) => [k, r[i] ?? '']))); };
export const readFile = async (file) => {
  if (/\.xls$/i.test(file.name)) throw new Error('Old .xls is not supported. Save as .xlsx or .csv');
  if (/\.xlsx$/i.test(file.name)) {
    const ExcelJS = await excel(); const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
    const rows = []; wb.worksheets[0]?.eachRow({ includeEmpty: false }, (r) => rows.push(r.values.slice(1).map(cellVal))); return toObjects(rows);
  }
  return toObjects(parseCSV((await file.text()).replace(/^\uFEFF/, '')));
};
// Public Google Sheet (Share: anyone with link) -> CSV export URL.
export const readGoogleSheet = async (url) => {
  const id = url.match(/\/d\/([a-zA-Z0-9-_]+)/)?.[1]; if (!id) throw new Error('Invalid Google Sheet link');
  const gid = url.match(/gid=(\d+)/)?.[1] || '0';
  const res = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`);
  if (!res.ok) throw new Error('Sheet is not public. Set sharing to "Anyone with the link".');
  return toObjects(parseCSV(await res.text()));
};
export const templateRows = (fields) => [Object.fromEntries(fields.map((f) => [f.key, '']))];
