// Owner's feedback on PR 2 (11 Dec): ask "Is this right?" aloud, one steady voice tempo,
// no double greeting, and documents that fit the complaint.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evaluate } from '../shared/engine.js';
import { documentsFor, ombudsmanComplaint } from '../shared/templates.js';
import { DEMO_FACTS, DEMO_TODAY } from '../shared/demoCase.js';
import { chunkSentences, chunkText, sentenceAt, speechText } from '../src/lib/tts.js';
import { TTS_STYLE } from '../server/ai.js';
import { UI, SAY, fillText, spoken } from '../src/config/strings.js';
import { STORY_NUDGE_MS } from '../src/lib/flow.js';

const book = JSON.parse(fs.readFileSync(new URL('../shared/rules.json', import.meta.url)));
const lateFee = { ...DEMO_FACTS, paymentRef: '633412987105' };
const cardOther = { ...DEMO_FACTS, lateFee: null, gst: null, complaintKind: '' };
const account = { ...DEMO_FACTS, product: 'other', lateFee: null, gst: null, complaintKind: '', cardLast4: '' };
const deva = /[ऀ-ॿ]/;

test('documents fit the complaint: only a late fee asks for the card statement and proof of payment', () => {
  const lf = documentsFor(lateFee);
  assert.equal(lf.kind, 'late_fee');
  assert.match(lf.en.join(' '), /card statement.*late fee/);
  assert.match(lf.en.join(' '), /proof of payment \(UPI\/UTR 633412987105\)/);

  const acc = documentsFor(account);
  assert.equal(acc.kind, 'account');
  assert.doesNotMatch(acc.en.join(' '), /card statement|proof of payment/);
  assert.match(acc.en.join(' '), /account statement or passbook/);

  const card = documentsFor(cardOther);
  assert.equal(card.kind, 'card');
  assert.doesNotMatch(card.en.join(' '), /proof of payment|late fee/);

  for (const d of [lf, acc, card]) {
    assert.equal(d.en.length, d.hi.length);
    assert.equal(d.en.length, d.hd.length);
    assert.ok(d.hd.every((x) => deva.test(x)) && d.hi.every((x) => !deva.test(x)), 'scripts');
  }
});

test('"How to send" card and the Ombudsman complaint use those documents', () => {
  for (const lang of ['en', 'hi', 'hd']) {
    assert.ok(UI.sendHowBody[lang].includes('{docs}') && UI.sendHowBody[lang].includes('{statement}'), lang);
    assert.doesNotMatch(UI.sendHowBody[lang], /proof of payment|payment ka saboot|पेमेंट का सबूत/, `${lang}: no fixed list`);
  }
  const d = documentsFor(account);
  const card = fillText(UI.sendHowBody.en, { issuer: 'SBI', statement: d.statement.en, docs: d.en.join('; ') });
  assert.doesNotMatch(card, /card statement|proof of payment/);

  const omb = (f) => {
    const ev = evaluate({ ...f, complainedToBank: true, bankComplaintDate: DEMO_TODAY, bankComplaintNumber: 'X1', bankReply: 'none' }, book, '2026-12-31');
    return { en: ombudsmanComplaint(f, ev, 'en').body, hd: ombudsmanComplaint(f, ev, 'hd').body };
  };
  assert.match(omb(lateFee).en, /Card statement showing the due date and the late fee/);
  assert.match(omb(lateFee).en, /Proof of payment \(UPI\/UTR 633412987105\)/);
  assert.doesNotMatch(omb(account).en, /Card statement|Proof of payment/);
  assert.match(omb(account).en, /Account statement or passbook page/);
  assert.doesNotMatch(omb(account).hd, /कार्ड स्टेटमेंट|पेमेंट का सबूत/);
});

test('one steady tempo: a line is voiced in one request, so "सही है?" is not a separate clip', () => {
  const line = speechText(spoken(SAY.confirm, 'hd').replace('{due}', '5 नवंबर').replace('{paid}', '7 नवंबर').replace('{fee}', '1300'), 'hi-IN');
  const chunks = chunkSentences(line);
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].sentences.length, 2);
  assert.ok(chunks[0].text.endsWith('सही है?'));

  // A long letter is split only at sentence ends, ~600 characters at most, and the sentence numbers run on.
  const letter = Array.from({ length: 30 }, (_, i) => `यह वाक्य संख्या ${i + 1} है और इसमें कुछ शब्द हैं।`).join(' ');
  const parts = chunkSentences(letter);
  assert.ok(parts.length > 1);
  assert.ok(parts.every((p) => p.text.length <= 600));
  assert.deepEqual(parts.map((p) => p.first), parts.map((_, i) => parts.slice(0, i).reduce((n, q) => n + q.sentences.length, 0)));
  assert.deepEqual(chunkText(letter), parts.map((p) => p.text), 'prefetch and playback use the same chunks (same cache keys)');
});

test('highlight follows the audio through a multi-sentence clip', () => {
  const chunk = { first: 4, sentences: ['aaaa', 'bbbbbbbbbbbb', 'cccc'] }; // 20 characters
  assert.equal(sentenceAt(chunk, 0), 4);
  assert.equal(sentenceAt(chunk, 0.19), 4);
  assert.equal(sentenceAt(chunk, 0.21), 5);
  assert.equal(sentenceAt(chunk, 0.81), 6);
  assert.equal(sentenceAt(chunk, 1), 6);
});

test('voice instructions ask for one steady pace, with natural expression', () => {
  for (const lang of ['hi', 'en']) {
    assert.match(TTS_STYLE[lang], /steady, moderate speaking pace/);
    assert.match(TTS_STYLE[lang], /same pace on every line/);
    assert.match(TTS_STYLE[lang], /expression/);
  }
});

test('the story screen nudges once with a different line, never the greeting again', () => {
  for (const lang of ['en', 'hi', 'hd']) assert.notEqual(SAY.storyNudge[lang], SAY.greet[lang]);
  assert.ok(STORY_NUDGE_MS >= 8000);
  const src = fs.readFileSync(new URL('../src/screens/StartStory.jsx', import.meta.url), 'utf8');
  const story = src.slice(src.indexOf('export function Story'));
  assert.ok(!story.includes("say('greet')"), 'the Story screen must not replay the greeting');
});

test('"Is this right?" is asked aloud even without a summary line', () => {
  const src = fs.readFileSync(new URL('../src/screens/ConfirmMissing.jsx', import.meta.url), 'utf8');
  assert.match(src, /else say\(UI\.confirmTitle/);
  assert.ok(deva.test(UI.confirmTitle.hd));
});
