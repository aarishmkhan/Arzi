// Tests for the fixes from the first hands-on feedback (feedback/2026-11-30-first-run-feedback.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { looksUnreliable } from '../server/ai.js';
import { spokenDigits, numberWordsToDigits, checkField, findPin } from '../shared/numbers.js';
import { evaluate, missingForBank } from '../shared/engine.js';
import { bankComplaint, ombudsmanComplaint } from '../shared/templates.js';
import { DEMO_FACTS, DEMO_TODAY } from '../shared/demoCase.js';
import { UI, QUESTIONS, SAY, MIC, PILLS, FACT_FIELDS, pick, spoken } from '../src/config/strings.js';
import { detectSpokenLanguage } from '../src/lib/langDetect.js';

const book = JSON.parse(fs.readFileSync(new URL('../shared/rules.json', import.meta.url)));
const demo = { ...DEMO_FACTS, complainedToBank: false, paymentRef: '633412987105' };

test('B1: Hindi (Devanagari) transcripts are not thrown away as "unclear"', () => {
  assert.equal(looksUnreliable('मेरा कार्ड का बिल 5 नवंबर को ड्यू था'), false);
  assert.equal(looksUnreliable('हाँ'), false); // a short Hindi "yes" must get through
  assert.equal(looksUnreliable('मैंने पेमेंट किया'), false);
  assert.equal(looksUnreliable('...!!'), true);
  assert.equal(looksUnreliable('Thank you for watching.'), true);
  assert.equal(looksUnreliable('My bill was due on 5 November'), false);
});

test('B2: spoken numbers become digits in English, Roman Hindi and Devanagari', () => {
  assert.equal(spokenDigits('Three four five seven'), '3457');
  assert.equal(spokenDigits('teen chaar paanch saat'), '3457');
  assert.equal(spokenDigits('तीन चार पाँच सात'), '3457');
  assert.equal(spokenDigits('३४५७'), '3457');
  assert.equal(spokenDigits('double five one two'), '5512');
  assert.equal(spokenDigits('98765 43210'), '9876543210');
  assert.equal(numberWordsToDigits('DB CC two six one one'), 'DB CC 2611');
  assert.equal(numberWordsToDigits('HDFC complaint'), 'HDFC complaint');
});

test('B2/D7: field checks (card exactly 4, mobile 10, PIN in address, no future dates)', () => {
  assert.deepEqual(checkField('cardLast4', 'Three four five seven'), { ok: true, value: '3457' });
  assert.equal(checkField('cardLast4', '12').ok, false);
  assert.equal(checkField('cardLast4', '123456').ok, false);
  assert.deepEqual(checkField('mobile', '+91 98000 00000'), { ok: true, value: '9800000000' });
  assert.equal(checkField('mobile', '98765').ok, false);
  assert.equal(checkField('mobile', '1234567890').ok, false); // must start 6-9
  assert.equal(checkField('address', '14 Gandhi Nagar, Lucknow').ok, false);
  assert.equal(checkField('address', '14, Gandhi Nagar, Lucknow, Uttar Pradesh 226001').ok, true);
  assert.equal(findPin('Lucknow 226 001'), '226001');
  assert.equal(checkField('paymentDate', '2026-12-25', { today: '2026-11-30' }).ok, false);
  assert.ok(checkField('paymentRef', '12345').warn); // UPI refs are 12 digits: warn, don't block
  assert.equal(checkField('paymentRef', '633412987105').warn, undefined);
});

test('D6: deciding facts are asked first, before bank / card / name', () => {
  const f = { ...demo, dueDate: '', paymentDate: '', paidInFull: null, paidAmount: null, issuer: '', cardLast4: '', complainedToBank: null };
  const q = missingForBank(f);
  assert.deepEqual(q.slice(0, 3), ['dueDate', 'paymentDate', 'paidInFull']);
  assert.ok(q.indexOf('issuer') > q.indexOf('complainedToBank'));
  assert.ok(q.indexOf('cardLast4') > 2);
});

test('D6: early verdict for the late fee (wrong / allowed / unknown) and other complaints', () => {
  assert.equal(evaluate(demo, book, DEMO_TODAY).verdict, 'wrong');
  const late = evaluate({ ...demo, dueDate: '2026-11-02', paymentDate: '2026-11-07' }, book, DEMO_TODAY);
  assert.equal(late.verdict, 'allowed');
  assert.equal(late.daysLate, 5);
  assert.equal(evaluate({ ...demo, paymentDate: '' }, book, DEMO_TODAY).verdict, 'unknown');
  const other = evaluate({ ...demo, lateFee: null, gst: null }, book, DEMO_TODAY);
  assert.equal(other.complaintType, 'general');
  assert.equal(other.verdict, 'unassessed');
});

test('B4: "you paid at least the minimum" without an amount gives no blank "—"', () => {
  const ev = evaluate({ ...demo, paidAmount: null, minDue: null, paidInFull: true }, book, DEMO_TODAY);
  const r = ev.results.find((x) => x.check === 'minimumDue');
  for (const m of [r.message.en, r.message.hi, r.message.hd]) assert.ok(!m.includes('—'), m);
});

test('D1: every string has English, Roman Hindi and Devanagari, and hd really is Devanagari', () => {
  const deva = /[ऀ-ॿ]/;
  const check = (name, o) => {
    assert.ok(o.en, `${name}: en`);
    assert.ok(o.hi, `${name}: hi`);
    assert.ok(o.hd, `${name}: hd`);
    assert.ok(deva.test(o.hd), `${name}: hd should be Devanagari`);
    assert.ok(!deva.test(o.hi), `${name}: hi should be Roman`);
  };
  for (const [k, o] of Object.entries(UI)) check(`UI.${k}`, o);
  for (const [k, o] of Object.entries(SAY)) check(`SAY.${k}`, o);
  for (const [k, o] of Object.entries(MIC)) check(`MIC.${k}`, o);
  for (const [k, q] of Object.entries(QUESTIONS)) {
    check(`QUESTIONS.${k}`, q);
    check(`QUESTIONS.${k}.help`, q.help);
    for (const o of q.options || []) check(`QUESTIONS.${k}.option`, o);
  }
  for (const f of FACT_FIELDS) check(`FACT_FIELDS.${f.key}`, f.label);
  for (const set of Object.values(PILLS)) for (const [k, o] of Object.entries(set)) check(`PILLS.${k}`, o);
  // Both Hindi modes speak the Devanagari line.
  assert.equal(spoken(UI.notUnderstood, 'hi'), UI.notUnderstood.hd);
  assert.equal(pick(UI.notUnderstood, 'hd'), UI.notUnderstood.hd);
  // B8: the spoken retry line includes "or type below".
  assert.ok(SAY.notUnderstood.hd.includes('टाइप'));
});

test('D1: letters exist in Devanagari; card is written as "ending"', () => {
  const ev = evaluate(demo, book, DEMO_TODAY);
  assert.ok(/[ऀ-ॿ]/.test(bankComplaint(demo, ev, 'hd').body));
  assert.ok(bankComplaint(demo, ev, 'en').body.includes('Credit card ending: XXXX XXXX XXXX 4821'));
  const omb = evaluate({ ...demo, complainedToBank: true, bankComplaintDate: DEMO_TODAY, bankComplaintNumber: 'X', bankReply: 'none' }, book, '2026-12-31');
  assert.ok(/[ऀ-ॿ]/.test(ombudsmanComplaint(demo, omb, 'hd').body));
});

test('D2: spoken-language hint', () => {
  assert.equal(detectSpokenLanguage('My bill was due on the 5th and I paid it but they still charged me'), 'en');
  assert.equal(detectSpokenLanguage('Mera bill 5 ko due tha maine pay kiya phir bhi fee laga di'), 'hi');
  assert.equal(detectSpokenLanguage('मेरा बिल 5 को ड्यू था'), 'hi');
  assert.equal(detectSpokenLanguage('HDFC'), null);
});

test('D1: rule messages say the same thing in Roman and Devanagari (same placeholders)', () => {
  const ph = (s) => [...String(s || '').matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  for (const r of book.rules) {
    assert.equal(ph(r.text.hi), ph(r.text.hi_deva), `${r.id} text`);
    for (const [k, o] of Object.entries(r.outcomes || {})) {
      assert.ok(o.hi_deva, `${r.id}.${k} has hi_deva`);
      assert.equal(ph(o.hi), ph(o.hi_deva), `${r.id}.${k}`);
    }
  }
});

test('B6: amounts are read aloud without grouping commas', async () => {
  const { speechText } = await import('../src/lib/tts.js');
  assert.equal(speechText('₹1,300 की यह फ़ीस'), '1300 रुपये की यह फ़ीस');
  assert.equal(speechText('a fee of ₹1,534', 'en-IN'), 'a fee of 1534 rupees');
  assert.equal(speechText('18,400 bill'), '18400 bill');
});

test('Goodwill letter when the fee is allowed: a request, no Ombudsman threat; para 85 names the Directions', () => {
  const f = { ...demo, dueDate: '2026-11-02', paymentDate: '2026-11-07', storySummary: 'I paid late.' };
  const ev = evaluate(f, book, DEMO_TODAY);
  const en = bankComplaint(f, ev, 'en').body;
  assert.ok(en.includes('Request to waive the late fee'));
  assert.ok(!en.includes('Ombudsman'));
  for (const l of ['hi', 'hd']) assert.ok(!/Ombudsman|ओम्बड्समैन/.test(bankComplaint(f, ev, l).body), l);
  const other = evaluate({ ...demo, lateFee: null, gst: null, storySummary: 'x' }, book, DEMO_TODAY);
  assert.ok(!bankComplaint({ ...demo, lateFee: null, gst: null, storySummary: 'x' }, other, 'en').body.includes('the same Directions'));
});

test('Plain-code reader finds a late fee written without ₹ or "rupaye"', async () => {
  const { parseStory } = await import('../shared/parse.js');
  const r = parseStory('Mera bill 2 November ko due tha, maine 7 November ko poora pay kiya, phir bhi 1,300 late fee laga di.', '2026-11-30', null);
  assert.equal(r.facts.lateFee, 1300);
  assert.equal(r.facts.dueDate, '2026-11-02');
  assert.equal(r.facts.paymentDate, '2026-11-07');
  const d = parseStory('मेरा बिल 2 नवंबर को ड्यू था, मैंने 7 नवंबर को पूरा पे किया, फिर भी 1300 लेट फ़ीस लगा दी।', '2026-11-30', null);
  assert.equal(d.facts.lateFee, 1300);
});

test('Spec step 8 and language switch: spoken commands are recognised', async () => {
  const { matchCommand } = await import('../src/lib/voiceCommands.js');
  assert.equal(matchCommand('Koi jawab nahi aaya'), 'noReply');
  assert.equal(matchCommand('कोई जवाब नहीं आया'), 'noReply');
  assert.equal(matchCommand('the bank did not reply, no reply came'), 'noReply');
  assert.equal(matchCommand('please speak in English'), 'toEnglish');
  assert.equal(matchCommand('English mein boliye'), 'toEnglish');
  assert.equal(matchCommand('Hindi mein bolo'), 'toHindi');
  assert.equal(matchCommand('हिंदी में बोलिए'), 'toHindi');
  assert.equal(matchCommand('GST bhi wapas maango'), null);
  assert.equal(matchCommand('Mera bill 5 November ko due tha'), null);
});

test('Round 2: a credit-card late-fee story without an amount is still a late-fee case; the amount is asked first', async () => {
  const { parseStory } = await import('../shared/parse.js');
  const r = parseStory('Mera credit card payment late ho gaya aur unhone late fee laga di', '2026-11-30', null);
  assert.equal(r.facts.complaintKind, 'late_fee');
  assert.equal(r.facts.lateFee, undefined);
  const f = { product: 'credit_card', complaintKind: 'late_fee', lateFee: null, complainedToBank: null, issuer: '', cardLast4: '', name: '', mobile: '' };
  const ev = evaluate(f, book, DEMO_TODAY);
  assert.equal(ev.complaintType, 'cc_late_fee');
  assert.equal(ev.verdict, 'unknown');
  assert.equal(missingForBank(f)[0], 'lateFee');
  assert.deepEqual(checkField('lateFee', '₹1,300'), { ok: true, value: 1300 });
  assert.equal(checkField('lateFee', 'pata nahi').ok, false);
});
