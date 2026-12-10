// Finale reliability (PR 1): time limits, clear fallbacks, Arzi silent while
// speech is processed (R2-3), the connection check, and "Arzi doesn't save your recording".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { withTimeout, pingProvider, ProviderError } from '../server/ai.js';
import { TIMEOUTS } from '../server/config.js';
import { call, errorText, CLIENT_TIMEOUTS } from '../src/lib/api.js';
import { holdSpeech, speechHeld, speak } from '../src/lib/tts.js';
import { connLines } from '../src/lib/connection.js';

const realFetch = globalThis.fetch;
const withFetch = async (fake, fn) => {
  globalThis.fetch = fake;
  try {
    return await fn();
  } finally {
    globalThis.fetch = realFetch;
  }
};
// A provider that never answers until the request is cancelled.
const hang = (_url, opts) =>
  new Promise((_, reject) => opts?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
const reply = (status, body = {}) => async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

test('server: a provider that hangs gives a clean "timeout" error, on time', async () => {
  const t0 = Date.now();
  await assert.rejects(
    withTimeout((signal) => hang('', { signal }), 80),
    (e) => e instanceof ProviderError && e.status === 504 && e.kind === 'timeout',
  );
  assert.ok(Date.now() - t0 < 1000);
});

test('server: no network is reported as "network", not as a crash', async () => {
  const failing = async () => {
    throw new TypeError('fetch failed');
  };
  await assert.rejects(
    withTimeout(() => failing(), 1000),
    (e) => e.kind === 'network',
  );
});

test('server: time limits are short enough for a 4-5 minute judging slot', () => {
  assert.ok(TIMEOUTS.stt <= 15000 && TIMEOUTS.extract <= 15000 && TIMEOUTS.tts <= 12000 && TIMEOUTS.check <= 5000);
  // The browser waits longer than the server, so the server's clear error arrives first.
  assert.ok(CLIENT_TIMEOUTS.transcribe > TIMEOUTS.stt + TIMEOUTS.translit);
  assert.ok(CLIENT_TIMEOUTS.extract > TIMEOUTS.extract);
  assert.ok(CLIENT_TIMEOUTS.draft > TIMEOUTS.draft);
});

test('browser: a request that hangs ends as { kind: "timeout" } instead of waiting forever', async () => {
  const r = await withFetch(hang, () => call('/api/extract', {}, 60));
  assert.equal(r.kind, 'timeout');
});

test('browser: no network, rejected key, rate limit and server time-out each get their kind', async () => {
  const offline = async () => {
    throw new TypeError('Failed to fetch');
  };
  assert.equal((await withFetch(offline, () => call('/x'))).kind, 'network');
  assert.equal((await withFetch(reply(401, { error: 'provider_error' }), () => call('/x'))).kind, 'key');
  assert.equal((await withFetch(reply(429, { error: 'provider_error' }), () => call('/x'))).kind, 'busy');
  assert.equal((await withFetch(reply(504, { error: 'provider_error', kind: 'timeout' }), () => call('/x'))).kind, 'timeout');
  // "key not set" is not an error: the screen offers the demo / typing.
  assert.equal((await withFetch(reply(503, { error: 'key_not_set' }), () => call('/x'))).keyNotSet, true);
});

test('messages: what went wrong + what to do instead, in all three modes', () => {
  const deva = /[ऀ-ॿ]/;
  for (const kind of ['timeout', 'network', 'key', 'busy', 'failed', undefined]) {
    for (const ctx of ['mic', 'story', 'draft', 'fix']) {
      const m = errorText({ error: 'x', kind }, ctx);
      assert.ok(m.en && m.hi && m.hd, `${kind}/${ctx}`);
      assert.ok(deva.test(m.hd) && !deva.test(m.hi), `${kind}/${ctx} scripts`);
    }
  }
  assert.match(errorText({ kind: 'timeout' }, 'mic').en, /slow.*type below/);
  assert.match(errorText({ kind: 'timeout' }, 'story').en, /simple rules/);
});

test('R2-3: Arzi stays silent while any mic holds speech, until every hold is released', async () => {
  const releaseA = holdSpeech();
  const releaseB = holdSpeech(); // e.g. a second screen's mic
  assert.equal(speechHeld(), true);
  assert.equal(await speak('यह आपका कंप्लेंट लेटर है।'), 'ok'); // dropped, not spoken
  releaseA();
  assert.equal(speechHeld(), true, 'one mic finishing must not release the other');
  releaseB();
  releaseB(); // releasing twice is harmless
  assert.equal(speechHeld(), false);
  // Not held: speak() really tries (no speech synthesis in Node, so it reports that).
  assert.equal(await speak('नमस्ते'), 'nosupport');
});

test('connection check: reachable, key rejected, timeout', async () => {
  const ok = await withFetch(reply(200, { data: [] }), () => pingProvider('https://p/v1', 'k', 1000));
  assert.equal(ok.ok, true);
  const noModels = await withFetch(reply(404), () => pingProvider('https://p/v1', 'k', 1000));
  assert.equal(noModels.ok, true, 'a 404 still proves the provider answered');
  const bad = await withFetch(reply(401), () => pingProvider('https://p/v1', 'k', 1000));
  assert.deepEqual([bad.ok, bad.reason], [false, 'key_rejected']);
  const slow = await withFetch(hang, () => pingProvider('https://p/v1', 'k', 60));
  assert.deepEqual([slow.ok, slow.reason], [false, 'timeout']);
});

test('connection check: one line per provider, worst problem first', () => {
  const lines = connLines({
    stt: { keySet: true, provider: 'OpenAI', ok: true, ms: 300 },
    llm: { keySet: true, provider: 'OpenAI', ok: false, reason: 'timeout', ms: 5000 },
    tts: { keySet: false },
  });
  assert.deepEqual(lines.map((l) => [l.provider, l.state]), [['OpenAI', 'down']]);
  assert.equal(connLines({ stt: { keySet: true, provider: 'Groq', ok: true, ms: 4200 } })[0].state, 'slow');
  assert.equal(connLines({ stt: { keySet: true, provider: 'OpenAI', ok: false, reason: 'key_rejected' } })[0].state, 'key');
  assert.deepEqual(connLines({ error: 'network' }), []);
});

test('"Arzi doesn\'t save your recording" is true: the server never writes audio anywhere', () => {
  for (const f of ['server/index.js', 'server/routes.js', 'server/ai.js']) {
    const src = fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.ok(!/writeFile|createWriteStream|appendFile|fs\.write/.test(src), `${f} writes to disk`);
  }
  const routes = fs.readFileSync(new URL('../server/routes.js', import.meta.url), 'utf8');
  // The transcript is logged nowhere; only error messages are.
  assert.ok(!/console\.(log|info)\([^)]*(raw|text|req\.body)/.test(routes));
});
