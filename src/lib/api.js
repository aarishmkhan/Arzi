// Calls to the Arzi server. Every call degrades gracefully: a "key not set"
// answer is returned as { keyNotSet: true } so the screen can say so, and every
// call has a time limit, so slow Wi-Fi gives a clear message instead of a hang.
import { UI } from '../config/strings.js';

// The browser waits a little longer than the server's own limits (server/config.js
// TIMEOUTS), so the server's clean error normally arrives first.
export const CLIENT_TIMEOUTS = {
  health: 5000,
  check: 12000,
  transcribe: 25000, // speech-to-text 15 s + optional transliteration 6 s
  extract: 20000,
  draft: 35000,
};

/**
 * fetch() with a time limit. Resolves to the JSON body, or to
 * { error, kind, message, status } where kind is timeout | network | key | busy | failed.
 */
export async function call(path, opts = {}, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(path, { ...opts, signal: ctrl.signal });
    const data = await res.json().catch(() => ({}));
    if (res.status === 503 && data.error === 'key_not_set') return { keyNotSet: true, ...data };
    if (!res.ok) return { ...data, error: data.error || `http_${res.status}`, kind: data.kind || kindOfStatus(res.status), status: res.status };
    return data;
  } catch (e) {
    if (e?.name === 'AbortError') return { error: 'timeout', kind: 'timeout', message: 'timeout' };
    return { error: 'network', kind: 'network', message: String(e?.message || e) };
  } finally {
    clearTimeout(timer);
  }
}

function kindOfStatus(status) {
  if (status === 401 || status === 403) return 'key';
  if (status === 429) return 'busy';
  if (status === 504) return 'timeout';
  return 'failed';
}

const PROBLEM = { timeout: 'errSlow', network: 'errNetwork', key: 'errKey', busy: 'errBusy', failed: 'errFailed' };
const FALLBACK = { mic: 'fbMic', story: 'fbStory', draft: 'fbDraft', fix: 'fbFix' };

/**
 * A failed call → what went wrong and what to do instead, in all three modes:
 * { en, hi, hd }. Show it with pick(), say it with say().
 * @param {object} res      a result from call() that has .error
 * @param {'mic'|'story'|'draft'|'fix'} context  what the user was doing
 */
export function errorText(res, context) {
  const p = UI[PROBLEM[res?.kind] || 'errFailed'];
  const f = UI[FALLBACK[context] || 'fbMic'];
  return { en: `${p.en} ${f.en}`, hi: `${p.hi} ${f.hi}`, hd: `${p.hd} ${f.hd}` };
}

const DRAFT_KIND = { amount: 'draftKindAmount', date: 'draftKindDate', reference: 'draftKindReference', card: 'draftKindCard' };

/**
 * An AI redraft was rejected because it added details the user never confirmed:
 * say which ones, in all three modes. { en, hi, hd }
 */
export function unverifiedText(problems = []) {
  const items = (lang) =>
    problems
      .map((p) => `${UI[DRAFT_KIND[p.kind] || 'draftKindReference'][lang]} (${p.value})`)
      .join(', ');
  const fill = (lang) => UI.draftUnverified[lang].replace('{items}', items(lang) || UI.draftKindReference[lang]);
  return { en: fill('en'), hi: fill('hi'), hd: fill('hd') };
}

export const getHealth = () => call('/api/health', {}, CLIENT_TIMEOUTS.health);
export const checkConnection = () => call('/api/check', {}, CLIENT_TIMEOUTS.check);

export const transcribe = (blob, lang, script = 'roman') =>
  call(
    `/api/transcribe?lang=${encodeURIComponent(lang)}&script=${encodeURIComponent(script)}`,
    { method: 'POST', headers: { 'Content-Type': blob.type || 'audio/webm' }, body: blob },
    CLIENT_TIMEOUTS.transcribe,
  );

const json = (path, body, ms) =>
  call(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, ms);

export const extractFacts = (body) => json('/api/extract', body, CLIENT_TIMEOUTS.extract);
export const draftLetter = (body) => json('/api/draft', body, CLIENT_TIMEOUTS.draft);
