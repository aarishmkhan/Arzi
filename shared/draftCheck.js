// Checks on an AI-drafted letter, in plain code. The AI may reword and reorder,
// but every date and reference number in its draft must be one Arzi gave it:
// the user's confirmed facts, the deadlines and rules Arzi worked out, and the
// letter as it stood (template, an earlier checked draft, or the user's own edits).
// A typed change request ("make it shorter") is NOT a source: it can't add facts.
// Amounts are checked separately and more strictly (amountsAreKnown in server/routes.js).

import { MONTH_LOOKUP, MONTH_RE } from './parse.js';
import { asciiDigits } from './numbers.js';

const isoParts = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
};

/**
 * Dates written in a text, as { d, m, y|null, text, index, len }. Covers "5 November 2026",
 * "5th Nov", "November 5, 2026", "5 नवंबर", "05/11/2026", "5-11-26" and "2026-11-05".
 * No year is guessed: a date written without one matches on day and month.
 */
export function datesIn(text) {
  const s = asciiDigits(text);
  const out = [];
  // A match overlapping one already found is skipped: in "mai 5 November" ("mai" = "I" in Roman
  // Hindi, also a spelling of May) the date is 5 November, not "mai 5".
  const taken = (m) => out.some((o) => m.index < o.index + o.len && o.index < m.index + m[0].trimEnd().length);
  const add = (m, d, mon, y) => {
    if (taken(m) || !(mon >= 1 && mon <= 12 && d >= 1 && d <= 31)) return;
    if (y != null && y < 100) y += 2000;
    out.push({ d, m: mon, y: y ?? null, text: m[0].trim(), index: m.index, len: m[0].length });
  };
  for (const m of s.matchAll(/(?<![\d])(\d{4})-(\d{2})-(\d{2})(?![\d])/g)) add(m, +m[3], +m[2], +m[1]);
  for (const m of s.matchAll(new RegExp(`(?<![\\d])(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?(${MONTH_RE})(?![\\p{L}\\p{M}])\\.?,?\\s*(\\d{4})?`, 'giu')))
    add(m, +m[1], MONTH_LOOKUP.get(m[2].toLowerCase()), m[3] ? +m[3] : null);
  for (const m of s.matchAll(new RegExp(`(?<![\\p{L}\\p{M}])(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\d])(?:,?\\s*(\\d{4}))?`, 'giu')))
    add(m, +m[2], MONTH_LOOKUP.get(m[1].toLowerCase()), m[3] ? +m[3] : null);
  // Indian order, day first: 05/11/2026, 5-11-26, 5.11.2026 (a year is required, so "23.5" or "1.3" aren't dates).
  for (const m of s.matchAll(/(?<![\d.,/-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?![\d.,/-])/g)) add(m, +m[1], +m[2], +m[3]);
  return out.sort((a, b) => a.index - b.index);
}

const norm = (v) => asciiDigits(String(v ?? '')).toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * Reference-like tokens: anything with 5 or more digits (UPI/UTR numbers, complaint
 * numbers like "DB-CC-2611-48213", mobile numbers, PIN codes), skipping dates and
 * rupee amounts, which are checked on their own.
 */
export function referencesIn(text) {
  let s = asciiDigits(text);
  for (const d of datesIn(s)) s = s.slice(0, d.index) + ' '.repeat(d.len) + s.slice(d.index + d.len);
  s = s.replace(/(?:₹|Rs\.?|INR)\s*[\d,]+(?:\.\d+)?|[\d,]+(?:\.\d+)?\s*(?:rupees?|rupaye|rupaiye|रुपये|रुपए)/giu, (m) => ' '.repeat(m.length));
  const out = [];
  for (const m of s.matchAll(/[A-Za-z0-9](?:[A-Za-z0-9/-]*[A-Za-z0-9])?/g)) {
    if ((m[0].match(/\d/g) || []).length >= 5) out.push(m[0]);
  }
  return out;
}

/** Everything the AI was given, as plain strings (for references) and ISO dates. */
function sources({ facts = {}, evaluation = {}, template = {}, current = '' }) {
  const strings = [];
  const walk = (v) => {
    if (v == null) return;
    if (typeof v === 'string' || typeof v === 'number') strings.push(String(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(facts);
  walk(evaluation);
  walk(template);
  walk(current);
  return strings;
}

/**
 * Dates and reference numbers in a draft that Arzi did not give the AI.
 * @param {string} draft
 * @param {{ facts, evaluation, template, current }} given  what was sent to the AI (minus the instruction)
 * @returns {{ kind: 'date'|'reference'|'card', value: string }[]}  empty when the draft is fine
 */
export function unknownDetails(draft, given) {
  const strings = sources(given);
  const isoDates = strings.map(isoParts).filter(Boolean);
  const writtenDates = strings.flatMap((s) => datesIn(s));
  const knownDates = [...isoDates, ...writtenDates];
  const knownRefs = strings.map(norm).filter((s) => /\d/.test(s));
  const problems = [];

  for (const d of datesIn(draft)) {
    const ok = knownDates.some((k) => k.d === d.d && k.m === d.m && (d.y == null || k.y == null || k.y === d.y));
    if (!ok) problems.push({ kind: 'date', value: d.text });
  }
  for (const r of referencesIn(draft)) {
    const t = norm(r);
    if (!knownRefs.some((k) => k.includes(t) || (t.length > 5 && t.includes(k) && k.length >= 5))) problems.push({ kind: 'reference', value: r });
  }
  // The card's last 4 digits are too short for the reference check, so check them where a letter names the card.
  const last4 = norm(given.facts?.cardLast4);
  for (const m of asciiDigits(draft).matchAll(/ending(?:\s+in)?[:\s]*(?:[X•*]{4}[\s-]*){0,3}(\d{4})(?!\d)/gi)) {
    if (m[1] !== last4) problems.push({ kind: 'card', value: m[1] });
  }
  // Same detail mentioned twice: report it once.
  return problems.filter((p, i) => problems.findIndex((q) => q.kind === p.kind && q.value === p.value) === i);
}
