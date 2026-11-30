// Calls to the speech-to-text and LLM providers (OpenAI by default; any
// OpenAI-compatible endpoint, e.g. Groq, works). The LLM is used ONLY to:
//   1. extract facts into strict JSON,
//   2. transliterate Devanagari to Roman script,
//   3. draft letters from confirmed facts.
// It never decides whether a rule passes; shared/engine.js does that.

import { config } from './config.js';

export class ProviderError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function withTimeout(promiseFn, ms) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    return await promiseFn(ctrl.signal);
  } catch (e) {
    if (e.name === 'AbortError') throw new ProviderError('The AI service took too long to answer.', 504);
    throw e;
  } finally {
    clearTimeout(id);
  }
}

function explain(status, body) {
  if (status === 401) return 'The API key was rejected. Check the key in .env.';
  if (status === 429) return 'The AI service is rate-limited or out of credit. Try again, or use the demo / typing.';
  if (status === 404) return `Model not found. Set a model your account has (STT_MODEL / LLM_MODEL). ${body?.error?.message || ''}`.trim();
  return body?.error?.message || `AI service error (${status}).`;
}

const EXT = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'mp4', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/m4a': 'm4a' };

// Words that help Whisper with Indian banking speech.
const STT_PROMPT =
  'Credit card bill, due date, late fee, GST, UPI, NEFT, minimum amount due, complaint number, RBI Ombudsman, HDFC, ICICI, SBI Card, Axis, Kotak, IDFC FIRST. Mera bill 5 November ko due tha, maine 7 November ko pay kiya.';

/** Speech-to-text. `lang` is the toggle's language, used as Whisper's hint. */
export async function transcribeAudio(buffer, mime, lang) {
  const type = (mime || 'audio/webm').split(';')[0];
  const form = new FormData();
  form.append('file', new Blob([buffer], { type }), `speech.${EXT[type] || 'webm'}`);
  form.append('model', config.stt.model);
  if (lang) form.append('language', lang);
  form.append('prompt', STT_PROMPT);
  form.append('temperature', '0');
  form.append('response_format', 'json');
  return withTimeout(async (signal) => {
    const res = await fetch(`${config.stt.baseUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.stt.apiKey}` },
      body: form,
      signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new ProviderError(explain(res.status, body), res.status);
    return String(body.text || '').trim();
  }, 45000);
}

/** Chat completion that must return a JSON object. */
export async function chatJSON(system, user, { temperature = 0, maxTokens = 1800 } = {}) {
  const payload = {
    model: config.llm.model,
    temperature,
    max_tokens: maxTokens,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: typeof user === 'string' ? user : JSON.stringify(user) },
    ],
  };
  return withTimeout(async (signal) => {
    let res = await fetch(`${config.llm.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.llm.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    let body = await res.json().catch(() => ({}));
    // Some compatible providers reject response_format; retry once without it.
    if (res.status === 400 && /response_format/i.test(body?.error?.message || '')) {
      delete payload.response_format;
      res = await fetch(`${config.llm.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.llm.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });
      body = await res.json().catch(() => ({}));
    }
    if (!res.ok) throw new ProviderError(explain(res.status, body), res.status);
    const text = body?.choices?.[0]?.message?.content || '';
    return parseJSONLoose(text);
  }, 45000);
}

export function parseJSONLoose(text) {
  try {
    return JSON.parse(text);
  } catch {
    const m = String(text).match(/\{[\s\S]*\}/);
    if (m) {
      try {
        return JSON.parse(m[0]);
      } catch {
        /* fall through */
      }
    }
    throw new ProviderError('The AI answer was not valid JSON.', 502);
  }
}

// Whisper sometimes "hears" these in silence or noise.
const HALLUCINATIONS = [/^thank(s| you)( for watching)?[.!]*$/i, /^(you|bye)[.!]*$/i, /^धन्यवाद[।.!]*$/u, /^subtitles? by/i, /^\W*$/u];
export function looksUnreliable(text) {
  const t = String(text || '').trim();
  if (t.length < 3) return true;
  return HALLUCINATIONS.some((re) => re.test(t));
}

export const hasDevanagari = (s) => /[ऀ-ॿ]/.test(s || '');
