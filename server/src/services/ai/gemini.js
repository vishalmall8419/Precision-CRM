// Google Gemini (free tier via Google AI Studio key). Reads text, images and PDFs and returns JSON.
import { env } from '../../config/env.js';
import { HttpError } from '../../middleware/error.js';

export const aiEnabled = () => !!env.gemini.key;
async function generate(parts, { json = true } = {}) {
  if (!aiEnabled()) throw new HttpError(400, 'AI is not configured. Add a free GEMINI_API_KEY (Google AI Studio) in server/.env');
  const res = await fetch(`${env.gemini.apiBase}/v1beta/models/${env.gemini.model}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.gemini.key },
    body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { temperature: 0, ...(json ? { responseMimeType: 'application/json' } : {}) } }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(502, `Gemini error: ${j.error?.message || res.status}`);
  const text = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  if (!text) throw new HttpError(502, 'Gemini returned an empty answer (file may be unreadable)');
  return text;
}
export async function geminiJSON(parts) {
  const text = await generate(parts, { json: true });
  try { return JSON.parse(text.replace(/^```json\s*|```$/g, '').trim()); } catch { throw new HttpError(502, 'Gemini answer was not valid JSON, please retry'); }
}
export const geminiText = (parts) => generate(parts, { json: false });
