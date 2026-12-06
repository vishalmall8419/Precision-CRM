import 'dotenv/config';
const need = (k, d) => { const v = process.env[k] ?? d; if (v === undefined) throw new Error(`Missing env ${k}`); return v; };
export const env = {
  port: +need('PORT', 5000),
  nodeEnv: need('NODE_ENV', 'development'),
  mongoUri: need('MONGO_URI', 'mongodb://127.0.0.1:27017/crms_business'),
  jwtSecret: need('JWT_SECRET'),
  jwtExpires: need('JWT_EXPIRES', '7d'),
  clientUrl: need('CLIENT_URL', 'http://localhost:5173'),
  smtp: { host: process.env.SMTP_HOST || '', port: +(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === 'true', user: process.env.SMTP_USER || '', pass: process.env.SMTP_PASS || '' },
  mailFrom: process.env.MAIL_FROM || 'CRMS Business <no-reply@example.com>',
  company: { name: process.env.COMPANY_NAME || 'CRMS Business', phone: process.env.COMPANY_PHONE || '', address: process.env.COMPANY_ADDRESS || '' },
  whatsapp: { token: process.env.WHATSAPP_TOKEN || '', phoneId: process.env.WHATSAPP_PHONE_ID || '', version: process.env.WHATSAPP_API_VERSION || 'v21.0', apiBase: process.env.WHATSAPP_API_BASE || 'https://graph.facebook.com', countryCode: process.env.DEFAULT_COUNTRY_CODE || '91', template: process.env.WHATSAPP_TEMPLATE_NAME || '', templateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'en' },
  sheets: {
    enabled: process.env.SHEETS_SYNC === 'true', id: process.env.GOOGLE_SHEET_ID || '',
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '', key: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'), file: process.env.GOOGLE_SERVICE_ACCOUNT_FILE || '',
    apiBase: process.env.GOOGLE_SHEETS_API_BASE || 'https://sheets.googleapis.com', tokenUrl: process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token',
    pollSeconds: +(process.env.SHEETS_POLL_SECONDS || 30), allowDelete: process.env.SHEETS_ALLOW_DELETE === 'true', notifyNewSale: process.env.SHEETS_NOTIFY_NEW_SALE === 'true', webhookSecret: process.env.SHEETS_WEBHOOK_SECRET || '',
  },
  drive: {
    enabled: process.env.GOOGLE_DRIVE_ENABLED === 'true',
    clientId: process.env.GOOGLE_OAUTH_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET || '',
    refreshToken: process.env.GOOGLE_OAUTH_REFRESH_TOKEN || '',
    rootFolderId: process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID || '',
  },
  gemini: { key: process.env.GEMINI_API_KEY || '', model: process.env.GEMINI_MODEL || 'gemini-2.5-flash', apiBase: process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com' },
  whisper: { key: process.env.WHISPER_API_KEY || process.env.OPENAI_API_KEY || '', apiBase: (process.env.WHISPER_API_BASE || 'https://api.openai.com/v1').replace(/\/$/, ''), model: process.env.WHISPER_MODEL || 'whisper-1', language: process.env.WHISPER_LANGUAGE || '' },
  autoPaymentNotices: process.env.AUTO_PAYMENT_NOTICES !== 'false',
  autoReminders: process.env.AUTO_REMINDERS === 'true',
  notifyEmail: process.env.NOTIFY_EMAIL || '',
};

// Refuse to boot with weak secrets in production.
if (env.nodeEnv === 'production') {
  if (env.jwtSecret.length < 32) { console.error('JWT_SECRET must be at least 32 characters in production'); process.exit(1); }
  if (!process.env.CLIENT_URL) { console.error('Set CLIENT_URL (your website origin) in production'); process.exit(1); }
}
env.trustProxy = process.env.TRUST_PROXY === 'true';
