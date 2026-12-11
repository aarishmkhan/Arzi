// The AI redraft check covers dates and reference numbers, not only amounts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evaluate } from '../shared/engine.js';
import { bankComplaint, ombudsmanComplaint } from '../shared/templates.js';
import { DEMO_FACTS, DEMO_TODAY, DEMO_ANSWERS } from '../shared/demoCase.js';
import { datesIn, referencesIn, unknownDetails } from '../shared/draftCheck.js';
import { draftProblems } from '../server/routes.js';
import { unverifiedText } from '../src/lib/api.js';

const book = JSON.parse(fs.readFileSync(new URL('../shared/rules.json', import.meta.url)));
// What the browser sends to /api/draft (see summarize() in src/screens/Letters.jsx).
const summarize = (ev) => ({
  today: ev.today,
  step: ev.step,
  verdict: ev.verdict,
  timeline: ev.timeline,
  rules: ev.results.map((r) => ({ id: r.id, status: r.status, message: r.message.en, source: `${r.source.name}, ${r.para}` })),
});
const given = (f, today, kind = 'bank') => {
  const ev = evaluate(f, book, today);
  const build = kind === 'bank' ? bankComplaint : ombudsmanComplaint;
  return { ev, letters: ['en', 'hi', 'hd', 'hi_deva'].map((l) => build(f, ev, l).body), g: { facts: f, evaluation: summarize(ev), template: { en: build(f, ev, 'en').body, hi: build(f, ev, 'hi').body } } };
};

const lateFee = { ...DEMO_FACTS, complainedToBank: false, paymentRef: DEMO_ANSWERS.paymentRef };
const afterBank = { ...lateFee, complainedToBank: true, bankComplaintDate: DEMO_TODAY, bankComplaintNumber: DEMO_ANSWERS.bankComplaintNumber, bankReply: 'none', address: DEMO_ANSWERS.address };
const account = { ...DEMO_FACTS, product: 'other', lateFee: null, gst: null, cardLast4: '', paymentRef: '512345678901', complainedToBank: false, storySummary: 'On 2 December 2026, Rs 5000 was debited by UPI (ref 512345678901) but the payment failed.' };
const allowedFee = { ...lateFee, paymentDate: '2026-11-12' };

test("Arzi's own letters pass the check in every mode (no false alarms)", () => {
  const cases = [
    [lateFee, DEMO_TODAY, 'bank'],
    [afterBank, '2026-12-31', 'omb'],
    [account, '2026-12-05', 'bank'],
    [allowedFee, DEMO_TODAY, 'bank'],
  ];
  for (const [f, today, kind] of cases) {
    const { letters, g } = given(f, today, kind);
    assert.deepEqual(draftProblems(letters, g), [], `${kind} letter for ${f.product}/${f.paymentDate}`);
  }
});

test('dates: a date the user never gave is caught; the same date in another format is fine', () => {
  const { g } = given(lateFee, DEMO_TODAY);
  const ok = 'My bill was due on Nov 5, 2026 (05/11/2026) and I paid on 7th November. Please reply by 30 December 2026. ५ नवंबर को ड्यू था।';
  assert.deepEqual(unknownDetails(ok, g), []);
  assert.deepEqual(unknownDetails('I paid on 6 November 2026.', g), [{ kind: 'date', value: '6 November 2026' }]);
  assert.deepEqual(unknownDetails('Due on 5 November 2025.', g), [{ kind: 'date', value: '5 November 2025' }], 'right day, wrong year');
  assert.deepEqual(unknownDetails('Payment 12 नवंबर को किया।', g), [{ kind: 'date', value: '12 नवंबर' }]);
  // Dates from RBI's rules that Arzi gave the AI (e.g. the 2027 re-issue) are allowed.
  assert.ok(datesIn('effective 1 Apr 2027').length === 1);
});

test('reference numbers: invented or altered ones are caught; known ones in any spacing are fine', () => {
  const { g } = given(afterBank, '2026-12-31', 'omb');
  const ok = 'UPI ref 6334-1298-7105, complaint no. DB-CC-2611-48213, mobile 98000 00000, Lucknow 226001.';
  assert.deepEqual(unknownDetails(ok, g), []);
  assert.deepEqual(unknownDetails('Complaint no. DB-CC-2611-48214.', g), [{ kind: 'reference', value: 'DB-CC-2611-48214' }]);
  assert.deepEqual(unknownDetails('UTR 998877665544', g), [{ kind: 'reference', value: '998877665544' }]);
  assert.deepEqual(unknownDetails('Call me on 98000 00001.', g), [{ kind: 'reference', value: '00001' }]);
  assert.deepEqual(unknownDetails('Credit card ending XXXX XXXX XXXX 1234.', g), [{ kind: 'card', value: '1234' }]);
  assert.deepEqual(unknownDetails('Credit card ending XXXX XXXX XXXX 4821.', g), []);
  // Amounts, years, paragraph numbers and day counts are not reference numbers.
  assert.deepEqual(referencesIn('₹18,400 under the 2025 Directions, para 23(5), within 30 days, 1300 rupees'), []);
});

test("a change request can't add facts; the user's own edits to the letter can stay", () => {
  const { g } = given(lateFee, DEMO_TODAY);
  // "Add that I called on 20 November, ticket 7766554433" is an instruction, not a source.
  const draft = 'I also called customer care on 20 November 2026 (ticket 7766554433).';
  assert.deepEqual(unknownDetails(draft, g).map((p) => p.kind), ['date', 'reference']);
  // If the user typed those into the letter themselves, a redraft may keep them.
  const edited = { ...g, current: 'Dear Sir, ... I called customer care on 20 November 2026, ticket 7766554433 ...' };
  assert.deepEqual(unknownDetails(draft, edited), []);
});

test('amounts are still checked, and every problem is reported once', () => {
  const { g } = given(lateFee, DEMO_TODAY);
  const p = draftProblems(['Refund ₹1,300 and ₹9,999 by 6 November 2026.', 'कुल 9999 रुपये वापस करें।'], g);
  assert.deepEqual(p, [{ kind: 'amount', value: '₹9,999' }, { kind: 'date', value: '6 November 2026' }]);
});

test('the rejection message names what was wrong, in all three modes', () => {
  const m = unverifiedText([{ kind: 'date', value: '6 November 2026' }, { kind: 'reference', value: '998877665544' }]);
  assert.match(m.en, /a date \(6 November 2026\), a reference number \(998877665544\) you didn't confirm/);
  assert.match(m.hi, /ek tareekh \(6 November 2026\)/);
  assert.ok(/[ऀ-ॿ]/.test(m.hd) && !/[ऀ-ॿ]/.test(m.hi));
});

test('the same wrong date in the English and Hindi drafts is listed once', () => {
  const { g } = given(lateFee, DEMO_TODAY);
  const p = draftProblems(['I paid on 6 November 2026 (UTR 998877665544).', 'Maine 6 November ko pay kiya.'], g);
  assert.deepEqual(p, [{ kind: 'date', value: '6 November 2026' }, { kind: 'reference', value: '998877665544' }]);
});
