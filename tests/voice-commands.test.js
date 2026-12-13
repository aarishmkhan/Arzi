// Spoken commands: whole short phrases only, in English, Roman Hindi and Devanagari. Answers stay answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchCommand, normalizeCommand } from '../src/lib/voiceCommands.js';

const cases = {
  next: ['aage', 'Aage chaliye.', 'aage badho', 'Arzi, aage chalo please', 'next', 'Continue', 'go ahead', 'आगे', 'आगे चलिए।', 'अब आगे बढ़ो'],
  back: ['peeche', 'peeche jao', 'Go back.', 'wapas jaiye', 'पीछे', 'पीछे जाइए', 'वापस चलो'],
  repeat: ['dobara boliye', 'Dobara?', 'phir se', 'ek baar aur', 'repeat', 'say that again', 'दोबारा बोलिए', 'फिर से', 'एक बार और'],
  stop: ['ruko', 'bas', 'stop', 'Stop talking.', 'रुको', 'चुप'],
  help: ['samjhaiye', 'matlab?', 'iska matlab', 'explain', 'what does that mean', 'I don\'t understand', 'समझाइए', 'मतलब क्या है'],
  skip: ['pata nahi', 'Pata nahin.', 'nahi pata', 'yaad nahi', 'skip', 'chhod do', "I don't know", 'पता नहीं', 'छोड़ दो'],
  readLetter: ['letter padho', 'Letter sunaiye', 'read the letter', 'read it aloud', 'लेटर पढ़ो', 'लेटर सुनाइए'],
  showLetter: ['letter dikhao', 'letter dekhna hai', 'show me the letter', 'open the letter', 'लेटर दिखाओ'],
  gmail: ['Gmail kholo', 'G-mail kholiye', 'email bhej do', 'open Gmail', 'send it by email', 'जीमेल खोलो', 'ईमेल करिए'],
  copy: ['copy karo', 'Copy kar do.', 'copy the letter', 'कॉपी करो'],
  sent: ['maine bhej diya', 'Bhej diya.', 'I have sent it', "I've sent it", 'मैंने भेज दिया', 'भेज दी'],
  toEnglish: ['speak in English', 'English mein boliye'],
  toHindi: ['Hindi mein boliye', 'हिंदी में बोलिए'],
  noReply: ['koi jawab nahi aaya', 'no reply came'],
};

test('each command is recognised in all three scripts, with filler and punctuation', () => {
  for (const [cmd, phrases] of Object.entries(cases)) for (const p of phrases) assert.equal(matchCommand(p), cmd, `${JSON.stringify(p)} → ${cmd}`);
});

test('answers are never taken as commands', () => {
  const answers = [
    'haan', 'nahi', 'हाँ', 'नहीं', 'yes', 'no', // yes/no belong to the screen
    'paise wapas nahi aaye', 'paise wapas aa gaye', 'money came back', // the "money back?" question
    'Rahul Sharma', '7 November', '4821', 'HDFC Bank', 'UPI', 'ATM',
    'aage ka pata nahi par paise kat gaye', // a story, not a command
    'maine 7 tareekh ko payment bhej diya tha', // an answer that contains "bhej diya"
    'letter mein naam galat hai', // a letter change, not "show letter"
    'bas stop par ATM tha', // a story
    'mera bank ka jawab nahi aaya aur late fee lag gayi aur', // over 6 words: a story
  ];
  for (const a of answers) assert.equal(matchCommand(a), null, JSON.stringify(a));
});

test('normalizeCommand strips punctuation, filler and case', () => {
  assert.equal(normalizeCommand('Arzi, aage chaliye please!'), 'aage chaliye');
  assert.equal(normalizeCommand('  OK Dobara  boliye. '), 'dobara boliye');
  assert.equal(normalizeCommand('G-mail kholo'), 'g mail kholo');
});

test('echo: Arzi says back what it understood, in English and Devanagari', async () => {
  const { echoFor } = await import('../src/lib/flow.js');
  const { QUESTIONS } = await import('../src/config/strings.js');
  assert.deepEqual(echoFor({ type: 'bool' }, true), { en: 'Yes, noted.', hd: 'हाँ, ठीक है।' });
  assert.deepEqual(echoFor({ type: 'bool' }, false), { en: 'No, noted.', hd: 'नहीं, ठीक है।' });
  const d = echoFor({ type: 'date' }, '2026-11-07');
  assert.match(d.en, /^7 November, noted\.$/);
  assert.match(d.hd, /^7 नवंबर, ठीक है।$/);
  assert.deepEqual(echoFor({ type: 'money' }, 1300), { en: '1300 rupees, noted.', hd: '1300 रुपये, ठीक है।' });
  assert.deepEqual(echoFor({ type: 'last4' }, '4821'), { en: '4 8 2 1, noted.', hd: '4 8 2 1, ठीक है।' });
  assert.deepEqual(echoFor({ type: 'text' }, 'Rahul Sharma'), { en: 'Rahul Sharma, noted.', hd: 'Rahul Sharma, ठीक है।' });
  assert.deepEqual(echoFor({ type: 'text' }, '14, Gandhi Nagar, Lucknow, Uttar Pradesh 226001'), { en: 'Noted.', hd: 'ठीक है।' });
  const choice = Object.values(QUESTIONS).find((q) => q.type === 'choice');
  const o = choice.options[0];
  assert.equal(echoFor(choice, o.value).hd, `${o.hd || o.hi}, ठीक है।`);
  assert.equal(echoFor(choice, 'not-an-option'), null);
});

test('yesNo still reads haan / nahi in every script', async () => {
  const { yesNo } = await import('../src/lib/voiceCommands.js');
  for (const y of ['haan', 'Haan ji', 'हाँ', 'सही है', 'yes']) assert.equal(yesNo(y), true, y);
  for (const n of ['nahi', 'नहीं', 'no', 'nahi galat hai']) assert.equal(yesNo(n), false, n);
  assert.equal(yesNo('नाम'), null);
});

test('every voice string exists in all three modes; Roman Hindi has no Devanagari', async () => {
  const { UI } = await import('../src/config/strings.js');
  const keys = Object.keys(UI).filter((k) => /^(cmd|p[A-Z]|mic[A-Z]|say|youSaid|echo|rupeesSpoken|tap|whatToFix)/.test(k));
  assert.ok(keys.length >= 25, `${keys.length} voice strings`);
  for (const k of keys) {
    for (const l of ['en', 'hi', 'hd']) assert.ok(UI[k][l], `${k}.${l}`);
    assert.ok(!/[ऀ-ॿ]/.test(UI[k].hi), `${k}.hi`);
    assert.ok(/[ऀ-ॿ]/.test(UI[k].hd) || /^\{/.test(UI[k].hd), `${k}.hd is Devanagari`);
  }
});

test('every chip a screen shows is a phrase the matcher understands', async () => {
  const { UI } = await import('../src/config/strings.js');
  const expect = { cmdNext: 'next', cmdBack: 'back', cmdRepeat: 'repeat', cmdHelp: 'help', cmdSkip: 'skip', cmdRead: 'readLetter', cmdGmail: 'gmail', cmdSent: 'sent', cmdNoReply: 'noReply' };
  for (const [k, cmd] of Object.entries(expect)) for (const l of ['en', 'hi', 'hd']) assert.equal(matchCommand(UI[k][l]), cmd, `${k}.${l} = ${UI[k][l]}`);
});

test('previous question: back through the answered ones, then off the screen', async () => {
  const { previousQuestion, questionPosition, DECISIVE_KEYS } = await import('../src/lib/flow.js');
  const asked = ['dueDate', 'cardLast4', 'name'];
  assert.equal(previousQuestion(asked, 'mobile'), 'name', 'a new question: back to the last answered');
  assert.equal(previousQuestion(asked, 'name'), 'cardLast4', 'asked again: one further back');
  assert.equal(previousQuestion(asked, 'dueDate'), null, 'the first question: nothing before it');
  assert.equal(previousQuestion([], 'name'), null);
  assert.deepEqual(questionPosition(asked, ['mobile', 'address'], 'mobile'), { n: 4, total: 5 });
  assert.deepEqual(questionPosition(asked, ['mobile', 'address'], 'cardLast4'), { n: 2, total: 5 });
  assert.deepEqual(questionPosition([], [], undefined), { n: 1, total: 1 });
  for (const k of ['dueDate', 'paymentDate', 'lateFee', 'paidInFull', 'txnChannel', 'moneyBack']) assert.ok(DECISIVE_KEYS.has(k), k);
  assert.ok(!DECISIVE_KEYS.has('name') && !DECISIVE_KEYS.has('cardLast4'));
});
