// Calls to the speech-to-text and LLM providers (OpenAI by default; any
// OpenAI-compatible endpoint, e.g. Groq, works). The LLM is used ONLY to:
//   1. extract facts into strict JSON,
//   2. transliterate Devanagari to Roman script,
//   3. draft letters from confirmed facts.
// It never decides whether a rule passes; shared/engine.js does that.

import { config, TIMEOUTS, hasSttPrimary, hasSttBackup, providerName } from './config.js';

/** kind tells the browser which message to show: timeout | network | key | busy | failed. */
export class ProviderError extends Error {
  constructor(message, status, kind) {
    super(message);
    this.status = status;
    this.kind = kind || (status === 401 || status === 403 ? 'key' : status === 429 ? 'busy' : status === 504 ? 'timeout' : 'failed');
  }
}

export async function withTimeout(promiseFn, ms) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    return await promiseFn(ctrl.signal);
  } catch (e) {
    if (e.name === 'AbortError') throw new ProviderError('The AI service took too long to answer.', 504);
    // fetch() itself failed: no network, DNS, or the provider refused the connection.
    if (e instanceof TypeError && /fetch/i.test(e.message)) throw new ProviderError(`Could not reach the AI service (${e.cause?.code || e.message}).`, 502, 'network');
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

/**
 * When a model rejects a request setting (400 "Unsupported parameter ..."),
 * adjust and retry, so older chat models, newer reasoning models and other
 * OpenAI-compatible providers all work without code changes.
 * Returns true if something was changed and the call should be retried.
 */
export function adaptToError(payload, message) {
  const m = String(message || '');
  if (/max_tokens/.test(m) && 'max_tokens' in payload) {
    payload.max_completion_tokens = Math.max(payload.max_tokens * 3, 6000); // reasoning tokens count too
    delete payload.max_tokens;
    return true;
  }
  for (const k of ['temperature', 'response_format', 'reasoning_effort', 'max_completion_tokens', 'prompt', 'language']) {
    if (m.includes(k) && k in payload) {
      delete payload[k];
      return true;
    }
  }
  return false;
}

/** Newer OpenAI models (gpt-5 and later, o-series) are reasoning models. */
export const isReasoningModel = (model) => /^(o\d|gpt-([5-9]|\d{2}))/i.test(model || '');

/** Speech-to-text. `lang` is the toggle's language, used as the model's hint. */
export async function transcribeAudio(buffer, mime, lang, provider = config.stt, ms = TIMEOUTS.stt) {
  const type = (mime || 'audio/webm').split(';')[0];
  const fields = { model: provider.model, prompt: STT_PROMPT, temperature: '0', response_format: 'json' };
  if (lang) fields.language = lang;
  return withTimeout(async (signal) => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const form = new FormData();
      form.append('file', new Blob([buffer], { type }), `speech.${EXT[type] || 'webm'}`);
      for (const [k, v] of Object.entries(fields)) form.append(k, v);
      const res = await fetch(`${provider.baseUrl}/audio/transcriptions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${provider.apiKey}` },
        body: form,
        signal,
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) return String(body.text || '').trim();
      if (res.status === 400 && adaptToError(fields, body?.error?.message)) continue;
      throw new ProviderError(explain(res.status, body), res.status);
    }
    throw new ProviderError('Speech-to-text rejected the request.', 400);
  }, ms);
}

/** After the main speech-to-text fails, go straight to the backup for this long (no second wait on every sentence). */
export const STT_SKIP_MS = 120000;
let mainDownUntil = 0;
export const resetSttFailover = () => (mainDownUntil = 0);

const sttTag = (p, backup) => ({ provider: providerName(p.baseUrl), model: p.model, backup });

/**
 * Speech-to-text with a backup (Groq by default). The main provider gets a shorter time limit
 * when a backup exists; if it fails for any reason (time-out, no network, key, rate limit, error),
 * the same recording goes to the backup. For 2 minutes after a failure the backup is tried first.
 * Silence or noise is not a failure: an empty transcript is returned as is.
 * @returns {{ text: string, used: { provider, model, backup: boolean } }}
 */
export async function transcribeWithBackup(buffer, mime, lang, { now = Date.now } = {}) {
  const main = hasSttPrimary() ? config.stt : null;
  const backup = hasSttBackup() ? config.sttBackup : null;
  if (!backup) return { text: await transcribeAudio(buffer, mime, lang, main, TIMEOUTS.stt), used: sttTag(main, false) };
  if (!main) return { text: await transcribeAudio(buffer, mime, lang, backup, TIMEOUTS.stt), used: sttTag(backup, false) };

  const tryMain = async () => {
    const text = await transcribeAudio(buffer, mime, lang, main, TIMEOUTS.sttFirst);
    mainDownUntil = 0;
    return { text, used: sttTag(main, false) };
  };
  const tryBackup = async () => ({ text: await transcribeAudio(buffer, mime, lang, backup, TIMEOUTS.sttBackup), used: sttTag(backup, true) });

  if (now() < mainDownUntil) {
    // The main one failed a moment ago: backup first, and the main one only if the backup fails too.
    try {
      return await tryBackup();
    } catch (e) {
      console.warn(`[api] backup speech-to-text failed (${e.kind}); trying the main one again`);
      return tryMain();
    }
  }
  try {
    return await tryMain();
  } catch (e) {
    mainDownUntil = now() + STT_SKIP_MS;
    console.warn(`[api] speech-to-text ${providerName(main.baseUrl)} failed (${e.kind}); using the backup, ${providerName(backup.baseUrl)}`);
    return tryBackup();
  }
}

/** Chat completion that must return a JSON object. */
export async function chatJSON(system, user, { temperature = 0, maxTokens = 1800, timeoutMs = TIMEOUTS.extract } = {}) {
  const model = config.llm.model;
  const payload = {
    model,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: typeof user === 'string' ? user : JSON.stringify(user) },
    ],
  };
  if (isReasoningModel(model)) {
    // Keep reasoning short: these are simple extraction/drafting jobs and the user is waiting.
    payload.reasoning_effort = 'low';
    payload.max_completion_tokens = Math.max(maxTokens * 3, 6000);
  } else {
    payload.temperature = temperature;
    payload.max_tokens = maxTokens;
  }
  return withTimeout(async (signal) => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const res = await fetch(`${config.llm.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.llm.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        const text = body?.choices?.[0]?.message?.content || '';
        if (!text.trim()) throw new ProviderError('The AI returned an empty answer (output limit reached). Try again.', 502);
        return parseJSONLoose(text);
      }
      if (res.status === 400 && adaptToError(payload, body?.error?.message)) continue;
      throw new ProviderError(explain(res.status, body), res.status);
    }
    throw new ProviderError('The AI service rejected the request.', 400);
  }, timeoutMs);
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
const HALLUCINATIONS = [/^thank(s| you)( for watching)?[.!]*$/i, /^(you|bye)[.!]*$/i, /^धन्यवाद[।.!]*$/u, /^subtitles? by/i, /^[\p{P}\p{S}\s]*$/u]; // last one: only punctuation/symbols. (\W would also match all-Devanagari text and drop every Hindi transcript.)
export function looksUnreliable(text) {
  const t = String(text || '').trim();
  if (t.length < 3) return true;
  return HALLUCINATIONS.some((re) => re.test(t));
}

export const hasDevanagari = (s) => /[ऀ-ॿ]/.test(s || '');

// Arzi's spoken voice when a key is set (natural Hindi). Without a key the
// browser's free voice is used instead.
// Pace: every line is a separate request, so the instructions pin ONE steady, moderate tempo
// (short phrases used to come out rushed, long ones slow). Expression stays: questions rise,
// key facts get a little weight, so it doesn't sound flat.
const TTS_PACE =
  'Keep one steady, moderate speaking pace from the first word to the last, and the same pace on every line, whether the line is short or long: do not rush short phrases or questions, and do not slow down on long sentences. Keep natural expression: let questions rise at the end, give dates and amounts slight emphasis, and pause briefly at commas and full stops.';
export const TTS_STYLE = {
  hi: `Speak natural Hindi in a warm, calm Indian voice, like a helpful bank officer. ${TTS_PACE} Read numbers and dates naturally in Hindi.`,
  en: `Speak clear Indian English in a warm, calm voice, like a helpful bank officer. ${TTS_PACE}`,
};

export async function synthesizeSpeech(text, lang) {
  const payload = {
    model: config.tts.model,
    voice: config.tts.voice,
    input: text,
    instructions: TTS_STYLE[lang] || TTS_STYLE.en,
    response_format: 'mp3',
  };
  return withTimeout(async (signal) => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await fetch(`${config.tts.baseUrl}/audio/speech`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.tts.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      const body = await res.json().catch(() => ({}));
      const msg = String(body?.error?.message || '');
      if (res.status === 400 && /voice/i.test(msg) && payload.voice !== 'coral') {
        payload.voice = 'coral'; // a voice every speech model supports
        continue;
      }
      if (res.status === 400 && /instructions/i.test(msg) && payload.instructions) {
        delete payload.instructions;
        continue;
      }
      throw new ProviderError(explain(res.status, body), res.status);
    }
    throw new ProviderError('Text-to-speech rejected the request.', 400);
  }, TIMEOUTS.tts);
}

/**
 * Can we reach a provider with this key, and how fast? Used by the start
 * screen's connection check. GET /models costs nothing. A 404 still proves the
 * provider answered (some OpenAI-compatible hosts have no /models).
 * @returns {{ ok: boolean, ms: number, reason?: 'timeout'|'network'|'key_rejected'|'error', status?: number }}
 */
export async function pingProvider(baseUrl, apiKey, ms = TIMEOUTS.check) {
  const started = Date.now();
  try {
    const status = await withTimeout(async (signal) => {
      const res = await fetch(`${baseUrl}/models`, { headers: { Authorization: `Bearer ${apiKey}` }, signal });
      res.body?.cancel?.().catch(() => {});
      return res.status;
    }, ms);
    const took = Date.now() - started;
    if (status === 401 || status === 403) return { ok: false, ms: took, reason: 'key_rejected', status };
    if (status < 500) return { ok: true, ms: took, status }; // it answered (404: no /models on this host)
    return { ok: false, ms: took, reason: 'error', status };
  } catch (e) {
    return { ok: false, ms: Date.now() - started, reason: e.kind === 'timeout' ? 'timeout' : 'network' };
  }
}
