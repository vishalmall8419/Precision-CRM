// Two-way Google Sheets sync.
//  CRM -> Sheet : after every change (debounced) and on every poll, tabs whose data changed are rewritten.
//  Sheet -> CRM : every poll (and on webhook), rows the user edited/added in the sheet are applied through the
//                 same business rules as the app (stock, overpayment...). Rejected edits are reverted and logged in "Sync Log".
import crypto from 'crypto';
import { env } from '../../config/env.js';
import { SyncState } from '../../models/index.js';
import { sheetsApi, isConfigured } from './googleClient.js';
import * as ops from '../ops.js';
import { paidOf, num } from '../billing.js';
import { EDITABLE, ALL_TABS, COLS, MASTER_TABS, BILL_TABS, cell, blank, masterKey, masterFields, billItemKey, buildTables, snapshotOf } from './schema.js';

const cfg = env.sheets;
export const status = { enabled: cfg.enabled, configured: false, running: false, lastSync: null, lastError: '', lastReason: '', cycles: 0, log: [] };
let active = false, running = false, queued = false, timer = null, lens = {};
const hash = (x) => crypto.createHash('sha1').update(JSON.stringify(x)).digest('hex');
const nameKey = (s) => String(s || '').trim().toLowerCase();

const addLog = (tab, ref, result, message) => { status.log.unshift({ time: new Date().toISOString().replace('T', ' ').slice(0, 19), tab, ref, result, message }); status.log.length = Math.min(status.log.length, 200); };

async function loadSnaps() { const docs = await SyncState.find(); return Object.fromEntries(docs.map((d) => [d._id, d.data || {}])); }
const saveSnap = (tab, data) => SyncState.findByIdAndUpdate(tab, { data }, { upsert: true });

// ------------------------------------------------ Sheet -> CRM
async function pullMaster(tab, rows, snap, force) {
  const coll = MASTER_TABS[tab]; const seen = new Set();
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]; if (blank(row)) continue;
    const id = cell(row[0]); const ref = `row ${i + 1}`; const f = masterFields(tab, row);
    try {
      if (!id) { if (!f.name) continue; await ops.createMaster(coll, f); addLog(tab, ref, 'added', `New record "${f.name}" created from sheet`); force.add(tab); continue; }
      seen.add(id);
      const prev = snap.rows?.[id]; if (prev === undefined) continue;
      if (masterKey(tab, row) !== prev) { await ops.updateMaster(coll, id, f); addLog(tab, ref, 'updated', `"${f.name}" updated from sheet`); force.add(tab); }
    } catch (e) { addLog(tab, ref, 'rejected', e.message); force.add(tab); }
  }
  if (cfg.allowDelete && snap.rows) {
    for (const id of Object.keys(snap.rows)) if (!seen.has(id)) { try { await ops.deleteMaster(coll, id); addLog(tab, id, 'deleted', 'Row removed in sheet'); } catch (e) { addLog(tab, id, 'rejected', e.message); } force.add(tab); }
  }
}

async function pullBills(tab, kind, rows, snap, force, db) {
  const partyList = kind === 'purchase' ? db.vendors : db.customers; const existing = kind === 'purchase' ? db.purchases : db.sales;
  const parties = new Map(partyList.map((p) => [nameKey(p.name), p.id])); const products = new Map(db.products.map((p) => [nameKey(p.name), p.id]));
  const byNo = new Map(existing.map((b) => [nameKey(b.no), b.id]));
  const groups = new Map();
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]; if (blank(row)) continue;
    const id = cell(row[0]), label = cell(row[1]);
    const key = id ? `ID:${id}` : label ? (byNo.has(nameKey(label)) ? `ID:${byNo.get(nameKey(label))}` : `NEW:${label}`) : null;
    if (!key) { addLog(tab, `row ${i + 1}`, 'rejected', 'For a new bill type a temporary Bill No (e.g. NEW1) in the Bill No column; the same label groups its item rows.'); force.add(tab); continue; }
    if (!groups.has(key)) groups.set(key, []); groups.get(key).push({ row, n: i + 1 });
  }
  const seen = new Set();
  for (const [key, list] of groups) {
    const first = list[0].row; const ref = `${key.startsWith('NEW') ? key.slice(4) : (existing.find((b) => `ID:${b.id}` === key)?.no || key)} (row ${list[0].n})`;
    try {
      const partyId = parties.get(nameKey(first[3]));
      const items = list.map(({ row }) => ({ name: cell(row[4]), productId: products.get(nameKey(row[4])), qty: num(cell(row[5], 'n')), rate: num(cell(row[7], 'n')) })).filter((x) => x.name || x.qty);
      const bad = items.find((x) => !x.productId);
      const body = { date: cell(first[2], 'd') || undefined, partyId, items, note: cell(first[13]) };
      const sheetPaid = num(cell(first[10], 'n'));
      if (key.startsWith('NEW:')) {
        if (!partyId) throw new Error(`${kind === 'purchase' ? 'Vendor' : 'Customer'} "${cell(first[3])}" not found. Add it in the ${kind === 'purchase' ? 'Vendors' : 'Customers'} tab first.`);
        if (bad) throw new Error(`Product "${bad.name}" not found. Add it in the Products tab first.`);
        const made = await ops.createBill(kind, { ...body, paid: sheetPaid, mode: 'Google Sheet' }, { notify: cfg.notifyNewSale });
        addLog(tab, ref, 'added', `Created ${made.no} from sheet`); force.add(tab); continue;
      }
      const id = key.slice(3); seen.add(id);
      const prev = snap.bills?.[id]; if (!prev) continue;
      const cur = existing.find((b) => b.id === id); if (!cur) { addLog(tab, ref, 'rejected', 'Bill no longer exists'); force.add(tab); continue; }
      const structNow = JSON.stringify(list.map(({ row }) => billItemKey(row)));
      if (structNow !== prev.s) {
        if (!partyId) throw new Error(`Party "${cell(first[3])}" not found`);
        if (bad) throw new Error(`Product "${bad.name}" not found`);
        await ops.updateBill(kind, id, body); addLog(tab, ref, 'updated', `${cur.no} updated from sheet`); force.add(tab);
      }
      if (Math.abs(sheetPaid - prev.p) > 0.001) {
        const now = await paidOf(kind, id);
        if (sheetPaid > now + 0.001) { await ops.addPayment({ kind, refId: id, amount: sheetPaid - now, mode: 'Google Sheet', note: 'Entered in Google Sheet' }); addLog(tab, ref, 'payment', `Payment of ${sheetPaid - now} recorded on ${cur.no}`); }
        else if (sheetPaid < now - 0.001) addLog(tab, ref, 'rejected', 'Paid amount cannot be reduced from the sheet. Delete the payment inside the app.');
        force.add(tab);
      }
    } catch (e) { addLog(tab, ref, 'rejected', e.message); force.add(tab); }
  }
  if (cfg.allowDelete && snap.bills) {
    for (const id of Object.keys(snap.bills)) if (!seen.has(id)) { try { await ops.deleteBill(kind, id); addLog(tab, id, 'deleted', 'Bill rows removed in sheet'); } catch (e) { addLog(tab, id, 'rejected', e.message); } force.add(tab); }
  }
}

// ------------------------------------------------ CRM -> Sheet
const canon = (rows) => (rows || []).map((r) => { const a = r.map((v) => cell(v)); while (a.length && a[a.length - 1] === '') a.pop(); return a; });
async function push(force, snaps, read) {
  const db = await ops.loadAll(); const inv = await ops.inventory();
  const tables = buildTables(JSON.parse(JSON.stringify(db)), inv);
  tables['Sync Log'] = [COLS['Sync Log'].map((x) => x.h), ...status.log.map((l) => [l.time, l.tab, l.ref, l.result, l.message])];
  const write = {}, hashes = {};
  for (const tab of ALL_TABS) {
    hashes[tab] = hash(tables[tab]);
    // also rewrite when the sheet drifted from the CRM (e.g. a row was deleted or a rejected edit is still there)
    const drift = read[tab] && hash(canon(read[tab])) !== hash(canon(tables[tab]));
    if (force.has(tab) || drift || snaps[tab]?.hash !== hashes[tab]) write[tab] = tables[tab];
  }
  const sheetTabs = Object.keys(write);
  if (sheetTabs.length) await sheetsApi.write(write, lens);
  for (const tab of sheetTabs) { lens[tab] = write[tab].length; await saveSnap(tab, { hash: hashes[tab], ...snapshotOf(tab, write[tab]) }); }
  return sheetTabs;
}

// ------------------------------------------------ cycle / scheduling
export async function runCycle(reason = 'poll') {
  if (!active) return { skipped: true };
  if (running) { queued = true; return { queued: true }; }
  running = true; status.running = true; status.lastReason = reason;
  try {
    const read = await sheetsApi.read(EDITABLE);
    Object.entries(read).forEach(([t, r]) => { lens[t] = Math.max(lens[t] || 0, r.length); });
    const snaps = await loadSnaps(); const force = new Set();
    for (const tab of Object.keys(MASTER_TABS)) await pullMaster(tab, read[tab], snaps[tab] || {}, force);
    const db2 = JSON.parse(JSON.stringify(await ops.loadAll()));
    for (const tab of Object.keys(BILL_TABS)) await pullBills(tab, BILL_TABS[tab], read[tab], snaps[tab] || {}, force, db2);
    const wrote = await push(force, snaps, read);
    status.lastSync = new Date().toISOString(); status.lastError = ''; status.cycles++;
    return { wrote };
  } catch (e) { status.lastError = e.message; console.error('[sheets]', e.message); return { error: e.message }; }
  finally { running = false; status.running = false; if (queued) { queued = false; setImmediate(() => runCycle('queued')); } }
}
// Call after any CRM change; waits a moment so several quick edits become one write.
export function scheduleSync(delay = 2000) {
  if (!active) return;
  clearTimeout(timer); timer = setTimeout(() => runCycle('crm-change'), delay);
}
export async function startSheetsSync() {
  status.configured = isConfigured();
  if (!cfg.enabled) return;
  if (!status.configured) { status.lastError = 'Set GOOGLE_SHEET_ID and Google service account credentials in .env'; console.warn('[sheets] SHEETS_SYNC=true but credentials are missing'); return; }
  try { await sheetsApi.ensureTabs(ALL_TABS); } catch (e) { status.lastError = e.message; console.error('[sheets]', e.message); return; }
  active = true; await runCycle('startup');
  setInterval(() => runCycle('poll'), Math.max(10, cfg.pollSeconds) * 1000);
  console.log(`Google Sheets sync on (every ${cfg.pollSeconds}s)`);
}
export const sheetUrl = () => (cfg.id ? `https://docs.google.com/spreadsheets/d/${cfg.id}` : '');
