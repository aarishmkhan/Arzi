// One spoken answer, several empty fields: work out which part belongs where.
// Plain code, no AI, so it behaves the same every time and works without a key.
//
//   "Mera pata 14 Gandhi Nagar Lucknow 226001 hai, aur late fee wapas chahiye"
//     → address: "14 Gandhi Nagar Lucknow 226001", reliefSought: "late fee wapas chahiye"
//
// Fields it can route: address, reliefSought, mobile, name, bankComplaintNumber.
// Anything it can't place goes to the single remaining empty field, if there is one.

import { asciiDigits, numberWordsToDigits, findPin } from './numbers.js';

const RELIEF = /(wapas|vapas|refund|maaf|maf|reverse|waive|return|compensation|muavza|chahiye|chahta|chahti|want|वापस|रिफ़ंड|रिफंड|माफ़|माफ|चाहिए|चाहता|चाहती)/iu;
const ADDR_KW = /(mera\s+pata|my\s+address|pata|address|मेरा\s+पता|पता)\s*(hai|है|is|:)?\s*/iu;
const NAME_KW = /(mera\s+naam|my\s+name\s+is|मेरा\s+नाम)\s+([\p{L}\p{M}]+(?:\s+[\p{L}\p{M}]+)?)/iu;
const JOIN = /^\s*(,|\.|।|aur|and|और|hai|है)\s*/iu;

const tidy = (s) =>
  String(s || '')
    .replace(/^[\s,.।:-]+|[\s,.।:-]+$/gu, '')
    .replace(/\s+(hai|है)$/iu, '')
    .trim();

export function routeDetails(input, keys) {
  const need = new Set(keys);
  const out = {};
  let text = asciiDigits(numberWordsToDigits(String(input || '').trim()));

  // Mobile: a 10-digit Indian number anywhere in the sentence.
  if (need.has('mobile')) {
    const m = text.match(/(?:\+?91[\s-]?)?([6-9]\d{4})\s?(\d{5})(?!\d)/);
    if (m) {
      out.mobile = m[1] + m[2];
      text = (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).trim();
    }
  }

  // Name: "mera naam Kunal Gautam".
  if (need.has('name')) {
    const m = text.match(NAME_KW);
    if (m) {
      out.name = tidy(m[2]);
      text = (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).trim();
    }
  }

  // Address: the stretch that ends with the PIN code, starting after "pata"/"address" if said.
  if (need.has('address') && findPin(text)) {
    const pinRe = /(?<!\d)[1-9]\d{2}\s?\d{3}(?!\d)/;
    const pm = text.match(pinRe);
    const end = pm.index + pm[0].length;
    const before = text.slice(0, pm.index);
    const kw = before.match(new RegExp(ADDR_KW.source, 'giu'));
    let start = 0;
    if (kw) {
      const last = before.lastIndexOf(kw[kw.length - 1]);
      start = last + kw[kw.length - 1].length;
    }
    out.address = tidy(text.slice(start, end));
    const lead = tidy(text.slice(0, kw ? before.lastIndexOf(kw[kw.length - 1]) : start));
    const tail = tidy(text.slice(end).replace(JOIN, ''));
    text = [lead, tail].filter(Boolean).join(' ');
  }

  // What they want from the bank: whatever is left, if it sounds like a request.
  if (need.has('reliefSought') && text && RELIEF.test(text)) {
    out.reliefSought = tidy(text.replace(JOIN, ''));
    text = '';
  }

  // Nothing matched a pattern, and exactly one field is still empty: it's the answer to that.
  const left = [...need].filter((k) => !(k in out));
  if (tidy(text) && left.length === 1 && Object.keys(out).length === 0) out[left[0]] = tidy(text);
  return out;
}
