import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evaluate, computeTimeline, missingForBank } from '../shared/engine.js';
import { addDays, diffDays, fmtDate } from '../shared/dates.js';
import { DEMO_FACTS, DEMO_TODAY } from '../shared/demoCase.js';

const book = JSON.parse(fs.readFileSync(new URL('../shared/rules.json', import.meta.url)));
const demo = { ...DEMO_FACTS, complainedToBank: false, paymentRef: '633412987105' };
const byCheck = (ev, c) => ev.results.find((r) => r.check === c);

test('date maths', () => {
  assert.equal(addDays('2026-11-30', 30), '2026-12-30');
  assert.equal(addDays('2026-12-30', 90), '2027-03-30');
  assert.equal(addDays('2026-11-29', 30), '2026-12-29');
  assert.equal(addDays('2026-12-29', 90), '2027-03-29'); // the earlier verified timeline
  assert.equal(diffDays('2026-11-05', '2026-11-07'), 2);
  assert.equal(addDays('2028-02-28', 1), '2028-02-29'); // leap year
  assert.equal(fmtDate('2027-03-30', 'en'), '30 Mar 2027');
});

test('demo case: late fee red, bank-first amber, step is complain to issuer', () => {
  const ev = evaluate(demo, book, DEMO_TODAY);
  assert.equal(byCheck(ev, 'lateFee').status, 'red');
  assert.equal(byCheck(ev, 'lateFee').id, 'CCD25-23-5-LATE-FEE');
  assert.equal(byCheck(ev, 'bankFirst').status, 'amber');
  assert.equal(byCheck(ev, 'maintainable').status, 'green');
  assert.equal(ev.step, 'complain');
  assert.equal(ev.lateFeeWrong, true);
  assert.equal(ev.feeTotal, 1534);
});

test('demo timeline from 30 Nov 2026', () => {
  const t = evaluate(demo, book, DEMO_TODAY).timeline;
  assert.deepEqual([t.complaintDate, t.deadline, t.from, t.lastDay], ['2026-11-30', '2026-12-30', '2026-12-31', '2027-03-30']);
});

test('simulate 31 days: Ombudsman open with 89 days left', () => {
  const f = { ...demo, complainedToBank: true, bankComplaintDate: DEMO_TODAY, bankComplaintNumber: 'X', bankReply: 'none' };
  const ev = evaluate(f, book, addDays(DEMO_TODAY, 31));
  assert.equal(ev.step, 'ombudsman');
  assert.equal(ev.timeline.daysLeft, 89);
  assert.equal(byCheck(ev, 'ombudsmanWindow').status, 'green');
  assert.equal(byCheck(ev, 'bankFirst').status, 'green');
});

test('still waiting before the 30 days are up', () => {
  const f = { ...demo, complainedToBank: true, bankComplaintDate: DEMO_TODAY, bankComplaintNumber: 'X', bankReply: 'none' };
  const ev = evaluate(f, book, '2026-12-15');
  assert.equal(ev.step, 'wait');
  assert.equal(ev.timeline.daysToDeadline, 15);
});

test('unsatisfactory reply opens the Ombudsman early; 90 days run from the later date', () => {
  const f = { ...demo, complainedToBank: true, bankComplaintDate: '2026-11-30', bankReply: 'unsatisfactory', bankReplyDate: '2027-01-10' };
  const t = computeTimeline(f, '2027-01-11');
  assert.equal(t.from, '2027-01-10');
  assert.equal(t.lastDay, addDays('2027-01-10', 90));
});

test('window closes after 90 days', () => {
  const f = { ...demo, complainedToBank: true, bankComplaintDate: DEMO_TODAY, bankComplaintNumber: 'X' };
  const ev = evaluate(f, book, '2027-03-31');
  assert.equal(ev.step, 'closed');
  assert.equal(byCheck(ev, 'ombudsmanWindow').status, 'red');
});

test('fee is allowed when more than 3 days late', () => {
  const ev = evaluate({ ...demo, paymentDate: '2026-11-10' }, book, DEMO_TODAY);
  assert.equal(byCheck(ev, 'lateFee').status, 'green');
  assert.equal(ev.lateFeeWrong, false);
});

test('exactly 3 days late is still not allowed ("more than three")', () => {
  const ev = evaluate({ ...demo, paymentDate: '2026-11-08' }, book, DEMO_TODAY);
  assert.equal(byCheck(ev, 'lateFee').status, 'red');
});

test('dated rules: 2021 one-year rule before 1 Jul 2026; 2027 amendment after 1 Apr 2027', () => {
  const old = evaluate({ ...demo, complainedToBank: true, bankComplaintDate: '2026-03-01' }, book, '2026-06-15');
  assert.equal(old.timeline.windowDays, 365);
  const ev = evaluate(demo, book, DEMO_TODAY);
  assert.ok(ev.superseded.some((s) => s.rule.id === 'IOS21-WINDOW-1Y'));
  assert.ok(ev.superseded.some((s) => s.rule.id === 'CCD25A-23-5-LATE-FEE'));
  const later = evaluate({ ...demo, dueDate: '2027-05-05', paymentDate: '2027-05-07' }, book, '2027-05-20');
  assert.equal(byCheck(later, 'lateFee').id, 'CCD25A-23-5-LATE-FEE');
});

test('non-maintainable: case in court blocks the Ombudsman draft', () => {
  const ev = evaluate({ ...demo, inCourt: true }, book, DEMO_TODAY);
  assert.equal(ev.step, 'blocked');
  assert.equal(byCheck(ev, 'maintainable').status, 'red');
});

test('missing details asked for the demo: complained? and UPI ref', () => {
  assert.deepEqual(missingForBank({ ...DEMO_FACTS }), ['complainedToBank', 'paymentRef']);
});
