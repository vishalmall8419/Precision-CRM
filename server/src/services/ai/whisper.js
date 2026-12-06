// Speech -> text with Whisper (OpenAI whisper-1, or any compatible API such as Groq's free whisper-large-v3).
import { env } from '../../config/env.js';
import { HttpError } from '../../middleware/error.js';

export const whisperEnabled = () => !!env.whisper.key;
export async function transcribe({ data, mime = 'audio/webm' }) {
  if (!whisperEnabled()) throw new HttpError(400, 'Voice search is not configured. Add WHISPER_API_KEY (or OPENAI_API_KEY) in server/.env');
  const buf = Buffer.from(String(data).replace(/^data:[^,]*,/, ''), 'base64');
  if (!buf.length) throw new HttpError(400, 'Empty audio');
  const ext = /ogg/.test(mime) ? 'ogg' : /mp4|m4a|aac/.test(mime) ? 'm4a' : /wav/.test(mime) ? 'wav' : 'webm';
  const form = new FormData();
  form.append('file', new Blob([buf], { type: mime }), `voice.${ext}`);
  form.append('model', env.whisper.model);
  form.append('response_format', 'json');
  form.append('prompt', 'Business search in Hindi/English: customer, vendor, invoice, stock, payment, due, bill, work order, valve.');
  if (env.whisper.language) form.append('language', env.whisper.language);
  const res = await fetch(`${env.whisper.apiBase}/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${env.whisper.key}` }, body: form });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(502, `Whisper error: ${j.error?.message || res.status}`);
  return String(j.text || '').trim();
}
