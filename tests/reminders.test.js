// Finale backlog #6: days-left countdown on case cards, and the two deadlines as calendar reminders (.ics).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evaluate } from '../shared/engine.js';
import { DEMO_FACTS, DEMO_TODAY } from '../shared/demoCase.js';
import { reminderEvents, buildICS, icsFold, icsEscape, REMINDER_TEXT } from '../shared/reminders.js';
import { caseToday, countdown, showCountdown } from '../src/lib/flow.js';
import { UI } from '../src/config/strings.js';

const book = JSON.parse(fs.readFileSync(new URL('../shared/rules.json', import.meta.url)));
const sent = { ...DEMO_FACTS, paymentRef: '633412987105', complainedToBank: true, bankComplaintDate: DEMO_TODAY, bankReply: 'none' };
const deva = /[ऀ-ॿ]/;
const octets = (s) => Buffer.byteLength(s, 'utf8');
const unfold = (ics) => ics.replace(/\r\n /g, '');

test('demo letter sent today: reminders on 31 Dec 2026 (RBI possible) and 30 Mar 2027 (last day)', () => {
  const ev = evaluate(sent, book, DEMO_TODAY);
  assert.equal(ev.step, 'wait');
  const es = reminderEvents(ev, { issuer: 'Demo Bank', lang: 'en' });
  assert.deepEqual(es.map((e) => [e.kind, e.date]), [['from', '2026-12-31'], ['last', '2027-03-30']]);
  assert.match(es[0].body, /30 March 2027/);
  assert.match(es[0].title, /Demo Bank/);
  assert.deepEqual(es[1].alarms, [7, 0]);
});

test('letter not sent yet: same dates, marked as planned; after the bank deadline only the last day is left', () => {
  const planned = evaluate({ ...sent, complainedToBank: false, bankComplaintDate: '' }, book, DEMO_TODAY);
  assert.equal(planned.step, 'complain');
  const es = reminderEvents(planned, { issuer: 'Demo Bank', lang: 'en' });
  assert.equal(es.length, 2);
  assert.match(es[0].body, /assume you send the letter to the bank on 30 November 2026/);

  const omb = evaluate(sent, book, '2026-12-31'); // "Simulate 31 days"
  assert.equal(omb.step, 'ombudsman');
  assert.equal(omb.timeline.daysLeft, 89);
  assert.deepEqual(reminderEvents(omb, { lang: 'en' }).map((e) => e.kind), ['last']);

  assert.deepEqual(reminderEvents(evaluate(sent, book, '2027-04-01'), { lang: 'en' }), [], 'closed');
  assert.deepEqual(reminderEvents(evaluate({ ...sent, bankReply: 'resolved' }, book, DEMO_TODAY), { lang: 'en' }), [], 'resolved');
});

test('the .ics file is valid: all-day events, 9 am alarms, CRLF, lines of at most 75 octets', () => {
  const ev = evaluate(sent, book, DEMO_TODAY);
  for (const lang of ['en', 'hi', 'hd']) {
    const ics = buildICS(reminderEvents(ev, { issuer: 'Demo Bank', lang }), { caseId: 'abc123', now: Date.UTC(2026, 11, 11, 10, 0, 0) });
    assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
    assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
    assert.doesNotMatch(ics.replace(/\r\n/g, ''), /\n/, 'only CRLF line breaks');
    for (const line of ics.split('\r\n')) assert.ok(octets(line) <= 75, `${lang}: ${octets(line)} octets: ${line}`);
    const flat = unfold(ics);
    assert.equal((flat.match(/BEGIN:VEVENT/g) || []).length, 2);
    assert.equal((flat.match(/END:VEVENT/g) || []).length, 2);
    assert.match(flat, /DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101/);
    assert.match(flat, /DTSTART;VALUE=DATE:20270330\r\nDTEND;VALUE=DATE:20270331/);
    assert.match(flat, /UID:arzi-abc123-from@arzi/);
    assert.match(flat, /DTSTAMP:20261211T100000Z/);
    assert.equal((flat.match(/TRIGGER:PT9H/g) || []).length, 2, 'on the day, 9 am');
    assert.equal((flat.match(/TRIGGER:-P6DT15H/g) || []).length, 1, '7 days before, 9 am');
    if (lang === 'hd') assert.match(flat, /SUMMARY:अर्ज़ी: Demo Bank की RBI शिकायत का आख़िरी दिन/);
  }
});

test('folding never splits a Devanagari character and unfolds back to the same text', () => {
  const long = `DESCRIPTION:${REMINDER_TEXT.fromBody.hd.repeat(3)}`;
  const folded = icsFold(long);
  for (const line of folded.split('\r\n')) assert.ok(octets(line) <= 75);
  assert.equal(unfold(folded), long);
  assert.ok(!folded.includes('�'));
  assert.equal(icsEscape('a, b; c\\d\ne'), 'a\\, b\\; c\\\\d\\ne');
});

test('no OTP or card number reaches the calendar file', () => {
  const ev = evaluate(sent, book, DEMO_TODAY);
  const ics = unfold(buildICS(reminderEvents(ev, { issuer: 'Demo Bank OTP 482913 card 4111 1111 1111 1111', lang: 'en' }), { caseId: 'x' }));
  assert.doesNotMatch(ics, /482913|4111 1111 1111 1111/);
  const none = reminderEvents(ev, { issuer: '', lang: 'hi' });
  assert.match(none[0].title, /aapke bank/);
});

test('reminder and countdown text exists in all three modes, in the right script', () => {
  const all = { ...REMINDER_TEXT, cdComplain: UI.cdComplain, cdWait: UI.cdWait, cdOmb: UI.cdOmb, cdClosed: UI.cdClosed, remindBtn: UI.remindBtn, remindOn: UI.remindOn, remindSaved: UI.remindSaved };
  for (const [k, o] of Object.entries(all)) {
    assert.ok(o.en && o.hi && o.hd, k);
    assert.ok(!deva.test(o.hi), `${k}.hi is Roman`);
    assert.ok(deva.test(o.hd), `${k}.hd is Devanagari`);
  }
});

test('countdown: next deadline and days left, from the engine', () => {
  assert.deepEqual(countdown(evaluate(sent, book, DEMO_TODAY)), { key: 'cdWait', n: 30, date: '2026-12-30', urgent: false });
  assert.deepEqual(countdown(evaluate(sent, book, '2026-12-31')), { key: 'cdOmb', n: 89, date: '2027-03-30', urgent: false });
  assert.equal(countdown(evaluate(sent, book, '2027-03-25')).urgent, true);
  assert.equal(countdown(evaluate(sent, book, '2027-04-01')).key, 'cdClosed');
  assert.equal(countdown(evaluate({ ...sent, complainedToBank: false }, book, DEMO_TODAY)).key, 'cdComplain');
});

test('case date: the demo stays pinned; a real case follows the calendar; a simulated jump still counts', () => {
  const now = new Date(2026, 11, 20); // 20 Dec 2026, local time
  assert.equal(caseToday({ demo: true, baseToday: DEMO_TODAY, simDays: 0 }, now), '2026-11-30');
  assert.equal(caseToday({ demo: true, baseToday: DEMO_TODAY, simDays: 31 }, now), '2026-12-31');
  assert.equal(caseToday({ baseToday: '2026-12-01', simDays: 0 }, now), '2026-12-20');
  assert.equal(caseToday({ baseToday: '2026-12-01', simDays: 31 }, now), '2027-01-01');
});

test('countdown shows only when the dates are real', () => {
  const base = { id: 'x', extractedBy: 'ai', skipped: [] };
  const evOf = (f) => evaluate(f, book, DEMO_TODAY);
  const done = { ...sent, bankComplaintNumber: 'DB-1', name: 'A', mobile: '9876543210' };
  assert.equal(showCountdown({ ...base, facts: done }, evOf(done)), true, 'all details in');
  const noNumber = { ...done, bankComplaintNumber: '' };
  assert.equal(showCountdown({ ...base, facts: noNumber }, evOf(noNumber)), true, 'sent with a date: the 30 days are running');
  const midway = { ...done, complainedToBank: null, bankComplaintDate: '' };
  assert.equal(showCountdown({ ...base, facts: midway }, evOf(midway)), false, 'still answering questions');
  assert.equal(showCountdown({ ...base, stopped: true, facts: done }, evOf(done)), false, 'stopped');
});
