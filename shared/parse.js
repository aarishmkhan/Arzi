// No-key fact extraction: plain pattern matching over the user's typed (or
// transcribed) story, in English, Hinglish or Hindi. It pre-fills what it can;
// the user confirms or fixes every value on the confirm cards. With an LLM key
// the server's extractor is used instead, and this remains the fallback.

import { addDays, isISODate } from './dates.js';
import { dayWordsToDigits } from './numbers.js';
import { last4 } from './mask.js';

const MONTHS = [
  ['jan', 'january', 'janvari', 'janwari', 'जनवरी'],
  ['feb', 'february', 'farvari', 'farwari', 'फ़रवरी', 'फरवरी'],
  ['mar', 'march', 'maarch', 'मार्च'],
  ['apr', 'april', 'aprail', 'अप्रैल'],
  ['may', 'mai', 'मई'],
  ['jun', 'june', 'joon', 'जून'],
  ['jul', 'july', 'julai', 'जुलाई'],
  ['aug', 'august', 'agast', 'अगस्त'],
  ['sep', 'sept', 'september', 'sitambar', 'सितंबर', 'सितम्बर'],
  ['oct', 'october', 'aktubar', 'october', 'अक्टूबर', 'अक्तूबर'],
  ['nov', 'november', 'navambar', 'navumber', 'नवंबर', 'नवम्बर'],
  ['dec', 'december', 'disambar', 'dicember', 'दिसंबर', 'दिसम्बर'],
];
export const MONTH_LOOKUP = new Map();
MONTHS.forEach((names, i) => names.forEach((n) => MONTH_LOOKUP.set(n, i + 1)));
export const MONTH_RE = [...MONTH_LOOKUP.keys()].sort((a, b) => b.length - a.length).join('|');

const pad = (n) => String(n).padStart(2, '0');

function mkDate(y, m, d) {
  const iso = `${y}-${pad(m)}-${pad(d)}`;
  return isISODate(iso) ? iso : null;
}

/** Without a year, pick the most recent such date not far in the future. */
function inferYear(m, d, today) {
  const y = Number(today.slice(0, 4));
  const iso = mkDate(y, m, d);
  if (!iso) return null;
  return iso > addDays(today, 15) ? mkDate(y - 1, m, d) : iso;
}

const DUE_WORDS = /(due|dues|last date|aakhri|akhri|deadline|statement|ड्यू|आख़िरी|अंतिम)/i;
// "complaint ki thi 10 Nov ko": a date next to these is the bank complaint date, not the due date.
const COMPLAINT_WORDS = /(complaint|complain|shikayat|shikaayat|शिकायत|कंप्लेंट)/i;
const PAY_WORDS = /(paid|pay|payment|bhara|bhar diya|bhari|kiya|kar diya|chukaya|jama|transfer|bheja|पेमेंट|भुगतान|भरा|जमा|चुकाया)/i;

function nearest(text, idx, len, re) {
  const before = text.slice(Math.max(0, idx - 40), idx);
  const after = text.slice(idx + len, idx + len + 40);
  let best = Infinity;
  const b = [...before.matchAll(new RegExp(re.source, 'gi'))].pop();
  if (b) best = before.length - b.index;
  const a = after.match(re);
  // Keywords before a value ("due tha 5 Nov", "fee 1,300") bind more strongly than ones after it.
  if (a) best = Math.min(best, a.index + 1 + 12);
  return best;
}

export function findDates(text, today) {
  const out = [];
  const s = text;
  const push = (m, iso) => iso && out.push({ iso, index: m.index, len: m[0].length });

  // 5 November / 5th Nov / 5 नवंबर (optional year)
  for (const m of s.matchAll(new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?(${MONTH_RE})(?![\\p{L}\\p{M}])\\.?,?\\s*(\\d{4})?`, 'giu'))) {
    const mon = MONTH_LOOKUP.get(m[2].toLowerCase());
    push(m, m[3] ? mkDate(+m[3], mon, +m[1]) : inferYear(mon, +m[1], today));
  }
  // November 5 (optional year)
  for (const m of s.matchAll(new RegExp(`\\b(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b,?\\s*(\\d{4})?`, 'giu'))) {
    if (out.some((o) => m.index >= o.index && m.index < o.index + o.len)) continue;
    const mon = MONTH_LOOKUP.get(m[1].toLowerCase());
    push(m, m[3] ? mkDate(+m[3], mon, +m[2]) : inferYear(mon, +m[2], today));
  }
  // 05/11/2026, 5-11-26, 5.11 (Indian order: day first)
  for (const m of s.matchAll(/(?<![\d,])(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?(?![\d,])/g)) {
    let y = m[3] ? Number(m[3]) : null;
    if (y && y < 100) y += 2000;
    push(m, y ? mkDate(y, +m[2], +m[1]) : inferYear(+m[2], +m[1], today));
  }
  return out.sort((a, b) => a.index - b.index);
}

const CUR = '(?:₹|rs\\.?|inr|rupees?|rupaye|rupaiye|rupay|rupiya|रुपये|रुपए|रुपया)';
const NUM = '(\\d{1,3}(?:,\\d{2,3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)';

function findAmounts(text) {
  const out = [];
  const re = new RegExp(`${CUR}\\s*${NUM}|${NUM}\\s*(?:/-)?\\s*${CUR}`, 'giu');
  for (const m of text.matchAll(re)) {
    const raw = m[1] || m[2];
    out.push({ value: Number(raw.replace(/,/g, '')), index: m.index, len: m[0].length });
  }
  // A bare number right after a fee word: "late fee 1300 lagi", "लेट फ़ीस 1300".
  const feeAfter = new RegExp(`(?:late ?fee|late ?charge|penalty|jurmana|लेट ?फ़ीस|लेट ?फीस|जुर्माना)\\s*(?:of|ki|ka|की|का|:|-)?\\s*(?:rs\\.?|₹|inr)?\\s*${NUM}`, 'giu');
  for (const m of text.matchAll(feeAfter)) {
    const at = m.index + m[0].length - m[1].length;
    if (out.some((o) => at < o.index + o.len && o.index < at + m[1].length)) continue;
    out.push({ value: Number(m[1].replace(/,/g, '')), index: at, len: m[1].length });
  }
  // A bare number right before a fee word, with no ₹ / "rupaye": "1,300 late fee", "500 ka charge".
  const feeRe = new RegExp(`${NUM}\\s*(?:ki |ka |की |का )?(?=late ?fee|late ?charge|fees?\\b|penalty|charge|jurmana|फ़ीस|फीस|लेट फ़ीस|जुर्माना|चार्ज)`, 'giu');
  for (const m of text.matchAll(feeRe)) {
    if (out.some((o) => m.index < o.index + o.len && o.index < m.index + m[0].length)) continue;
    out.push({ value: Number(m[1].replace(/,/g, '')), index: m.index, len: m[0].length });
  }
  return out.sort((a, b) => a.index - b.index);
}

const AMOUNT_KINDS = [
  ['gst', /(?<![\p{L}\p{M}])(gst|tax|टैक्स|जीएसटी)(?![\p{L}\p{M}])/iu],
  ['lateFee', /(late fee|late charge|fee|fees|penalty|charge|jurmana|फ़ीस|फीस|जुर्माना|चार्ज)/i],
  ['minDue', /(minimum|min due|mad|न्यूनतम|मिनिमम)/i],
  ['billAmount', /(bill|statement|outstanding|total due|बिल)/i],
  ['paidAmount', PAY_WORDS],
];

export function matchBank(text, banksDoc) {
  const lower = ` ${text.toLowerCase()} `;
  const banks = banksDoc.banks;
  const exact = banks.filter((b) => b.aliases.some((a) => new RegExp(`(^|[^\\p{L}])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}]|$)`, 'iu').test(lower)));
  if (exact.length !== 1) return { issuer: exact[0]?.name || '', candidates: exact.map((b) => b.name) };
  // Sound-alike codes (HDFC/IDFC): ask the user which one.
  const hit = exact[0];
  const alike = banks.filter((b) => b !== hit && b.code.length === hit.code.length && editDistance(b.code, hit.code) === 1);
  return { issuer: hit.name, candidates: alike.length ? [hit.name, ...alike.map((b) => b.name)] : [] };
}

export function editDistance(a, b) {
  a = a.toLowerCase();
  b = b.toLowerCase();
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/**
 * Extract case facts from a story.
 * @returns {{ facts: object, bankCandidates: string[], notes: string[] }}
 */
export function parseStory(text, today, banksDoc) {
  const t = dayWordsToDigits(String(text || '')); // "das November" → "10 November"
  const facts = {};
  const notes = [];

  if (/(credit ?card|क्रेडिट ?कार्ड|card (ka |ki )?bill|कार्ड|\bcard\b)/i.test(t) && !/debit ?card|डेबिट/i.test(t)) facts.product = 'credit_card';
  // A bank-account problem (no card mentioned): don't ask card questions.
  else if (/(account|a\/c|khata|khate|खाता|खाते|savings|bachat|debit(ed)?|deduct|kat (gaye|gaya|liye)|कट (गए|गया)|\batm\b|loan|लोन|transfer|neft|imps|cheque|passbook|fd\b|\bupi\b|refund|paise|paisa|पैसे|रिफ़ंड|transaction|ट्रांज़ैक्शन)/i.test(t)) facts.product = 'other';
  // What the complaint is about, from its words (an amount may be missing or misheard).
  if (/(late ?fee|late ?charge|late payment (fee|charge)|penalty|jurmana|lait fee|लेट ?फ़ीस|लेट ?फीस|जुर्माना|पेनल्टी)/i.test(t)) facts.complaintKind = 'late_fee';

  // A failed transaction: money left the account but the payment did not go through, or the ATM gave no cash.
  const failed = isFailedTxn(t);
  if (failed) {
    facts.complaintKind = 'failed_txn';
    const ch = txnChannelOf(t);
    if (ch) facts.txnChannel = ch;
    if (ch === 'atm') facts.product = 'other';
  }

  // Dates → due / payment by nearest keyword; fallback earlier=due, later=payment
  const dates = findDates(t, today);
  const unassigned = [];
  let guessed = false; // true if a date was placed by order, not by a nearby "due"/"paid" word
  for (const d of dates) {
    const dDue = nearest(t, d.index, d.len, DUE_WORDS);
    const dPay = nearest(t, d.index, d.len, PAY_WORDS);
    const dCmp = nearest(t, d.index, d.len, COMPLAINT_WORDS);
    if (dCmp < dDue && dCmp <= dPay && !facts.bankComplaintDate) {
      facts.bankComplaintDate = d.iso;
      facts.complainedToBank = true;
      continue;
    }
    if (dDue < dPay && !facts.dueDate) facts.dueDate = d.iso;
    else if (dPay < dDue && !facts.paymentDate) facts.paymentDate = d.iso;
    else unassigned.push(d.iso);
  }
  if (unassigned.length) guessed = true;
  for (const iso of unassigned.sort()) {
    if (!facts.dueDate) facts.dueDate = iso;
    else if (!facts.paymentDate) facts.paymentDate = iso;
  }

  // Amounts → by nearest keyword
  const masked = dates.reduce((s, d) => s.slice(0, d.index) + ' '.repeat(d.len) + s.slice(d.index + d.len), t);
  for (const a of findAmounts(masked)) {
    let best = null;
    let bestDist = 45;
    for (const [kind, re] of AMOUNT_KINDS) {
      const dist = nearest(masked, a.index, a.len, re);
      if (dist < bestDist && facts[kind] == null) {
        best = kind;
        bestDist = dist;
      }
    }
    if (best) facts[best] = a.value;
    else if (facts.billAmount == null) facts.billAmount = a.value;
  }

  // A late-fee story where the "payment" is before the "due date" has them swapped.
  // Only when the dates were placed by guesswork: "paid 3 Nov, due 5 Nov" said plainly is the strongest case, keep it.
  if (guessed && facts.lateFee && facts.dueDate && facts.paymentDate && facts.paymentDate < facts.dueDate) {
    [facts.dueDate, facts.paymentDate] = [facts.paymentDate, facts.dueDate];
  }

  if (failed) {
    // One date and one amount: the day of the transaction and the money debited.
    const firstDate = dates.find((d) => d.iso !== facts.bankComplaintDate);
    if (firstDate) facts.paymentDate = firstDate.iso;
    delete facts.dueDate;
    // No "rupees" word ("3499 ka payment"): the first plain number that isn't a date, a year or a 12-digit reference.
    const bare = [...masked.matchAll(/(?<![\d,.])(\d{1,3}(?:,\d{2,3})+|\d{2,7})(?![\d,])/g)].map((m) => Number(m[1].replace(/,/g, ''))).find((n) => n >= 10 && !(n >= 1900 && n <= 2100));
    const amt = facts.paidAmount ?? facts.billAmount ?? facts.lateFee ?? bare;
    if (amt != null) facts.txnAmount = amt;
    for (const k of ['paidAmount', 'billAmount', 'lateFee', 'gst', 'minDue']) delete facts[k];
    const back = moneyBackOf(t);
    if (back != null) facts.moneyBack = back;
  }

  if (!failed && /(poora|pura|poori|puri|full|entire|total amount|पूरा|पूरी)/i.test(t)) {
    facts.paidInFull = true;
    if (facts.billAmount != null && facts.paidAmount == null) facts.paidAmount = facts.billAmount;
  }
  if (facts.lateFee && facts.gst == null && /(?<![\p{L}\p{M}])(gst|जीएसटी)(?![\p{L}\p{M}])/iu.test(t)) {
    facts.gst = Math.round(facts.lateFee * 0.18);
    notes.push('gst_estimated');
  }

  if (/यूपीआई/.test(t)) facts.paymentMode = 'UPI';
  const mode = t.match(/\b(upi|neft|imps|rtgs|net ?banking|cheque|check|cash|auto-?debit|debit card|gpay|google pay|phonepe|paytm)\b/i);
  if (mode) {
    const m = mode[1].toLowerCase();
    facts.paymentMode = /gpay|google pay|phonepe|paytm|upi/.test(m) ? 'UPI' : m.toUpperCase().replace('NETBANKING', 'Net banking');
  }

  const ref = t.match(/(?:ref(?:erence)?|utr|txn|transaction(?: id)?|rrn)\s*(?:no\.?|number|id)?\s*(?:is|hai|:)?\s*([A-Z0-9]{8,22})/i) || t.match(/(?<!\d)(\d{12})(?!\d)/);
  if (ref) facts.paymentRef = ref[1];

  const l4 = t.match(/(?:ending(?: with)?|last (?:4|four)(?: digits?)?|aakhri (?:4|char) (?:ank|digit)|xx+)\s*(?:is|hai|:)?\s*(\d{4})\b/i);
  if (l4) facts.cardLast4 = last4(l4[1]);

  if (/((complaint|shikayat|शिकायत)\s*(abhi\s*)?(nahi|nahin|not|नहीं))|(not (yet )?complain)|(didn'?t complain)|(no complaint)|(complaint nahi ki)/i.test(t)) facts.complainedToBank = false;
  else if (/((complaint|shikayat|शिकायत)\s*(ki|kiya|kar di|kari|raise|filed|register|lodge|की|किया|कर दी))|(complained)/i.test(t)) facts.complainedToBank = true;

  if (facts.complainedToBank === false) delete facts.bankComplaintDate;

  if (/(court|case chal|अदालत|कोर्ट)/i.test(t)) facts.inCourt = true;
  if (/(police|पुलिस).{0,30}(order|aadesh|आदेश)|(court|कोर्ट).{0,20}(order|aadesh|आदेश)/i.test(t)) facts.courtOrPoliceOrder = true;

  const bank = banksDoc ? matchBank(t, banksDoc) : { issuer: '', candidates: [] };
  if (bank.issuer) facts.issuer = bank.issuer;

  return { facts, bankCandidates: bank.candidates, notes };
}

// Failed transactions (RBI TAT circular, 20 Sep 2019). Plain word lists in English, Roman and Devanagari Hindi.
const FAILED = /(fail|failed|फ़ेल|फेल|declin|nahi (pahunch|pahuch|gaye|gaya|mila|mile|aaye|aaya|nikla|nikle)|nahin (pahunch|mila|aaye|nikla)|नहीं (पहुँच|पहुंच|मिल|आए|आया|निकल)|not (received|credited|reached|dispensed?|given|come out)|did ?n[o']?t (dispense|give|reach|get|come)|no cash|cash (nahi|not|नहीं)|pending|atak|अटक|stuck|deducted but|debited but|kat (gaye|gaya|liye) (par|lekin|magar)|कट (गए|गया) (पर|लेकिन|मगर))/i;
const DEBITED = /(kat|kata|kate|कट|कटे|deduct|debit|gaye|gaya|nikal|transfer|bheje|bheja|भेजे|भेजा|paid|pay|payment|पेमेंट|atm|एटीएम)/i;

export function isFailedTxn(t) {
  if (/(late ?fee|late ?charge|लेट ?फ़ीस|लेट ?फीस)/i.test(t)) return false;
  return FAILED.test(t) && DEBITED.test(t) && /(upi|यूपीआई|imps|atm|एटीएम|card|कार्ड|gpay|google pay|phonepe|paytm|bhim|account|खाते|खाता|paise|पैसे|rupaye|रुपये|₹)/i.test(t);
}

/** Which Annex row: ATM, IMPS, a shop or online card payment, a UPI payment to a shop, or a UPI transfer. */
export function txnChannelOf(t) {
  if (/(\batm\b|एटीएम|micro ?atm|cash (nahi|not|नहीं) (nikla|nikle|aaya|came|dispensed|निकला))/i.test(t)) return 'atm';
  if (/\bimps\b/i.test(t)) return 'imps';
  const upi = /(\bupi\b|यूपीआई|gpay|google pay|phonepe|paytm|bhim|qr)/i.test(t);
  const shop = /(shop|dukaan|dukan|दुकान|merchant|मर्चेंट|store|petrol|pump|qr|scan|restaurant|hotel|kirana)/i.test(t);
  const card = /(card|कार्ड)/i.test(t);
  const online = /(online|ऑनलाइन|website|वेबसाइट|amazon|flipkart|e-?commerce|app se (order|kharid)|booking|irctc)/i.test(t);
  if (upi) return shop ? 'upi_merchant' : 'upi_transfer';
  if (card) return online ? 'card_online' : shop || /(swipe|स्वाइप|machine|मशीन|\bpos\b|tap)/i.test(t) ? 'card_pos' : null;
  return null;
}

/** "wapas nahi aaye" / "not refunded" → false; "wapas aa gaye" / "refunded" → true; otherwise unknown. */
export function moneyBackOf(t) {
  if (/((wapas|vapas|वापस|refund|रिफ़ंड|reverse|रिवर्स)\s*(abhi tak\s*|bhi\s*)?(nahi|nahin|नहीं|not))|(not (yet )?(been )?(refunded|reversed|returned|credited back|come back))|(no (refund|reversal))|(abhi tak nahi aaye)|(अभी तक नहीं आए)/i.test(t)) return false;
  if (/((wapas|vapas|वापस)\s*(aa gaye|aa gaya|aaye|mil gaye|आ गए|आए|मिल गए))|(refunded|reversed|came back|got (it|the money) back)/i.test(t)) return true;
  return null;
}
