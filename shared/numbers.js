// Spoken numbers and field checks, in plain code (no AI).
//
// Speech-to-text sometimes writes numbers as digits ("3457") and sometimes as
// words ("three four five seven", "teen chaar paanch saat", "तीन चार पाँच सात").
// Arzi must not depend on which one it gets, so every number answer goes
// through spokenDigits() / numberWordsToDigits() before it is checked.

const WORDS = {
  // English
  zero: 0, oh: 0, nought: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9,
  // Hindi, Roman script (common spellings)
  shunya: 0, shoonya: 0, sunya: 0, sifar: 0, ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4,
  chār: 4, paanch: 5, panch: 5, paach: 5, chhe: 6, chhah: 6, chah: 6, che: 6, chhey: 6, saat: 7, sat: 7,
  aath: 8, ath: 8, aat: 8, nau: 9,
  // Hindi, Devanagari
  'शून्य': 0, 'सिफ़र': 0, 'सिफर': 0, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5,
  'छह': 6, 'छः': 6, 'छे': 6, 'छै': 6, 'सात': 7, 'आठ': 8, 'नौ': 9,
};
const REPEAT = { double: 2, dabal: 2, 'डबल': 2, triple: 3, tripal: 3, 'ट्रिपल': 3 };

/** Devanagari digits ०-९ → 0-9. */
export function asciiDigits(s) {
  return String(s ?? '').replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966));
}

/**
 * Read a spoken or typed answer as a string of digits only.
 * "three four five seven" → "3457"; "double five 1" → "551"; "98 76 5" → "98765".
 * Words that are not numbers are ignored.
 */
export function spokenDigits(input) {
  const tokens = asciiDigits(input)
    .toLowerCase()
    .split(/[\s,.;:!?/()\-–—]+/u)
    .filter(Boolean);
  let out = '';
  let times = 1;
  for (const w of tokens) {
    if (REPEAT[w]) {
      times = REPEAT[w];
      continue;
    }
    if (/^\d+$/.test(w)) {
      // "double 5" repeats one digit; a longer number is taken as said.
      out += w.length === 1 ? w.repeat(times) : w;
    } else if (w in WORDS) {
      out += String(WORDS[w]).repeat(times);
    } else {
      out += w.replace(/\D/g, '');
    }
    times = 1;
  }
  return out;
}

/**
 * For mixed answers such as a bank complaint number ("DB CC two six one one"):
 * turn number words into digits but keep letters, then join digit runs.
 * Only used when at least one number word is present, so plain text is kept.
 */
export function numberWordsToDigits(input) {
  const raw = asciiDigits(input).trim();
  const parts = raw.split(/\s+/u);
  const hasWord = parts.some((p) => p.toLowerCase().replace(/[.,]/g, '') in WORDS);
  if (!hasWord) return raw;
  const mapped = parts.map((p) => {
    const k = p.toLowerCase().replace(/[.,]/g, '');
    if (k in WORDS) return String(WORDS[k]);
    return p;
  });
  return mapped.join(' ').replace(/(\d)\s+(?=\d)/g, '$1');
}

const MSG = {
  cardLast4: (n) => ({
    en: `Please give exactly 4 digits${n ? ` (you gave ${n})` : ''}, like 3457.`,
    hi: `Sirf 4 ank chahiye${n ? ` (aapne ${n} bataye)` : ''}, jaise 3457.`,
    hd: `सिर्फ़ 4 अंक चाहिए${n ? ` (आपने ${n} बताए)` : ''}, जैसे 3457।`,
  }),
  mobile: (n) => ({
    en: `A mobile number has 10 digits${n ? ` (you gave ${n})` : ''}.`,
    hi: `Mobile number mein 10 ank hote hain${n ? ` (aapne ${n} bataye)` : ''}.`,
    hd: `मोबाइल नंबर में 10 अंक होते हैं${n ? ` (आपने ${n} बताए)` : ''}।`,
  }),
  mobileStart: () => ({
    en: 'An Indian mobile number starts with 6, 7, 8 or 9.',
    hi: 'Mobile number 6, 7, 8 ya 9 se shuru hota hai.',
    hd: 'मोबाइल नंबर 6, 7, 8 या 9 से शुरू होता है।',
  }),
  address: () => ({
    en: 'Please include the 6-digit PIN code in the address.',
    hi: 'Pate mein 6 ank ka PIN code bhi likhiye.',
    hd: 'पते में 6 अंक का पिन कोड भी लिखिए।',
  }),
  name: () => ({ en: 'Please give your full name.', hi: 'Apna poora naam bataiye.', hd: 'अपना पूरा नाम बताइए।' }),
  amount: () => ({ en: 'Please give the amount in rupees, like 1300.', hi: 'Rakam rupaye mein bataiye, jaise 1300.', hd: 'रक़म रुपये में बताइए, जैसे 1300।' }),
  futureDate: () => ({ en: 'This date is in the future.', hi: 'Yeh tareekh aage ki hai.', hd: 'यह तारीख़ आगे की है।' }),
  paymentRef: (n) => ({
    en: `A UPI reference usually has 12 digits${n ? ` (this has ${n})` : ''}. Please check it.`,
    hi: `UPI reference mein aam taur par 12 ank hote hain${n ? ` (isme ${n} hain)` : ''}. Ek baar check kariye.`,
    hd: `यूपीआई रेफ़रेंस में आम तौर पर 12 अंक होते हैं${n ? ` (इसमें ${n} हैं)` : ''}। एक बार चेक करिए।`,
  }),
};

/** 6-digit Indian PIN code inside an address, or null. */
export function findPin(address) {
  const m = asciiDigits(address).match(/(?<!\d)([1-9]\d{2})\s?(\d{3})(?!\d)/);
  return m ? m[1] + m[2] : null;
}

/**
 * Check and clean one answer.
 * Returns { ok: true, value } or { ok: false, error: {en, hi, hd} }.
 * Some checks only warn: { ok: true, value, warn: {en, hi, hd} }.
 */
export function checkField(key, input, { today } = {}) {
  if (input == null) return { ok: true, value: input };
  if (typeof input === 'boolean' || typeof input === 'number') return { ok: true, value: input };
  const s = String(input).trim();
  switch (key) {
    case 'cardLast4': {
      const d = spokenDigits(s);
      return d.length === 4 ? { ok: true, value: d } : { ok: false, error: MSG.cardLast4(d.length) };
    }
    case 'mobile': {
      let d = spokenDigits(s);
      if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
      if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
      if (d.length !== 10) return { ok: false, error: MSG.mobile(d.length) };
      if (!/^[6-9]/.test(d)) return { ok: false, error: MSG.mobileStart() };
      return { ok: true, value: d };
    }
    case 'address': {
      const v = numberWordsToDigits(s);
      return findPin(v) ? { ok: true, value: v } : { ok: false, error: MSG.address() };
    }
    case 'name':
      return /\p{L}.*\p{L}/u.test(s) ? { ok: true, value: s } : { ok: false, error: MSG.name() };
    case 'paymentRef': {
      const v = numberWordsToDigits(s);
      const digitsOnly = /^[\d\s]+$/.test(v);
      const d = v.replace(/\s/g, '');
      if (digitsOnly && d.length !== 12) return { ok: true, value: d, warn: MSG.paymentRef(d.length) };
      return { ok: true, value: digitsOnly ? d : v };
    }
    case 'bankComplaintNumber':
      return { ok: true, value: numberWordsToDigits(s) };
    case 'lateFee':
    case 'gst':
    case 'billAmount':
    case 'paidAmount':
    case 'minDue': {
      const n = Number(numberWordsToDigits(s).replace(/[₹,\s]|rs\.?|rupees?|rupaye|रुपये|रुपए/giu, ''));
      return n > 0 ? { ok: true, value: n } : { ok: false, error: MSG.amount() };
    }
    case 'dueDate':
    case 'paymentDate':
    case 'bankComplaintDate':
    case 'bankReplyDate':
      if (today && s > today) return { ok: false, error: MSG.futureDate() };
      return { ok: true, value: s };
    default:
      return { ok: true, value: s };
  }
}

/** Keys whose answers are numbers, so mic text is turned into digits as soon as it arrives. */
export const DIGIT_FIELDS = new Set(['cardLast4', 'mobile']);
