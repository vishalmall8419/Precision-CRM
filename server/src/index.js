import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);
import bcrypt from 'bcryptjs';
import { app } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { User } from './models/index.js';
import { startScheduler } from './services/reminders.js';
import { startSheetsSync } from './services/sheets/sync.js';

// The database starts empty except for these two users, read from .env. No demo data anywhere.
async function ensureUsers() {
  const wanted = [
    { name: process.env.SUPER_ADMIN_NAME || 'Super Admin', email: process.env.SUPER_ADMIN_EMAIL, password: process.env.SUPER_ADMIN_PASSWORD, role: 'super_admin' },
    { name: process.env.ADMIN_NAME || 'Admin', email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD, role: 'admin' },
  ];
  for (const u of wanted) {
    if (!u.email || !u.password) throw new Error(`Set ${u.role === 'admin' ? 'ADMIN' : 'SUPER_ADMIN'}_EMAIL and _PASSWORD in server/.env`);
    if (await User.exists({ email: u.email.toLowerCase() })) continue;
    await User.create({ name: u.name, email: u.email, role: u.role, passwordHash: await bcrypt.hash(u.password, 10) });
    console.log(`User created: ${u.email} (${u.role})`);
  }
}
await connectDB();
await ensureUsers();
startScheduler();
await startSheetsSync();
app.listen(env.port, () => console.log(`API running on http://localhost:${env.port}`));
