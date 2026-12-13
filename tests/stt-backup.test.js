// Backup speech-to-text (Groq by default): when the main provider fails or is too slow,
// the same recording goes to the backup, inside the browser's time limit.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { transcribeWithBackup, resetSttFailover, STT_SKIP_MS, ProviderError } from '../server/ai.js';
import { config, TIMEOUTS, hasSttKey, hasSttBackup, sttHealth } from '../server/config.js';
import { CLIENT_TIMEOUTS } from '../src/lib/api.js';
import { connLines } from '../src/lib/connection.js';
import { decisionTrace } from '../src/lib/trace.js';
import { evaluate } from '../shared/engine.js';

const MAIN = 'https://main.test/v1';
const BACKUP = 'https://api.groq.com/openai/v1';
const saved = { stt: { ...config.stt }, sttBackup: { ...config.sttBackup }, t: { ...TIMEOUTS } };
const realFetch = globalThis.fetch;
let calls;

const ok = (text) => async () => new Response(JSON.stringify({ text }), { status: 200, headers: { 'Content-Type': 'application/json' } });
const status = (n) => async () => new Response(JSON.stringify({ error: { message: 'nope' } }), { status: n, headers: { 'Content-Type': 'application/json' } });
const hang = async (_u, opts) =>
  new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
const offline = async () => {
  throw new TypeError('fetch failed');
};
/** Route fetch by provider: { main: handler, backup: handler }. */
const providers = (h) => {
  globalThis.fetch = (url, opts) => {
    const who = String(url).startsWith(MAIN) ? 'main' : String(url).startsWith(BACKUP) ? 'backup' : 'other';
    calls.push(who);
    return h[who](url, opts);
  };
};
const audio = Buffer.alloc(2000);

beforeEach(() => {
  calls = [];
  resetSttFailover();
  Object.assign(config.stt, { apiKey: 'sk-main-test', baseUrl: MAIN, model: 'gpt-transcribe' });
  Object.assign(config.sttBackup, { apiKey: 'gsk-backup-test', baseUrl: BACKUP, model: 'whisper-large-v3' });
  Object.assign(TIMEOUTS, { stt: 300, sttFirst: 80, sttBackup: 200 });
});
afterEach(() => {
  globalThis.fetch = realFetch;
  Object.assign(config.stt, saved.stt);
  Object.assign(config.sttBackup, saved.sttBackup);
  Object.assign(TIMEOUTS, saved.t);
});

test('main answers: the backup is never called', async () => {
  providers({ main: ok('mera bill'), backup: ok('x') });
  const r = await transcribeWithBackup(audio, 'audio/webm', 'hi');
  assert.equal(r.text, 'mera bill');
  assert.deepEqual(r.used, { provider: 'main.test', model: 'gpt-transcribe', backup: false });
  assert.deepEqual(calls, ['main']);
});

test('main hangs: the backup answers, soon after the shorter main time limit', async () => {
  providers({ main: hang, backup: ok('UPI se paise kat gaye') });
  const t0 = Date.now();
  const r = await transcribeWithBackup(audio, 'audio/webm', 'hi');
  assert.equal(r.text, 'UPI se paise kat gaye');
  assert.deepEqual(r.used, { provider: 'Groq', model: 'whisper-large-v3', backup: true });
  assert.deepEqual(calls, ['main', 'backup']);
  assert.ok(Date.now() - t0 < TIMEOUTS.sttFirst + 150, `${Date.now() - t0} ms`);
});

test('every kind of main failure moves to the backup: no network, bad key, rate limit, server error', async () => {
  for (const h of [offline, status(401), status(429), status(500)]) {
    resetSttFailover();
    calls = [];
    providers({ main: h, backup: ok('haan') });
    const r = await transcribeWithBackup(audio, 'audio/webm', 'hi');
    assert.equal(r.text, 'haan');
    assert.deepEqual(calls, ['main', 'backup']);
  }
});

test('after a failure the backup goes first for 2 minutes, so no second wait; then the main one is tried again', async () => {
  let t = 1_000_000;
  const now = () => t;
  providers({ main: offline, backup: ok('one') });
  await transcribeWithBackup(audio, 'audio/webm', 'hi', { now });
  calls = [];
  providers({ main: ok('main is back'), backup: ok('two') });
  t += 60_000;
  assert.equal((await transcribeWithBackup(audio, 'audio/webm', 'hi', { now })).text, 'two');
  assert.deepEqual(calls, ['backup'], 'main skipped inside the window');
  calls = [];
  t += STT_SKIP_MS;
  const r = await transcribeWithBackup(audio, 'audio/webm', 'hi', { now });
  assert.equal(r.text, 'main is back');
  assert.deepEqual(calls, ['main']);
});

test('inside the window, if the backup fails too, the main one gets another try', async () => {
  let t = 5_000_000;
  const now = () => t;
  providers({ main: offline, backup: ok('a') });
  await transcribeWithBackup(audio, 'audio/webm', 'hi', { now });
  calls = [];
  providers({ main: ok('main ok'), backup: status(503) });
  t += 1000;
  const r = await transcribeWithBackup(audio, 'audio/webm', 'hi', { now });
  assert.equal(r.text, 'main ok');
  assert.deepEqual(calls, ['backup', 'main']);
});

test('both fail: one clean error the browser can explain (no hang, no crash)', async () => {
  providers({ main: offline, backup: offline });
  await assert.rejects(transcribeWithBackup(audio, 'audio/webm', 'hi'), (e) => e instanceof ProviderError && e.kind === 'network');
});

test('silence is not a failure: an empty transcript does not trigger the backup', async () => {
  providers({ main: ok(''), backup: ok('should not be used') });
  assert.equal((await transcribeWithBackup(audio, 'audio/webm', 'hi')).text, '');
  assert.deepEqual(calls, ['main']);
});

test('only a Groq key (no OpenAI): the mic works, Groq is the main one with the full time limit', async () => {
  config.stt.apiKey = '';
  assert.equal(hasSttKey(), true);
  providers({ main: ok('x'), backup: ok('sirf groq') });
  const r = await transcribeWithBackup(audio, 'audio/webm', 'hi');
  assert.deepEqual([r.text, r.used.backup], ['sirf groq', false]);
  assert.deepEqual(calls, ['backup']);
  const h = sttHealth();
  assert.deepEqual([h.keySet, h.provider, h.backup], [true, 'Groq', null]);
});

test('the same provider with the same key is not a backup; health names the backup when there is one', () => {
  assert.equal(hasSttBackup(), true);
  assert.deepEqual(sttHealth().backup, { provider: 'Groq', model: 'whisper-large-v3' });
  Object.assign(config.sttBackup, { baseUrl: MAIN, apiKey: 'sk-main-test' });
  assert.equal(hasSttBackup(), false);
  config.sttBackup.apiKey = '';
  assert.equal(hasSttBackup(), false);
});

test('time budget: main + backup + transliteration fit inside the browser wait', () => {
  const t = saved.t;
  assert.ok(t.sttFirst < t.stt, 'with a backup, the main one gives up sooner');
  assert.ok(t.sttFirst + t.sttBackup + 1500 <= t.sttBudget, 'both tries leave room for the reply');
  assert.ok(t.sttBudget < CLIENT_TIMEOUTS.transcribe, 'the server answers before the browser gives up');
  const src = fs.readFileSync(new URL('../server/routes.js', import.meta.url), 'utf8');
  assert.match(src, /TIMEOUTS\.sttBudget - \(Date\.now\(\) - started\)/, 'transliteration only gets the time left');
});

test('the backup shows up in the connection check, the start screen and "How Arzi decided"', () => {
  const lines = connLines({ stt: { keySet: true, provider: 'OpenAI', ok: true, ms: 300 }, sttBackup: { keySet: true, provider: 'Groq', ok: false, reason: 'network' } });
  assert.deepEqual(
    lines.map((l) => [l.provider, l.state]),
    [
      ['OpenAI', 'ok'],
      ['Groq', 'down'],
    ],
  );
  const f = { product: 'other', issuer: 'SBI', complaintKind: 'failed_txn', txnChannel: 'upi_transfer', paymentDate: '2026-12-02', txnAmount: 5000, moneyBack: false };
  const book = JSON.parse(fs.readFileSync(new URL('../shared/rules.json', import.meta.url)));
  const c = { facts: f, storyVia: 'voice', extractedBy: 'ai', sttUsed: { provider: 'Groq', model: 'whisper-large-v3', backup: true } };
  const tr = decisionTrace(c, evaluate(f, book, '2026-12-11'), { stt: { provider: 'OpenAI', model: 'gpt-transcribe' } }, 'en');
  assert.equal(tr.parts[0].text, 'Your voice → text: Groq whisper-large-v3, the backup, because OpenAI did not answer in time');
  const hd = decisionTrace(c, evaluate(f, book, '2026-12-11'), { stt: { provider: 'OpenAI' } }, 'hd');
  assert.match(hd.parts[0].text, /बैकअप/);
});

test('Docker passes the backup key through, and .env.example documents it without a real key', () => {
  const compose = fs.readFileSync(new URL('../docker-compose.yml', import.meta.url), 'utf8');
  for (const k of ['GROQ_API_KEY', 'STT_BACKUP_API_KEY', 'STT_BACKUP_BASE_URL', 'STT_BACKUP_MODEL']) assert.match(compose, new RegExp(`- ${k}=\\$\\{${k}:-\\}`));
  const example = fs.readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  assert.match(example, /^GROQ_API_KEY=$/m);
});

test('start screen: the demo button shows only when live voice cannot work', async () => {
  const { showDemoButton } = await import('../src/lib/connection.js');
  const ok = { stt: { keySet: true, ok: true, provider: 'OpenAI', ms: 300 }, llm: { keySet: true, ok: true, provider: 'OpenAI', ms: 300 } };
  assert.equal(showDemoButton({ stt: { keySet: false } }, null), true, 'no key (fresh clone): demo');
  assert.equal(showDemoButton(null, null), true, 'health not loaded / server down: demo');
  assert.equal(showDemoButton({ stt: { keySet: true } }, null), false, 'key set, check not run yet: just the mic');
  assert.equal(showDemoButton({ stt: { keySet: true } }, 'checking'), false);
  assert.equal(showDemoButton({ stt: { keySet: true } }, ok), false, 'everything works: just the mic');
  assert.equal(showDemoButton({ stt: { keySet: true } }, { ...ok, stt: { ...ok.stt, ok: false } }), true, 'speech down: demo');
  assert.equal(showDemoButton({ stt: { keySet: true } }, { ...ok, llm: { ...ok.llm, reason: 'key_rejected', ok: false } }), true, 'key rejected: demo');
  assert.equal(showDemoButton({ stt: { keySet: true } }, { ...ok, stt: { ...ok.stt, ms: 9000 } }), true, 'very slow: demo');
  assert.equal(showDemoButton({ stt: { keySet: true } }, { error: 'network' }), true, 'check failed: demo');
});
