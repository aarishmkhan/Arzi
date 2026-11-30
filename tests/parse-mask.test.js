import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseStory, matchBank } from '../shared/parse.js';
import { maskSensitive } from '../shared/mask.js';
import { DEMO_STORY } from '../shared/demoCase.js';

const banks = JSON.parse(fs.readFileSync(new URL('../shared/banks.json', import.meta.url)));
const T = '2026-11-30';

test('Hinglish demo story', () => {
  const { facts } = parseStory(DEMO_STORY.hi, T, banks);
  assert.equal(facts.dueDate, '2026-11-05');
  assert.equal(facts.paymentDate, '2026-11-07');
  assert.equal(facts.lateFee, 1300);
  assert.equal(facts.paymentMode, 'UPI');
  assert.equal(facts.paidInFull, true);
  assert.equal(facts.product, 'credit_card');
});

test('English story with dates after the verbs', () => {
  const { facts } = parseStory(DEMO_STORY.en, T, banks);
  assert.equal(facts.dueDate, '2026-11-05');
  assert.equal(facts.paymentDate, '2026-11-07');
});

test('Devanagari story', () => {
  const { facts } = parseStory('मेरा क्रेडिट कार्ड बिल 5 नवंबर को ड्यू था, मैंने 7 नवंबर को यूपीआई से पूरा पेमेंट किया, फिर भी 1,300 रुपये लेट फ़ीस लगा दी', T, banks);
  assert.equal(facts.dueDate, '2026-11-05');
  assert.equal(facts.paymentDate, '2026-11-07');
  assert.equal(facts.lateFee, 1300);
  assert.equal(facts.paymentMode, 'UPI');
});

test('numeric dates, amounts, ref, complaint status', () => {
  const { facts } = parseStory('card bill 05/11 ko due tha, Rs 18,400. maine 7/11 ko UPI se pay kiya, UTR 633412987105. 1300 rupaye late fee aur 234 rupaye GST. complaint nahi ki', T, banks);
  assert.equal(facts.billAmount, 18400);
  assert.equal(facts.lateFee, 1300);
  assert.equal(facts.gst, 234);
  assert.equal(facts.paymentRef, '633412987105');
  assert.equal(facts.complainedToBank, false);
});

test('HDFC vs IDFC is asked back', () => {
  const r = matchBank('mera hdfc card', banks);
  assert.equal(r.issuer, 'HDFC Bank');
  assert.deepEqual(r.candidates, ['HDFC Bank', 'IDFC FIRST Bank']);
  assert.deepEqual(matchBank('axis bank card', banks).candidates, []);
});

test('masks OTP, PIN, CVV, password and full card numbers', () => {
  assert.equal(maskSensitive('mera otp 482913 hai').text, 'mera otp •••••• hai');
  assert.equal(maskSensitive('PIN is 1234').text, 'PIN is ••••');
  assert.equal(maskSensitive('cvv 123').text, 'cvv •••');
  assert.equal(maskSensitive('card 4111 1111 1111 1111').text, 'card •••• •••• •••• 1111');
  assert.ok(maskSensitive('password hai abc@123').found.includes('password'));
});

test('does not mask amounts, dates, mobile or UPI reference', () => {
  const s = 'bill 18,400 due 5 November, mobile 9800000000, ref 633412987105';
  assert.equal(maskSensitive(s).text, s);
});
