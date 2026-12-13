// Small decisions about the path to the verdict, kept as plain functions so they can be tested.
import { addDays, isISODate, todayISO, fmtDate } from '../../shared/dates.js';
import { UI, QUESTIONS, fillText } from '../config/strings.js';
import { complaintTypeOf } from '../../shared/engine.js';

/** Story screen: one short nudge (not the greeting again) after this long with no answer and no tap. */
export const STORY_NUDGE_MS = 10000;

/** A spoken story is sent on its own after this many seconds, unless the user types, taps the mic or cancels. */
export const AUTO_SEND_SECONDS = 3;

/** Send a spoken story automatically only when it is long enough to be a story, not "haan" or a stray word. */
export function shouldAutoSend(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length >= 4;
}

/**
 * Show the verdict card before any identity question: the complaint type has a rule
 * that judges it, its deciding facts are all known, and the user hasn't seen it yet.
 */
export function verdictFirst(c, ev) {
  return !!(c && ev && !c.verdictSeen && ev.decisiveMissing.length === 0 && ['wrong', 'allowed', 'early'].includes(ev.verdict));
}

/**
 * How the verdict card looks: the same status, pill and colour as the late-fee row
 * on the rule check, so the judge sees one signal ("In your favour", red) throughout.
 */
export function verdictLook(ev) {
  const rule = ev?.results?.find((r) => r.check === 'lateFee' || r.check === 'failedTxn') || null;
  const status = rule?.status || (ev?.verdict === 'wrong' ? 'red' : ev?.verdict === 'allowed' ? 'green' : 'amber');
  return { status, rule };
}

/**
 * The date a case is evaluated on. The demo stays pinned (plus any simulated days).
 * A real case follows the calendar, so its countdown goes down day by day when
 * it is reopened; a simulated jump ahead still wins until the calendar catches up.
 */
export function caseToday(c, now = new Date()) {
  const sim = addDays(c.baseToday, c.simDays || 0);
  if (c.demo) return sim;
  const real = todayISO(now);
  return real > sim ? real : sim;
}

/**
 * One countdown line for a case card: which deadline is next and how many days are left.
 * Returns { key, n, date } for strings.js (cdComplain, cdWait, cdOmb, cdClosed), or null.
 */
export function countdown(ev) {
  if (!ev) return null;
  const tl = ev.timeline;
  if (ev.step === 'complain') return { key: 'cdComplain', n: null, date: null };
  if (ev.step === 'wait') return { key: 'cdWait', n: tl.daysToDeadline, date: tl.deadline, urgent: false };
  if (ev.step === 'ombudsman') return { key: 'cdOmb', n: tl.daysLeft, date: tl.lastDay, urgent: tl.daysLeft <= 7 };
  if (ev.step === 'closed') return { key: 'cdClosed', n: null, date: tl.lastDay };
  return null;
}

/**
 * Show a countdown on a case card only when its dates are real: every detail for the
 * bank letter is in, or the letter is marked sent with a date (the 30 days are running).
 */
export function showCountdown(k, ev) {
  if (!k || !ev || k.stopped || !k.extractedBy) return false;
  const open = ev.missingForBank.filter((x) => !(k.skipped || []).includes(x));
  return open.length === 0 || (k.facts.complainedToBank === true && isISODate(k.facts.bankComplaintDate));
}

/** A spoken answer to a choice question: an option's own words, or its `match` words. */
export function pickOption(q, text) {
  const lower = String(text || '').toLowerCase();
  return (
    q.options.find((o) => [o.en, o.hi, o.hd].some((s) => lower.includes(String(s).toLowerCase()))) ||
    (q.matchOrder || q.options.map((o) => o.value))
      .map((v) => q.options.find((o) => o.value === v))
      .find((o) => o?.match && new RegExp(`(?<![\\p{L}\\p{M}])(${o.match})`, 'iu').test(lower)) ||
    null
  );
}

/**
 * What Arzi says back after an answer, before the next question: "7 नवंबर, ठीक है।" It is spoken only
 * (the mic shows what was heard). Long answers like an address just get "ठीक है।".
 */
export function echoFor(q, value) {
  let en;
  let hd;
  if (q.type === 'bool') [en, hd] = value ? ['Yes', 'हाँ'] : ['No', 'नहीं'];
  else if (q.type === 'choice') {
    const o = q.options.find((x) => x.value === value);
    if (!o) return null;
    [en, hd] = [o.en, o.hd || o.hi];
  } else if (q.type === 'date') [en, hd] = [fmtDate(value, 'enLong', { year: false }), fmtDate(value, 'deva', { year: false })];
  else if (q.type === 'money') [en, hd] = [fillText(UI.rupeesSpoken.en, { n: Math.round(value) }), fillText(UI.rupeesSpoken.hd, { n: Math.round(value) })];
  else if (/^\d+$/.test(String(value))) en = hd = String(value).split('').join(' '); // digit by digit: "4 8 2 1"
  else if (String(value).length <= 40) en = hd = String(value);
  else return { en: 'Noted.', hd: 'ठीक है।' };
  return { en: fillText(UI.echo.en, { value: en }), hd: fillText(UI.echo.hd, { value: hd }) };
}

/** Answers that decide the verdict. Changing one after the verdict was shown shows the verdict again. */
export const DECISIVE_KEYS = new Set(['lateFee', 'dueDate', 'paymentDate', 'paidInFull', 'txnChannel', 'txnAmount', 'moneyBack', 'reversalDate']);

/**
 * The question before this one, for "Previous question" / "peeche". asked is the order questions were
 * answered (or skipped) in; current is the question on screen. Returns null at the first question.
 */
export function previousQuestion(asked, current) {
  const list = asked || [];
  const i = list.indexOf(current);
  if (i > 0) return list[i - 1];
  if (i === 0) return null;
  return list.length ? list[list.length - 1] : null;
}

/** Where the question on screen sits: "Question n / N", counting answered ones and the ones still to come. */
export function questionPosition(asked, queue, current) {
  const list = asked || [];
  const ahead = (queue || []).filter((k) => !list.includes(k));
  const total = list.length + ahead.length;
  const i = list.indexOf(current);
  return { n: i >= 0 ? i + 1 : list.length + 1, total: Math.max(total, 1) };
}

/** The question for a key; account complaints get the bank (not card company) wording, failed transactions their own. */
export function questionFor(key, facts) {
  const ftx = complaintTypeOf(facts).id === 'failed_txn';
  if (ftx && key === 'paymentDate') return QUESTIONS.paymentDateTxn;
  if (ftx && key === 'paymentRef') return QUESTIONS.paymentRefTxn;
  return QUESTIONS[key === 'complainedToBank' && facts.product !== 'credit_card' ? 'complainedToBankAccount' : key];
}
