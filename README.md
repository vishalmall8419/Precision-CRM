# Precision CRM
 
CRMS for a valve manufacturing business: purchases, sales, inventory, job-work production, payments and invoices, with AI global search (Gemini + Whisper voice) and Google Sheets sync. Built with React + Vite, Express and MongoDB.
 
## Quick start (one command)
 
Requirements: Node 18+ and MongoDB Atlas (or a local `mongod`).
 
```bash
npm install                              # installs root + server packages
cp server/.env.example server/.env       # Windows: copy server\.env.example server\.env
# Fill server/.env: MONGO_URI, JWT_SECRET, default users and the optional GEMINI / WHISPER / SMTP keys
npm run dev                              # API http://localhost:5000 + web http://localhost:5173, together
```
 
On first start the server creates only the two users defined by `SUPER_ADMIN_*` and `ADMIN_*` in `.env`. The rest of the database stays empty (no demo data).
Add more users: `npm --prefix server run create:user -- "Name" email@x.com Password123 admin`
 
Notes:
- With MongoDB Atlas, add your IP under **Network Access**. The server sets `dns.setServers(["8.8.8.8","8.8.4.4"])` to avoid `mongodb+srv` DNS failures on some networks.
- In production set `VITE_API_URL` to the API origin and `CLIENT_URL` in `server/.env`.
- Admin and Super Admin share one dashboard and the same rights (`server/src/middleware/auth.js`, `src/auth/AuthContext.jsx`, `src/config/menu.js`).
 
## Global search (AI + voice)
 
The header search box shows instant matches while you type (customers, vendors, products, stock, bills, work orders, machines, rejections).
Press **Enter** (or the sparkle button) and Gemini understands the query in Hindi, English or Hinglish, opens the right page and filters its table (`/page?q=...`). The mic button records your voice and Whisper turns it into text. Shortcut: `Ctrl+K`.
 
Keys in `server/.env`:
- `GEMINI_API_KEY` for AI search, Smart Import and Ask-your-data (free key: https://aistudio.google.com/apikey).
- `WHISPER_API_KEY` for voice. OpenAI `whisper-1` by default, or the free Groq option:
  `WHISPER_API_BASE=https://api.groq.com/openai/v1`, `WHISPER_MODEL=whisper-large-v3-turbo` (key: https://console.groq.com/keys).
 
## Business flow
 
Vendor -> **Purchase** (kg / pcs / ltr, part paid, rest due) -> **Inventory IN**
Customer -> **Sale / Invoice** (part received, rest due) -> **Inventory OUT**
Every payment (`Pay due` / `Receive due`) becomes a receipt in **Payments**; an invoice shows all receipts and the balance.
Stock = total purchased - total sold (live, `src/store/selectors.js`).
 
## Valve company flow
 
- **Products** have a category (raw / consumable / small part / semi-finished / finished / scrap) and an optional bill of materials (what one valve needs).
- **Work Orders**: machining (own CNC/BMC or outside job work), plating and assembly. Materials leave stock when sent; output and scrap enter stock when received. Job-work charges are payable to the vendor in parts.
- **Costing**: weighted-average cost per piece (material + job work + plating + parts - scrap value). Sales show cost and margin.
- **Rejected / Returns**: record a customer return against an invoice (credit note), then rework and restock, send to a vendor for rework, or scrap.
- **Material Tree**: pick a raw material and follow supplier -> machining -> plating -> assembly -> finished -> customers.
- **Dashboard**: hourly to yearly or any date range, compared with the previous period (sales, cash flow, production, scrap, returns, ageing, top customers / vendors / products).
- **Smart Import (AI)**: bill photo, PDF, Word, Excel or CSV creates vendor, products, bill and ledger (needs `GEMINI_API_KEY`; Excel/CSV also work without it).
 
## Import / Export
 
- Import: CSV, Excel or a public Google Sheet link, with automatic column mapping.
- Export: Excel, CSV or Google Sheets (copy-paste) from every page.
 
## Google Sheets sync (optional)
 
Set `SHEETS_SYNC=true`, `GOOGLE_SHEET_ID` and a service account (`GOOGLE_SERVICE_ACCOUNT_FILE=./google-key.json`, or `GOOGLE_SERVICE_ACCOUNT_EMAIL` + `GOOGLE_PRIVATE_KEY`). Share the sheet with the service account email as **Editor**. The server polls every `SHEETS_POLL_SECONDS`. For instant sync after deployment, use `server/google-apps-script.gs` together with `SHEETS_WEBHOOK_SECRET`.
 
## Email and WhatsApp (optional)
 
- Email: set `SMTP_*` (Gmail needs an App Password, https://myaccount.google.com/apppasswords). Without `SMTP_HOST`, emails only print in the server console.
- WhatsApp: WhatsApp Business Cloud API (`WHATSAPP_*`). Empty means skipped.
 
## Security and deployment
 
See `docs/SECURITY.md`.
Production: copy `deploy/.env.production.example` to `.env` and `server/.env.production.example` to `server/.env.production`, put TLS files in `deploy/certs`, then run `docker compose up -d --build` (Docker files are untested).
Passwords must be 10+ characters with upper-case, lower-case and a number. Login uses a short-lived in-memory token plus an httpOnly refresh cookie.
Never commit `server/.env` or `google-key.json` (both are in `.gitignore`).
 