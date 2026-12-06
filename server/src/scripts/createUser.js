// usage: npm run create:user -- "Name" email@x.com Password123 admin|super_admin
import bcrypt from 'bcryptjs';
import { connectDB } from '../config/db.js';
import { User } from '../models/index.js';
const [name, email, password, role = 'admin'] = process.argv.slice(2);
if (!name || !email || !password) { console.log('usage: npm run create:user -- "Name" email password [admin|super_admin]'); process.exit(1); }
await connectDB();
await User.create({ name, email, role, passwordHash: await bcrypt.hash(password, 10) });
console.log('User created'); process.exit(0);
