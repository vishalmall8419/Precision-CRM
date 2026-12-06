// One-time OAuth2 setup script for Google Drive invoice backup.
// Run: npm --prefix server run drive:auth
import 'dotenv/config';
import http from 'http';
import readline from 'readline';
import { google } from 'googleapis';

const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || '';
const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || '';
const REDIRECT_URI = 'http://localhost:5000/oauth2callback';
const SCOPE = ['https://www.googleapis.com/auth/drive.file'];

if (!clientId || !clientSecret) {
  console.error('\nError: server/.env me GOOGLE_OAUTH_CLIENT_ID aur GOOGLE_OAUTH_CLIENT_SECRET pehle bharo.\n');
  process.exit(1);
}

const oauth2 = new google.auth.OAuth2(clientId, clientSecret, REDIRECT_URI);
const authUrl = oauth2.generateAuthUrl({
  access_type: 'offline',
  prompt: 'consent',
  scope: SCOPE,
});

console.log('\n1. Is URL ko browser me kholo aur apne Gmail se Allow karo:\n');
console.log(authUrl);
console.log('\n2. Redirect hone par agar ye script port 5000 par chal rahi hai to token khud aa jayega.');
console.log('   Agar port 5000 busy ho to browser URL se "code=" ke baad wala hissa (ya poora URL) yahan paste karo:\n');

let done = false;
async function exchange(rawInput) {
  if (done) return;
  let code = String(rawInput || '').trim();
  if (code.includes('code=')) {
    try {
      const u = new URL(code.startsWith('http') ? code : `http://localhost/?${code}`);
      code = u.searchParams.get('code') || code;
    } catch { /* fallback to raw */ }
  }
  if (!code) return;
  done = true;
  try {
    const { tokens } = await oauth2.getToken(code);
    if (!tokens.refresh_token) {
      console.error('\nRefresh token nahi mila. Google Account > Security > Third-party access se app remove karke dobara try karein.\n');
    } else {
      console.log('\nSuccess! Ye line server/.env me daal do:\n');
      console.log(`GOOGLE_OAUTH_REFRESH_TOKEN=${tokens.refresh_token}\n`);
    }
  } catch (err) {
    console.error('\nToken exchange fail hua:', err.message);
  } finally {
    server.close();
    rl.close();
    process.exit(0);
  }
}

const server = http.createServer((req, res) => {
  if (!req.url?.startsWith('/oauth2callback')) return res.end('OK');
  const u = new URL(req.url, 'http://localhost:5000');
  const code = u.searchParams.get('code');
  const err = u.searchParams.get('error');
  if (err) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end(`OAuth error: ${err}`);
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end('<h3>Google Drive auth complete! Terminal me refresh token dekhein.</h3>');
  exchange(code);
});

server.on('error', () => {
  console.log('(Port 5000 abhi use me hai — browser redirect ke baad address bar se code/URL yahan paste karein)');
});
server.listen(5000);

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl.on('line', (line) => exchange(line));
