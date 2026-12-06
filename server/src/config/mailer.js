import nodemailer from 'nodemailer';
import { env } from './env.js';

// Real SMTP when SMTP_HOST is set; otherwise emails are logged (so the app still works in development).
const live = !!env.smtp.host;
const transporter = live
  ? nodemailer.createTransport({ host: env.smtp.host, port: env.smtp.port, secure: env.smtp.secure, auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined })
  : nodemailer.createTransport({ jsonTransport: true });

export async function sendMail({ to, subject, html, text, attachments }) {
  if (!to) return { sent: false, reason: 'No recipient email' };
  const info = await transporter.sendMail({ from: env.mailFrom, to, subject, html, text, attachments });
  if (!live) { const links = (String(html || '').match(/href="([^"]+)"/g) || []).join(' ');
    console.log(`[mail:dev] to=${to} subject="${subject}" ${links}`); return { sent: false, reason: 'SMTP not configured (email logged in server console)' }; }
  return { sent: true, id: info.messageId };
}
