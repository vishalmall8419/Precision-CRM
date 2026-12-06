# Security, speed and system design

> "Unhackable" does not exist. This project follows the standard layers that make an attack hard, slow and visible.
> Final safety also depends on how and where you host it (checklist below).

## 1. What the application already does

| Risk | Protection in the code |
|---|---|
| Stolen password / brute force | bcrypt (cost 12), 10+ char password rule, 5 wrong tries lock the account 15 min, login rate-limit (nginx + app), same error for unknown email, equal timing |
| Stolen token (XSS) | Access token lives **only in memory** (not localStorage), expires in 15 min. Refresh token is an **httpOnly, SameSite=Strict, Secure** cookie, rotates on every use, stored hashed in DB |
| CSRF | SameSite=Strict cookie + required `X-Requested-With` header on cookie endpoints + CORS limited to your site |
| NoSQL injection | Every request is scanned: keys starting with `$` or containing `.`, huge strings, deep objects are rejected. Mongoose strict schemas with enums and min/max |
| XSS | React escapes output; strict CSP (`script-src 'self'`) tested in a real browser with zero violations |
| Clickjacking / sniffing | `frame-ancestors 'none'`, X-Frame-Options, nosniff, HSTS (nginx) |
| Session theft after password change | Password change / reset / "logout all" bumps `tokenVersion` -> every old token dies |
| Abuse / DoS | Global rate limit 600/min, AI 30/min, body limit 2 MB (28 MB only for AI uploads), request timeouts in nginx |
| Malicious upload | 18 MB cap, only image/PDF/docx/xlsx/csv; vulnerable `xlsx` library **removed** (replaced by exceljs) |
| No trail | Audit log of every change and every login (who, what, IP), kept 1 year, visible in *Activity Log* |
| Weak config | In production the server refuses to start with a short `JWT_SECRET` or without `CLIENT_URL` |
| Business-rule bypass | Stock, overpayment, duplicate bills, used-record deletion are enforced on the **server**, not only in the UI |
| Dependencies | `npm audit --omit=dev`: 0 high / 0 critical (7 moderate, all inside exceljs's own sub-packages: glob CLI and uuid, not reachable by our code) |

## 2. Speed (system design)

* **One replay of stock history** builds stock, average cost, scrap, rejected goods and profit in a single sorted pass (O(n log n)).
* **Version cache**: every database write bumps a counter; answers (`/bootstrap`, `/analytics`) are cached until the next write.
* **ETag / 304**: the browser polls every 30 s but only downloads data when something changed. JSON is gzip-compressed.
* **MongoDB indexes** on date, party, payment reference, work-order status.
* **Code splitting**: login page ~90 KB gzip. Charts, tables and Excel code load only on the pages that need them (before: one 2 MB file).
* Dashboard numbers for any range (hour / day / week / month / year) are computed on the server, not in the browser.

## 3. Hosting checklist (the part only you can do)

1. **TLS**: `certbot certonly --standalone -d your-domain.com`, copy `fullchain.pem` and `privkey.pem` into `deploy/certs/`. Renew automatically.
2. **Server OS** (Ubuntu): `ufw default deny incoming; ufw allow 22,80,443/tcp; ufw enable`. Install `fail2ban`, `unattended-upgrades`. SSH with keys only (`PasswordAuthentication no`, `PermitRootLogin no`). Never run the app as root.
3. **Docker stack** (`docker-compose.yml`): MongoDB has authentication and **no published port**; the API container is read-only, non-root, all capabilities dropped; only nginx is public.
4. **Secrets**: use long random values (`openssl rand -hex 48`). Change the example admin passwords at first login. Never commit `.env`.
5. **Backups**: `deploy/backup.sh` daily via cron and copy the archives off the server (another machine or cloud storage). Test a restore once.
6. **MongoDB Atlas instead of local Mongo?** Turn on IP allow-list and use a user limited to the one database.
7. **Email / WhatsApp / Gemini / Google keys** only in `server/.env.production`, never in the frontend.
8. Keep software updated: `npm audit` monthly, rebuild images regularly.

## 4. Honest limits

* Docker / nginx files were written but **not run** in the build environment (no Docker there). Test on a staging server first.
* The cache is in memory (one API process). With several API servers replace it with Redis.
* No two-factor login yet, and no WAF / DDoS service. For a public website put Cloudflare in front.
* CSP allows inline *styles* (needed by the chart and table libraries), not inline scripts.
* Admin and Super Admin have identical rights by your design, so one stolen admin account can do everything. Use strong passwords, and consider 2FA next.
