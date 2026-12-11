// Second rulebook: failed UPI, card, ATM and IMPS transactions (RBI TAT circular, 20 Sep 2019,
// DPSS.CO.PD No.629/02.01.014/2019-20). Rows checked by the owner against the circular PDF on 12 Dec 2026.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evaluate, failedTxnFacts } from '../shared/engine.js';
import { parseStory } from '../shared/parse.js';
import { checkField } from '../shared/numbers.js';
import { bankComplaint, ombudsmanComplaint, defaultRelief, documentsFor, failedTxnRelief } from '../shared/templates.js';
import { DEMO_FACTS, DEMO_TODAY } from '../shared/demoCase.js';
import { cleanFacts, draftProblems } from '../server/routes.js';
import { QUESTIONS, FT_FACT_FIELDS, UI, PILLS } from '../src/config/strings.js';
import { pickOption, verdictFirst, verdictLook } from '../src/lib/flow.js';

const book = JSON.parse(fs.readFileSync(new URL('../shared/rules.json', import.meta.url)));
const banks = JSON.parse(fs.readFileSync(new URL('../shared/banks.json', import.meta.url)));
const deva = /[ऀ-ॿ]/;
const TODAY = '2026-12-11';
const upi = { product: 'other', issuer: 'State Bank of India', complaintKind: 'failed_txn', txnChannel: 'upi_transfer', paymentDate: '2026-12-02', txnAmount: 5000, moneyBack: false };
const ftRule = (ev) => ev.results.find((r) => r.check === 'failedTxn');

test('the six Annex rows, as in the circular: T + 1 for UPI/IMPS transfers, T + 5 for ATM, shop and online payments, ₹100 a day', () => {
  const rows = book.rules.filter((r) => r.check === 'failedTxn');
  const got = Object.fromEntries(rows.map((r) => [r.channel, [r.para, r.tat_days, r.comp_per_day]]));
  assert.deepEqual(got, {
    upi_transfer: ['Annex, Sl. no. 4(a)', 1, 100],
    upi_merchant: ['Annex, Sl. no. 4(b)', 5, 100],
    atm: ['Annex, Sl. no. 1(a)', 5, 100],
    card_pos: ['Annex, Sl. no. 2(b)', 5, 100],
    card_online: ['Annex, Sl. no. 2(c)', 5, 100],
    imps: ['Annex, Sl. no. 3(a)', 1, 100],
  });
  for (const r of rows) {
    assert.equal(r.source, 'TAT2019');
    assert.equal(r.effective_from, '2019-10-15');
    assert.equal(r.effective_to, null);
    assert.ok(r.text.en && r.text.hi && r.text.hi_deva && !deva.test(r.text.hi) && deva.test(r.text.hi_deva), r.id);
    assert.ok(r.title.en && r.title.hi && r.title.hd && !deva.test(r.title.hi) && deva.test(r.title.hd), r.id);
  }
  assert.match(book.sources.TAT2019.url, /rbi\.org\.in.*Id=11693/);
  for (const [k, o] of Object.entries(book.outcome_sets.FAILED_TXN)) assert.ok(o.en && o.hi && o.hi_deva && deva.test(o.hi_deva) && !deva.test(o.hi), k);
});

test('UPI transfer on 2 Dec, not back on 11 Dec: due 3 Dec, 8 days late, ₹800 so far, in your favour', () => {
  const ev = evaluate(upi, book, TODAY);
  assert.equal(ev.complaintType, 'failed_txn');
  assert.equal(ev.verdict, 'wrong');
  assert.deepEqual([ev.failedTxn.due, ev.failedTxn.late, ev.failedTxn.compensation], ['2026-12-03', 8, 800]);
  const r = ftRule(ev);
  assert.equal(r.status, 'red');
  assert.match(r.message.en, /3 Dec 2026 \(T \+ 1 day\).*8 day\(s\) late.*₹800 so far/);
  assert.match(r.message.hd, /3 दिसंबर 2026 तक \(T \+ 1 दिन\)/);
  const look = verdictLook(ev);
  assert.equal(look.status, 'red');
  assert.equal(PILLS[look.rule.check].red.en, 'In your favour');
  assert.ok(verdictFirst({ verdictSeen: false }, ev), 'verdict shown before identity questions');
});

test('each outcome: not late yet, back late, back in time; ATM and shop payments get 5 days', () => {
  const early = evaluate({ ...upi, paymentDate: TODAY }, book, TODAY);
  assert.equal(early.verdict, 'early');
  assert.equal(ftRule(early).outcome, 'amber');
  assert.ok(verdictFirst({}, early));

  const backLate = evaluate({ ...upi, moneyBack: true, reversalDate: '2026-12-06' }, book, TODAY);
  assert.equal(backLate.verdict, 'wrong');
  assert.equal(ftRule(backLate).outcome, 'red_back');
  assert.equal(backLate.failedTxn.compensation, 300, 'late from 4 to 6 Dec: 3 days');

  const onTime = evaluate({ ...upi, moneyBack: true, reversalDate: '2026-12-03' }, book, TODAY);
  assert.equal(onTime.verdict, 'allowed');
  assert.equal(ftRule(onTime).status, 'green');

  for (const ch of ['atm', 'upi_merchant', 'card_pos', 'card_online']) {
    const ev = evaluate({ ...upi, txnChannel: ch }, book, TODAY);
    assert.equal(ev.failedTxn.due, '2026-12-07', ch);
    assert.equal(ev.failedTxn.compensation, 400, ch);
  }
  assert.equal(evaluate({ ...upi, txnChannel: 'imps' }, book, TODAY).failedTxn.compensation, 800);
  // On the last day of the time limit it is not late yet.
  assert.equal(failedTxnFacts({ ...upi }, { tat_days: 1, comp_per_day: 100 }, '2026-12-03').late, 0);
});

test('merit first: the deciding facts are asked before identity, in order; late-fee rules stay out', () => {
  const ev = evaluate({ product: 'other', complaintKind: 'failed_txn' }, book, TODAY);
  assert.deepEqual(ev.decisiveMissing, ['txnChannel', 'paymentDate', 'txnAmount', 'moneyBack']);
  assert.deepEqual(ev.missingForBank.slice(0, 4), ['txnChannel', 'paymentDate', 'txnAmount', 'moneyBack']);
  assert.equal(ev.verdict, 'unknown');
  const back = evaluate({ ...upi, moneyBack: true }, book, TODAY);
  assert.deepEqual(back.decisiveMissing, ['reversalDate']);
  const full = evaluate(upi, book, TODAY);
  assert.ok(!full.results.some((r) => r.check === 'lateFee' || r.check === 'minimumDue'));
  assert.ok(!full.missingForBank.includes('reliefSought'), 'the rule gives the request');
  assert.ok(!full.missingForOmbudsman.includes('reliefSought'));
  assert.equal(full.results.filter((r) => r.check === 'failedTxn').length, 1, 'only the row for this channel');
});

test('the late-fee demo is unchanged', () => {
  const ev = evaluate({ ...DEMO_FACTS, paymentRef: '633412987105', complainedToBank: true, bankComplaintDate: DEMO_TODAY, bankReply: 'none' }, book, '2026-12-31');
  assert.equal(ev.complaintType, 'cc_late_fee');
  assert.equal(ev.verdict, 'wrong');
  assert.equal(ev.timeline.daysLeft, 89);
  assert.equal(ev.failedTxn, null);
});

test('no-key reader: typed stories in Hinglish, English and Devanagari', () => {
  const read = (s) => parseStory(s, TODAY, banks).facts;
  let f = read('Maine 2 December ko PhonePe se apne bhai ko 5,000 rupaye bheje, mere SBI account se kat gaye par usko nahi mile. Abhi tak wapas nahi aaye.');
  assert.deepEqual([f.complaintKind, f.txnChannel, f.paymentDate, f.txnAmount, f.moneyBack], ['failed_txn', 'upi_transfer', '2026-12-02', 5000, false]);
  f = read('On 28 November the HDFC ATM did not dispense cash but 10000 rupees was debited from my account. Not refunded yet.');
  assert.deepEqual([f.txnChannel, f.paymentDate, f.txnAmount, f.moneyBack], ['atm', '2026-11-28', 10000, false]);
  f = read('5 दिसंबर को दुकान पर यूपीआई से 1200 रुपये का पेमेंट किया, पैसे कट गए पर पेमेंट फ़ेल हो गया, वापस नहीं आए');
  assert.deepEqual([f.txnChannel, f.paymentDate, f.txnAmount, f.moneyBack], ['upi_merchant', '2026-12-05', 1200, false]);
  f = read('Amazon par card se 3499 ka payment kiya 1 December ko, failed dikha par paise kat gaye, refund nahi mila');
  assert.deepEqual([f.txnChannel, f.txnAmount], ['card_online', 3499]);
  f = read('IMPS se 25,000 bheje 9 December ko, beneficiary account mein credit nahi hua, pending dikha raha hai');
  assert.deepEqual([f.txnChannel, f.txnAmount, f.paymentDate], ['imps', 25000, '2026-12-09']);
  assert.equal(f.dueDate, undefined);
  // The late-fee story still reads as a late fee.
  f = read('Mera credit card bill 5 November ko due tha, maine 7 November ko UPI se poora pay kiya, phir bhi 1,300 rupaye late fee laga di, upar se GST bhi.');
  assert.equal(f.complaintKind, 'late_fee');
  assert.equal(f.txnChannel, undefined);
});

test('spoken answer to "what kind of payment": the right row, in any script', () => {
  const q = QUESTIONS.txnChannel;
  const pick = (s) => pickOption(q, s)?.value;
  assert.equal(pick('ATM machine se cash nahi nikla'), 'atm');
  assert.equal(pick('dukaan par QR scan kiya'), 'upi_merchant');
  assert.equal(pick('UPI se bhai ko bheje'), 'upi_transfer');
  assert.equal(pick('UPI'), 'upi_transfer');
  assert.equal(pick('IMPS'), 'imps');
  assert.equal(pick('Amazon par online'), 'card_online');
  assert.equal(pick('दुकान की मशीन पर कार्ड'), 'card_pos');
  assert.equal(pick('एटीएम'), 'atm');
  assert.equal(pick('kuch nahi pata'), undefined);
});

test('letters cite the Annex row and ask for the money plus the compensation; Hindi letters ask in Hindi', () => {
  const f = { ...upi, paymentRef: '634512908811', complainedToBank: false };
  const ev = evaluate(f, book, TODAY);
  const en = bankComplaint(f, ev, 'en').body;
  assert.match(en, /Annex Sl\. no\. 4\(a\)/);
  assert.match(en, /due by 3 December 2026/);
  assert.match(en, /compensation of ₹800 is due/);
  assert.match(en, /1\. Return the ₹5,000 debited on 2 December 2026/);
  const hi = bankComplaint(f, ev, 'hi').body;
  const hd = bankComplaint(f, ev, 'hd').body;
  assert.ok(!deva.test(hi), 'Roman Hindi letter has no Devanagari');
  assert.match(hi, /Meri maang:\n1\. 2 December 2026 ko kate ₹5,000 wapas kiye jaayein/);
  assert.match(hd, /मेरी माँग:\n1\. 2 दिसंबर 2026 को कटे ₹5,000 वापस किए जाएँ/);
  assert.doesNotMatch(hd, /Return the/);
  assert.match(bankComplaint(f, ev, 'hi_deva').body, /अभी तक 800 रुपये/);
  assert.equal(failedTxnRelief(f, ev, 'en'), defaultRelief(f, ev));

  const sent = { ...f, complainedToBank: true, bankComplaintDate: TODAY, bankComplaintNumber: 'SBI123', bankReply: 'none' };
  const later = evaluate(sent, book, '2027-01-11');
  const omb = ombudsmanComplaint(sent, later, 'en').body;
  assert.match(omb, /4\. Facts\n {3}On 2 December 2026, I made a UPI transfer of ₹5,000/);
  assert.match(omb, /compensation of ₹3,900 is due/, 'the compensation keeps growing until the money is back');
  for (const lang of ['hi', 'hd']) assert.doesNotMatch(ombudsmanComplaint(sent, later, lang).body, /Return the/);

  const docs = documentsFor(f);
  assert.equal(docs.kind, 'failed_txn');
  assert.match(docs.en.join(' '), /debit of ₹5,000.*screenshot of the failed transaction/);
  assert.doesNotMatch(docs.en.join(' '), /late fee|card statement/);
});

test('AI redraft check: the compensation and due date are known; an invented amount is not', () => {
  const ev = evaluate(upi, book, TODAY);
  const evaluation = { failedTxn: ev.failedTxn, timeline: ev.timeline, rules: ev.results.map((r) => ({ message: r.message.en })) };
  const given = { facts: upi, evaluation, template: {} };
  assert.deepEqual(draftProblems(['Return my ₹5,000, due by 3 December 2026, and pay ₹800 (₹100 per day), ₹5,800 in all.'], given), []);
  assert.deepEqual(draftProblems(['Pay me ₹900 in compensation.'], given), [{ kind: 'amount', value: '₹900' }]);
});

test('AI facts are cleaned: known channels only; numbers and dates checked', () => {
  const f = cleanFacts({ complaintKind: 'failed_txn', txnChannel: 'upi_transfer', txnAmount: '5000', moneyBack: false, reversalDate: 'soon' });
  assert.deepEqual([f.complaintKind, f.txnChannel, f.txnAmount, f.moneyBack, f.reversalDate], ['failed_txn', 'upi_transfer', 5000, false, null]);
  assert.equal(cleanFacts({ complaintKind: 'refund', txnChannel: 'neft' }).txnChannel, null);
  assert.equal(cleanFacts({ complaintKind: 'refund' }).complaintKind, null);
  assert.deepEqual(checkField('txnAmount', '5,000 rupaye'), { ok: true, value: 5000 });
  assert.equal(checkField('reversalDate', '2026-12-20', { today: TODAY }).ok, false, 'no future dates');
});

test('every new question, card and verdict line exists in all three modes', () => {
  const objs = [
    ...['txnChannel', 'txnAmount', 'paymentDateTxn', 'moneyBack', 'reversalDate', 'paymentRefTxn'].flatMap((k) => [QUESTIONS[k], QUESTIONS[k].help]),
    ...QUESTIONS.txnChannel.options,
    ...FT_FACT_FIELDS.map((f) => f.label),
    ...['ftWrongTitle', 'ftWrongBackTitle', 'ftEarlyTitle', 'ftOkTitle', 'ftSuoMoto', 'ftEarlyNext', 'ftOkNext', 'ftWriteNow'].map((k) => UI[k]),
    ...Object.values(PILLS.failedTxn),
  ];
  for (const o of objs) {
    assert.ok(o.en && o.hi && o.hd, JSON.stringify(o));
    assert.ok(deva.test(o.hd), `hd: ${o.hd}`);
    assert.ok(!deva.test(o.hi), `hi: ${o.hi}`);
  }
});
