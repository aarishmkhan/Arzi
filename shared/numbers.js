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
  const key = (p) => p.toLowerCase().replace(/[.,]/g, '');
  const isNum = (p) => key(p) in WORDS || /^\d+[.,]?$/.test(p);
  if (!parts.some((p) => key(p) in WORDS)) return raw;
  // Only words inside a run of 2+ number words/digits are numbers ("two six one one", "nau 8 7").
  // A lone "do" / "oh" / "sat" is an ordinary word ("please do refund").
  const mapped = parts.map((p, i) => {
    if (!(key(p) in WORDS)) return p;
    const inRun = (i > 0 && isNum(parts[i - 1])) || (i < parts.length - 1 && isNum(parts[i + 1]));
    return inRun ? String(WORDS[key(p)]) + (/[.,]$/.test(p) ? p.slice(-1) : '') : p;
  });
  return mapped.join(' ').replace(/(\d)\s+(?=\d)/g, '$1');
}

// Bigger spoken numbers, for amounts ("terah sau", "ek hazaar teen sau", "पाँच सौ",
// "one thousand three hundred") and dates ("das November", "fifth of November").
const TENS_AND_TEENS = {
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  das: 10, gyarah: 11, gyaarah: 11, barah: 12, baarah: 12, terah: 13, chaudah: 14, chodah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, athara: 18, unnis: 19, unees: 19,
  bees: 20, ikkis: 21, ikkees: 21, bais: 22, baees: 22, teis: 23, tees: 30, chaubis: 24, chaubees: 24, pachchis: 25, pachees: 25, chhabbis: 26, chhabbees: 26,
  sattais: 27, sattaees: 27, atthais: 28, atthaees: 28, untis: 29, unatees: 29, ikattis: 31, iktees: 31, chalis: 40, chaalis: 40, pachas: 50, pachaas: 50, sattar: 70, assi: 80, nabbe: 90,
  'दस': 10, 'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15, 'पन्द्रह': 15, 'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19,
  'बीस': 20, 'इक्कीस': 21, 'बाईस': 22, 'तेईस': 23, 'चौबीस': 24, 'पच्चीस': 25, 'छब्बीस': 26, 'सत्ताईस': 27, 'अट्ठाईस': 28, 'उनतीस': 29, 'तीस': 30, 'इकतीस': 31,
  'चालीस': 40, 'पचास': 50, 'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90,
};
const SCALE = { hundred: 100, sau: 100, 'सौ': 100, thousand: 1000, hazaar: 1000, hazar: 1000, hajar: 1000, 'हज़ार': 1000, 'हजार': 1000, lakh: 100000, lac: 100000, 'लाख': 100000 };
const ORDINAL = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12,
  thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30,
};
const small = (w) => (w in WORDS ? WORDS[w] : w in TENS_AND_TEENS ? TENS_AND_TEENS[w] : null);

/**
 * A spoken amount as a number: "terah sau" → 1300, "ek hazaar teen sau" → 1300,
 * "1 hazaar 300" → 1300, "पाँच सौ" → 500, "one thousand three hundred" → 1300.
 * Digit-by-digit ("ek teen shunya shunya") is read as digits → 1300. Returns null if no number.
 */
export function spokenAmount(input) {
  const toks = asciiDigits(input).toLowerCase().replace(/[₹,]/g, '').split(/[\s-]+/u).filter(Boolean);
  const vals = toks.map((w) => (/^\d+$/.test(w) ? Number(w) : small(w))).filter((v) => v != null);
  const scales = toks.filter((w) => w in SCALE);
  if (!vals.length && !scales.length) return null;
  if (!scales.length && vals.length > 1 && vals.every((v) => v < 10)) return Number(vals.join(''));
  let total = 0;
  let cur = 0;
  for (const w of toks) {
    if (/^\d+$/.test(w)) cur += Number(w);
    else if (small(w) != null) cur += small(w);
    else if (w in SCALE) {
      if (SCALE[w] === 100) cur = (cur || 1) * 100;
      else {
        total += (cur || 1) * SCALE[w];
        cur = 0;
      }
    }
  }
  return total + cur || null;
}

/** "das November" / "fifth of November" / "पंद्रह नवंबर" → "10 November" etc., so the date reader finds it. */
export function dayWordsToDigits(input) {
  const MONTH = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर)/iu;
  const parts = String(input || '').split(/(\s+)/u);
  const words = parts.filter((p) => !/^\s+$/.test(p));
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i].toLowerCase().replace(/[.,]/g, '');
    let n = w in ORDINAL ? ORDINAL[w] : small(w);
    // "twenty fifth" / "twenty five"
    if (n != null && n >= 20 && n % 10 === 0 && i + 1 < words.length) {
      const nx = words[i + 1].toLowerCase().replace(/[.,]/g, '');
      const add = nx in ORDINAL ? ORDINAL[nx] : WORDS[nx];
      if (add != null && add < 10) {
        n += add;
        i++;
      }
    }
    let j = i + 1;
    if (words[j] && /^(of|ko|tareekh|tarikh|तारीख़|तारीख)$/i.test(words[j]) && words[j + 1] && MONTH.test(words[j + 1])) j++;
    if (n != null && n >= 1 && n <= 31 && words[j] && MONTH.test(words[j])) {
      out.push(String(n));
      i = j - 1; // drop a connector like "of" / "tareekh"; the month comes next
    } else out.push(words[i]);
  }
  return out.join(' ');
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
/**
 * Speech-to-text ends sentences with a full stop (or a Hindi danda): "Rahul Sharma." / "HDFC Bank।".
 * Short answers (a name, a bank, an address, a number) should not keep it. Sentence answers keep theirs.
 */
export function trimEndPunct(text) {
  return String(text ?? '').replace(/[\s.।॥!?,;:]+$/u, '');
}
const SENTENCE_FIELDS = new Set(['reliefSought', 'storySummary']);

export function checkField(key, input, { today } = {}) {
  if (input == null) return { ok: true, value: input };
  if (typeof input === 'boolean' || typeof input === 'number') return { ok: true, value: input };
  const raw = String(input).trim();
  const s = SENTENCE_FIELDS.has(key) ? raw : trimEndPunct(raw);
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
    case 'txnAmount':
    case 'minDue': {
      const cleaned = s.replace(/rs\.?|rupees?|rupaye|rupaiye|रुपये|रुपए|inr/giu, ' ');
      const plain = Number(cleaned.replace(/[₹,\s]/g, ''));
      const n = plain > 0 ? plain : spokenAmount(cleaned);
      return n > 0 ? { ok: true, value: n } : { ok: false, error: MSG.amount() };
    }
    case 'dueDate':
    case 'paymentDate':
    case 'bankComplaintDate':
    case 'bankReplyDate':
    case 'reversalDate':
      if (today && s > today) return { ok: false, error: MSG.futureDate() };
      return { ok: true, value: s };
    default:
      return { ok: true, value: s };
  }
}

/** What the mobile box keeps while typing: digits only, at most 10 (+91 / 0 prefix dropped). */
export function typedMobile(v) {
  let d = asciiDigits(v).replace(/\D/g, '');
  if (d.length > 10 && d.startsWith('91')) d = d.slice(2);
  if (d.length > 10 && d.startsWith('0')) d = d.slice(1);
  return d.slice(0, 10);
}

/** Keys whose answers are numbers, so mic text is turned into digits as soon as it arrives. */
export const DIGIT_FIELDS = new Set(['cardLast4', 'mobile']);
