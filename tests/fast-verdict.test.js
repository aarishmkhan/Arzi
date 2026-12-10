// Finale PR 2: fast path from the spoken story to the verdict, without breaking merit-first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evaluate } from '../shared/engine.js';
import { DEMO_FACTS, DEMO_TODAY } from '../shared/demoCase.js';
import { shouldAutoSend, verdictFirst, verdictLook, AUTO_SEND_SECONDS } from '../src/lib/flow.js';
import { PILLS, pick } from '../src/config/strings.js';

const book = JSON.parse(fs.readFileSync(new URL('../shared/rules.json', import.meta.url)));
const wrongCase = { ...DEMO_FACTS, complainedToBank: null }; // 2 days late: fee not allowed
const allowedCase = { ...wrongCase, paymentDate: '2026-11-12' }; // 7 days late: fee allowed

test('a spoken story is sent on its own; a stray word or "haan" is not', () => {
  assert.equal(shouldAutoSend('Mera credit card bill 5 November ko due tha, maine 7 ko pay kiya'), true);
  assert.equal(shouldAutoSend('मेरा बिल 5 नवंबर को ड्यू था'), true);
  assert.equal(shouldAutoSend('haan'), false);
  assert.equal(shouldAutoSend('HDFC Bank card'), false);
  assert.equal(shouldAutoSend(''), false);
  assert.ok(AUTO_SEND_SECONDS >= 2 && AUTO_SEND_SECONDS <= 4, 'long enough to cancel, short enough not to wait');
});

test('merit first: the verdict comes before any identity question, once', () => {
  const ev = evaluate(wrongCase, book, DEMO_TODAY);
  assert.equal(verdictFirst({ verdictSeen: false }, ev), true);
  assert.equal(verdictFirst({ verdictSeen: true }, ev), false, 'shown once');
  // A deciding fact is missing: ask it first, no verdict yet.
  const noPayDate = evaluate({ ...wrongCase, paymentDate: '' }, book, DEMO_TODAY);
  assert.equal(verdictFirst({ verdictSeen: false }, noPayDate), false);
  // A complaint with no rule that judges it gets no verdict card.
  const other = evaluate({ ...wrongCase, product: 'other', lateFee: null, complaintKind: '' }, book, DEMO_TODAY);
  assert.equal(verdictFirst({ verdictSeen: false }, other), false);
});

test('the verdict card shows the same signal as the rule check: wrong fee = red, "In your favour"', () => {
  const ev = evaluate(wrongCase, book, DEMO_TODAY);
  const { status, rule } = verdictLook(ev);
  assert.equal(ev.verdict, 'wrong');
  assert.equal(status, 'red');
  assert.equal(status, ev.results.find((r) => r.check === 'lateFee').status);
  assert.equal(pick(PILLS.lateFee[status], 'en'), 'In your favour');
  // It cites RBI's rule, with its paragraph and a link.
  assert.equal(rule.id, 'CCD25-23-5-LATE-FEE');
  assert.match(rule.para, /23\(5\)/);
  assert.match(rule.source.url, /^https:\/\/rbi\.org\.in\//);
  assert.ok(rule.source.short);

  const allowed = verdictLook(evaluate(allowedCase, book, DEMO_TODAY));
  assert.equal(allowed.status, 'green');
  assert.equal(pick(PILLS.lateFee[allowed.status], 'en'), "In the bank's favour");
});
