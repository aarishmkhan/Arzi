// "How Arzi decided": a mentor sees the facts, the dated rule, the working, and what was AI vs Arzi's code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evaluate } from '../shared/engine.js';
import { DEMO_FACTS, DEMO_TODAY } from '../shared/demoCase.js';
import { decisionTrace, TRACE_TEXT } from '../src/lib/trace.js';
import { UI } from '../src/config/strings.js';

const book = JSON.parse(fs.readFileSync(new URL('../shared/rules.json', import.meta.url)));
const deva = /[ऀ-ॿ]/;
const demoFacts = { ...DEMO_FACTS, paymentRef: '633412987105', complainedToBank: false };
const demo = { demo: true, extractedBy: 'demo', facts: demoFacts };
const health = {
  stt: { keySet: true, provider: 'OpenAI', model: 'gpt-transcribe' },
  llm: { keySet: true, provider: 'OpenAI', model: 'gpt-6-luna' },
  tts: { keySet: true, provider: 'OpenAI', model: 'gpt-4o-mini-tts' },
};
const upiFacts = { product: 'other', issuer: 'SBI', complaintKind: 'failed_txn', txnChannel: 'upi_transfer', paymentDate: '2026-12-02', txnAmount: 5000, moneyBack: false };

test('late-fee demo: the facts, the dated rule and the 2-day working, with no AI anywhere', () => {
  const ev = evaluate(demoFacts, book, DEMO_TODAY);
  const tr = decisionTrace(demo, ev, null, 'en');
  assert.deepEqual(tr.facts.map((x) => x.label), ['Due date', 'Paid on', 'Paid in full (or at least minimum due)?', 'Late fee charged', 'GST on the fee']);
  assert.match(tr.rule, /^CCD25-23-5-LATE-FEE · RBI Card Directions 2025, Para 23\(5\)\. In force from 28 November 2025 until 31 March 2027; your case is dated 5 November 2026\.$/);
  assert.deepEqual(tr.working.slice(0, 2), ['Paid 7 November 2026 − due 5 November 2026 = 2 day(s) late', '2 is not more than 3 → a late fee is not allowed']);
  assert.match(tr.working[2], /Complaint 30 November 2026 \+ 30 days = 30 December 2026.*last day 30 March 2027 \(90 days\)/);
  assert.deepEqual(tr.parts.map((p) => p.kind), ['code', 'code', 'code', 'code', 'device', 'code']);
  assert.ok(!tr.parts.some((p) => p.kind === 'ai'), 'no key: nothing is AI');
});

test('failed UPI transfer told by voice with keys: T, T + 1, days late × ₹100, and the AI steps named', () => {
  const ev = evaluate(upiFacts, book, '2026-12-11');
  const tr = decisionTrace({ facts: upiFacts, extractedBy: 'ai', storyVia: 'voice' }, ev, health, 'en');
  assert.match(tr.rule, /^TAT19-4A-UPI-TRANSFER · RBI failed-transaction TAT circular, 20 Sep 2019, Annex, Sl\. no\. 4\(a\)\. In force from 15 October 2019; your case is dated 2 December 2026\.$/);
  assert.deepEqual(tr.working.slice(0, 4), [
    'T = 2 December 2026, the day the money left your account',
    'T + 1 = 3 December 2026, the last day to return it',
    'Not back on 11 December 2026 (today) → 8 day(s) late',
    '8 × ₹100 = ₹800 compensation',
  ]);
  const parts = tr.parts.map((p) => `${p.kind}: ${p.text}`);
  assert.deepEqual(parts.slice(0, 3), [
    'ai: Your voice → text: OpenAI gpt-transcribe',
    'ai: Facts pulled from your words: OpenAI gpt-6-luna, then checked by you',
    "code: Rule check, dates and money: Arzi's code, no AI",
  ]);
  assert.equal(parts[4], "ai: Arzi's voice: OpenAI gpt-4o-mini-tts (browser voice if it fails)");
  assert.match(tr.facts.find((x) => x.label === 'Type of payment').value, /UPI: money sent to a person/);
});

test('typed story read without AI, an AI redraft, and a money-back-in-time case', () => {
  const back = { ...upiFacts, moneyBack: true, reversalDate: '2026-12-03' };
  const ev = evaluate(back, book, '2026-12-11');
  const tr = decisionTrace({ facts: back, extractedBy: 'parser', storyVia: 'typed', ai: { bank: { en: 'x' } } }, ev, health, 'en');
  assert.equal(tr.working[2], 'Came back on 3 December 2026 → 0 day(s) late');
  assert.equal(tr.working[3], 'Not late → no compensation');
  assert.equal(tr.parts[0].kind, 'you');
  assert.match(tr.parts[1].text, /Arzi's own reader \(no AI\)/);
  assert.match(tr.parts[3].text, /^Letter redraft: OpenAI gpt-6-luna; code rejects any amount, date or reference you did not confirm$/);
});

test('a problem with no rulebook says so instead of inventing a verdict', () => {
  const f = { product: 'other', issuer: 'SBI', storySummary: 'My cheque bounced' };
  const tr = decisionTrace({ facts: f, extractedBy: 'parser' }, evaluate(f, book, '2026-12-11'), null, 'hi');
  assert.match(tr.rule, /koi khaas RBI niyam nahi/);
  assert.equal(tr.working.length, 1, 'only the complaint timeline');
});

test('every line exists in all three modes, in the right script', () => {
  const ev = evaluate(upiFacts, book, '2026-12-11');
  for (const lang of ['hi', 'hd']) {
    const tr = decisionTrace({ facts: upiFacts, extractedBy: 'ai', storyVia: 'voice' }, ev, health, lang);
    const all = [...tr.facts.flatMap((x) => [x.label, x.value]), ...tr.working, ...tr.parts.map((p) => p.text)].join(' ');
    if (lang === 'hi') assert.ok(!deva.test(all), all);
    else assert.ok(deva.test(tr.working[0]) && deva.test(tr.parts[2].text));
  }
  const flat = (o) => (o.en ? [o] : Object.values(o).flatMap(flat));
  for (const o of [...flat(TRACE_TEXT), UI.traceTitle, UI.traceFacts, UI.traceRule, UI.traceWorking, UI.traceWho]) {
    assert.ok(o.en && o.hi && o.hd, JSON.stringify(o));
    assert.ok(!deva.test(o.hi), o.hi);
    assert.ok(deva.test(o.hd) || /^AI$/.test(o.hd), o.hd);
  }
});

test('a zero is shown as 0, not as a blank or a dash (paid on the due date)', async () => {
  const { fillText } = await import('../src/config/strings.js');
  const { fill } = await import('../shared/engine.js');
  assert.equal(fillText('{n} days', { n: 0 }), '0 days');
  assert.equal(fill('{n} days', { n: 0 }), '0 days');
  assert.equal(fillText('{n} days', {}), '— days');
  const ev = evaluate({ ...DEMO_FACTS, paymentDate: DEMO_FACTS.dueDate }, book, DEMO_TODAY);
  assert.match(ev.results.find((r) => r.check === 'lateFee').message.en, /^Your payment was 0 day\(s\) past due\./);
});
