/**
 * OPTIONAL - makes Google Sheet edits reach the CRM instantly (instead of waiting for the next poll).
 * 1. Open your Google Sheet -> Extensions -> Apps Script, paste this code.
 * 2. Set WEBHOOK_URL (must be a public https URL of your API) and SECRET (= SHEETS_WEBHOOK_SECRET in server/.env).
 * 3. Triggers (clock icon) -> Add trigger -> function: onSheetEdit, event source: From spreadsheet, event type: On edit.
 * Without this the server still checks the sheet every SHEETS_POLL_SECONDS.
 */
const WEBHOOK_URL = 'https://YOUR-API-DOMAIN/api/sheets/webhook';
const SECRET = 'same-as-SHEETS_WEBHOOK_SECRET';

function onSheetEdit(e) {
  const name = e && e.range ? e.range.getSheet().getName() : '';
  if (['Payments', 'Inventory', 'Sync Log'].indexOf(name) >= 0) return; // read-only tabs
  UrlFetchApp.fetch(WEBHOOK_URL + '?secret=' + encodeURIComponent(SECRET), { method: 'post', muteHttpExceptions: true });
}
