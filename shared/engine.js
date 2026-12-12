// Arzi rules engine. Plain, deterministic code: given the confirmed facts, the
// rulebook (rules.json) and today's date, it decides which rules are in force,
// whether each passes, the deadlines, and today's step. No AI involved.

import { addDays, diffDays, fmtDate, inEffect, isISODate, maxDate } from './dates.js';

export const DEFAULT_WAIT_DAYS = 30;

export function money(n) {
  if (n == null || n === '' || Number.isNaN(Number(n))) return '—';
  return '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

/** Replace {placeholders} in a template. */
export function fill(tpl, vars) {
  if (!tpl) return '';
  return tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null || vars[k] === '' || vars[k] === false ? '—' : String(vars[k])));
}

const STYLE = { en: 'en', hi: 'hi', hi_deva: 'deva' };
const labelLang = (lang) => (lang === 'en' ? 'en' : lang === 'hi_deva' ? 'hd' : 'hi');

/** Field labels used in "still needed" lists. */
export const FIELD_LABELS = {
  issuer: { en: 'bank / card company', hi: 'bank / card company', hd: 'बैंक / कार्ड कंपनी' },
  cardLast4: { en: 'last 4 digits of card', hi: 'card ke aakhri 4 ank', hd: 'कार्ड के आख़िरी 4 अंक' },
  dueDate: { en: 'due date', hi: 'due date', hd: 'ड्यू डेट' },
  paymentDate: { en: 'payment date', hi: 'payment ki tareekh', hd: 'पेमेंट की तारीख़' },
  lateFee: { en: 'late fee amount', hi: 'late fee ki rakam', hd: 'लेट फ़ीस की रक़म' },
  paymentRef: { en: 'payment reference (UPI/UTR)', hi: 'payment reference (UPI/UTR)', hd: 'पेमेंट रेफ़रेंस (UPI/UTR)' },
  paidInFull: { en: 'whether you paid at least the minimum due', hi: 'minimum due bhara ya nahi', hd: 'मिनिमम ड्यू भरा या नहीं' },
  complainedToBank: { en: 'whether you complained to the bank', hi: 'bank ko complaint ki ya nahi', hd: 'बैंक को कंप्लेंट की या नहीं' },
  name: { en: 'Your name', hi: 'Aapka naam', hd: 'आपका नाम' },
  mobile: { en: 'Mobile number', hi: 'Mobile number', hd: 'मोबाइल नंबर' },
  address: { en: 'Address (with PIN code)', hi: 'Pata (PIN code ke saath)', hd: 'पता (पिन कोड के साथ)' },
  bankComplaintNumber: { en: "Bank's complaint number", hi: 'Bank ka complaint number', hd: 'बैंक का कंप्लेंट नंबर' },
  bankComplaintDate: { en: 'Bank complaint date', hi: 'Bank ko complaint ki tareekh', hd: 'बैंक को कंप्लेंट की तारीख़' },
  bankReply: { en: "the bank's reply", hi: 'bank ka jawab', hd: 'बैंक का जवाब' },
  reliefSought: { en: 'What you want the bank to do', hi: 'Aap bank se kya chahte hain', hd: 'आप बैंक से क्या चाहते हैं' },
  txnChannel: { en: 'type of payment', hi: 'payment ka prakaar', hd: 'पेमेंट का प्रकार' },
  txnAmount: { en: 'amount debited', hi: 'kati hui rakam', hd: 'कटी हुई रक़म' },
  moneyBack: { en: 'whether the money came back', hi: 'paise wapas aaye ya nahi', hd: 'पैसे वापस आए या नहीं' },
  reversalDate: { en: 'date the money came back', hi: 'paise wapas aane ki tareekh', hd: 'पैसे वापस आने की तारीख़' },
};

/** Failed transactions: which payment channel, as in the RBI circular's Annex rows. */
export const TXN_CHANNELS = ['upi_transfer', 'upi_merchant', 'atm', 'card_pos', 'card_online', 'imps'];

const blank = (v) => v == null || v === '' || (typeof v === 'number' && Number.isNaN(v));

/**
 * Complaint types. Each type says which facts DECIDE whether there is a
 * rule-based case ("decisive"), and how to read the rule results into a
 * verdict. Arzi asks the decisive facts first, shows the verdict, and only
 * then asks for the details the letter and the process need.
 *
 * To add a type (e.g. failed UPI refund, unauthorised transaction): add its
 * dated rules to rules.json, its checks to evaluate(), and an entry here.
 *
 * verdict():
 *   'wrong'      the rules say the bank should not have done this (a case)
 *   'allowed'    the rules allow what the bank did (no rule-based case)
 *   'unknown'    a decisive fact is still missing
 *   'unassessed' Arzi has no specific rule for this kind of problem; only the
 *                general process (bank first, then the Ombudsman) applies
 */
export const COMPLAINT_TYPES = [
  {
    id: 'cc_late_fee',
    label: { en: 'Credit card late fee', hi: 'Credit card late fee', hd: 'क्रेडिट कार्ड लेट फ़ीस' },
    applies: (f) => f.product === 'credit_card' && (Number(f.lateFee) > 0 || f.complaintKind === 'late_fee'),
    decisive: (f) => {
      const need = [];
      if (!(Number(f.lateFee) > 0)) need.push('lateFee');
      if (blank(f.dueDate)) need.push('dueDate');
      if (blank(f.paymentDate)) need.push('paymentDate');
      if (f.paidInFull == null && (blank(f.paidAmount) || blank(f.minDue))) need.push('paidInFull');
      return need;
    },
    verdict: (results) => {
      const r = results.find((x) => x.check === 'lateFee');
      if (!r || r.status === 'amber') return 'unknown';
      return r.status === 'red' ? 'wrong' : 'allowed';
    },
  },
  {
    // RBI TAT circular (20 Sep 2019): a failed transaction must be reversed within T + 1 or T + 5 days,
    // and the bank pays ₹100 for every day of delay after that.
    id: 'failed_txn',
    label: { en: 'Failed UPI, card or ATM transaction', hi: 'UPI, card ya ATM transaction fail', hd: 'UPI, कार्ड या एटीएम ट्रांज़ैक्शन फ़ेल' },
    applies: (f) => f.complaintKind === 'failed_txn' || TXN_CHANNELS.includes(f.txnChannel),
    decisive: (f) => {
      const need = [];
      if (!TXN_CHANNELS.includes(f.txnChannel)) need.push('txnChannel');
      if (blank(f.paymentDate)) need.push('paymentDate');
      if (!(Number(f.txnAmount) > 0)) need.push('txnAmount');
      if (f.moneyBack == null) need.push('moneyBack');
      else if (f.moneyBack === true && blank(f.reversalDate)) need.push('reversalDate');
      return need;
    },
    verdict: (results) => {
      const r = results.find((x) => x.check === 'failedTxn');
      if (!r) return 'unassessed';
      return r.status === 'red' ? 'wrong' : r.status === 'green' ? 'allowed' : r.status === 'amber' && r.outcome === 'amber' ? 'early' : 'unknown';
    },
  },
  {
    id: 'general',
    label: { en: 'Other bank or card complaint', hi: 'Bank ya card ki koi aur shikayat', hd: 'बैंक या कार्ड की कोई और शिकायत' },
    applies: () => true,
    decisive: () => [],
    verdict: () => 'unassessed',
  },
];

/**
 * The failed-transaction check, in plain code. T = the transaction date; the bank must
 * reverse by T + tatDays; after that it owes comp_per_day for each day, until the money
 * comes back (or until today, if it hasn't).
 */
export function failedTxnFacts(f, rule, today) {
  if (!rule || !isISODate(f.paymentDate)) return { known: false };
  const due = addDays(f.paymentDate, rule.tat_days);
  const back = f.moneyBack === true && isISODate(f.reversalDate) ? f.reversalDate : null;
  if (f.moneyBack == null || (f.moneyBack === true && !back)) return { known: false, due };
  const end = back || today;
  const late = Math.max(0, diffDays(due, end));
  const perDay = rule.comp_per_day;
  return { known: true, due, back, late, perDay, compensation: late * perDay, tatDays: rule.tat_days };
}

export function complaintTypeOf(f) {
  return COMPLAINT_TYPES.find((t) => t.applies(f));
}

/**
 * Fields Arzi still needs, asked one at a time, in this order:
 *   1. facts that decide the case (from the complaint type)
 *   2. the complaint process (complained to the bank? when? number? reply?)
 *   3. details for the letter (bank, card, payment reference, name, mobile)
 */
export function missingForBank(f) {
  const need = [...complaintTypeOf(f).decisive(f)];
  if (f.complainedToBank == null) need.push('complainedToBank');
  if (f.complainedToBank === true) {
    if (blank(f.bankComplaintDate)) need.push('bankComplaintDate');
    if (blank(f.bankComplaintNumber)) need.push('bankComplaintNumber');
    if (blank(f.bankReply)) need.push('bankReply');
  }
  if (blank(f.issuer)) need.push('issuer');
  if (f.product === 'credit_card' && blank(f.cardLast4)) need.push('cardLast4');
  if (blank(f.paymentRef) && !blank(f.paymentDate)) need.push('paymentRef');
  // A late-fee case gets a default request ("reverse the fee"); other complaints must say what they want.
  if (complaintTypeOf(f).id === 'general' && blank(f.reliefSought)) need.push('reliefSought');
  if (blank(f.name)) need.push('name');
  if (blank(f.mobile)) need.push('mobile');
  return need;
}

/** Fields the Ombudsman complaint needs (IOS 2026, required details). */
export function missingForOmbudsman(f) {
  const need = [];
  for (const k of ['name', 'mobile', 'address']) if (blank(f[k])) need.push(k);
  if (f.complainedToBank) {
    if (blank(f.bankComplaintNumber)) need.push('bankComplaintNumber');
    if (blank(f.bankComplaintDate)) need.push('bankComplaintDate');
  } else {
    need.push('bankComplaintNumber', 'bankComplaintDate');
  }
  if (blank(f.reliefSought)) need.push('reliefSought');
  return need;
}

function nonMaintainableReason(f) {
  if (f.inCourt) return { en: 'the matter is already in a court or another forum', hi: 'maamla pehle se court ya kisi aur forum mein hai', hd: 'मामला पहले से कोर्ट या किसी और फ़ोरम में है' };
  if (f.courtOrPoliceOrder) return { en: 'the bank acted on a court or police order', hi: 'bank ne court ya police ke order par kaam kiya', hd: 'बैंक ने कोर्ट या पुलिस के ऑर्डर पर काम किया' };
  if (f.outsidePurview) return { en: "it is outside RBI's purview", hi: 'yeh RBI ke daayre se bahar hai', hd: 'यह RBI के दायरे से बाहर है' };
  return null;
}

/** Pick the rule in force for a check on a given date. */
function ruleFor(rules, check, onDate) {
  return rules.find((r) => r.check === check && inEffect(onDate, r.effective_from, r.effective_to)) || null;
}

/**
 * Compute deadlines.
 *  complaintDate: actual (if complained) or planned = today
 *  deadline:      complaintDate + 30 days (bank must reply)
 *  from:          deadline + 1, or the date of an unsatisfactory reply
 *  lastDay:       later of (deadline, last reply) + window (90 days under the 2026 scheme)
 */
export function computeTimeline(f, today, windowDays = 90, waitDays = DEFAULT_WAIT_DAYS) {
  const complained = f.complainedToBank === true;
  const complaintDate = complained && isISODate(f.bankComplaintDate) ? f.bankComplaintDate : today;
  const deadline = addDays(complaintDate, waitDays);
  const replyDate = isISODate(f.bankReplyDate) ? f.bankReplyDate : null;
  const unsatisfied = complained && f.bankReply === 'unsatisfactory' && replyDate;
  const from = unsatisfied ? maxDate(replyDate, complaintDate) : addDays(deadline, 1);
  const lastDay = addDays(maxDate(deadline, replyDate), windowDays);
  return {
    complained,
    planned: !complained,
    complaintDate,
    deadline,
    from,
    lastDay,
    windowDays,
    waitDays,
    daysToDeadline: diffDays(today, deadline),
    daysLeft: diffDays(today, lastDay),
  };
}

function lateFeeFacts(f) {
  if (!(Number(f.lateFee) > 0)) return { applicable: false };
  if (!isISODate(f.dueDate) || !isISODate(f.paymentDate)) return { applicable: true, known: false };
  let paidEnough = null;
  if (f.paidInFull === true) paidEnough = true;
  else if (!blank(f.paidAmount) && !blank(f.minDue)) paidEnough = Number(f.paidAmount) >= Number(f.minDue);
  else if (f.paidInFull === false) paidEnough = null;
  const daysLate = Math.max(0, diffDays(f.dueDate, f.paymentDate));
  return { applicable: true, known: paidEnough !== null, paidEnough, daysLate };
}

/**
 * Evaluate the whole case.
 * @param {object} f      confirmed facts
 * @param {object} book   parsed rules.json
 * @param {string} today  ISO date the user acts on (demo pins this; Simulate adds days)
 */
export function evaluate(f, book, today) {
  const rules = book.rules;
  const type = complaintTypeOf(f);
  const isFailedTxn = type.id === 'failed_txn';
  // The date that decides which version of a rule applies: the due date of a card bill, the day of a failed transaction.
  const eventDate = isFailedTxn ? (isISODate(f.paymentDate) ? f.paymentDate : today) : isISODate(f.dueDate) ? f.dueDate : today;
  const issuer = f.issuer || 'the card issuer';

  const windowRule = ruleFor(rules, 'ombudsmanWindow', today);
  const windowDays = windowRule?.window_days || 90;
  const t = computeTimeline(f, today, windowDays);
  const reason = nonMaintainableReason(f);
  let missingOmb = missingForOmbudsman(f);
  const lf = lateFeeFacts(f);
  const feeTotal = (Number(f.lateFee) || 0) + (Number(f.gst) || 0);
  const txnRule = isFailedTxn ? rules.find((r) => r.check === 'failedTxn' && r.channel === f.txnChannel && inEffect(eventDate, r.effective_from, r.effective_to)) : null;
  const ft = failedTxnFacts(f, txnRule, today);
  // A failed transaction's request comes from the rule (money back + ₹100 a day), written live into each letter.
  if (ft.known) missingOmb = missingOmb.filter((k) => k !== 'reliefSought');

  const base = {
    issuer,
    fee: money(f.lateFee),
    gst: money(f.gst),
    feeTotal: money(feeTotal),
    paid: money(f.paidAmount),
    daysLate: lf.daysLate,
    daysToDeadline: t.daysToDeadline,
    daysLeft: t.daysLeft,
  };
  const varsFor = (lang) => {
    const s = STYLE[lang];
    return {
      ...base,
      issuer: f.issuer || (lang === 'en' ? 'the card issuer' : lang === 'hi_deva' ? 'कार्ड कंपनी' : 'card company'),
      dueDate: fmtDate(f.dueDate, s),
      payDate: fmtDate(f.paymentDate, s),
      complaintDate: fmtDate(t.complaintDate, s),
      deadline: fmtDate(t.deadline, s),
      from: fmtDate(t.from, s),
      lastDay: fmtDate(t.lastDay, s),
      missing: missingOmb.map((k) => FIELD_LABELS[k]?.[labelLang(lang)] || k).join(', '),
      reason: reason ? reason[labelLang(lang)] : '',
      amount: money(f.txnAmount),
      ftDue: ft.due ? fmtDate(ft.due, s) : '—',
      ftBack: ft.back ? fmtDate(ft.back, s) : '—',
      ftLate: ft.late ?? '—',
      ftComp: ft.known ? money(ft.compensation) : '—',
      tat: txnRule ? `T + ${txnRule.tat_days} ${lang === 'en' ? (txnRule.tat_days === 1 ? 'day' : 'days') : lang === 'hi_deva' ? 'दिन' : 'din'}` : '—',
    };
  };

  const results = [];
  const superseded = [];
  const seen = new Set();

  for (const rule of rules) {
    if (rule.scope === 'credit_card' && f.product !== 'credit_card') continue;
    if (rule.scope === 'failed_txn' && (!isFailedTxn || rule.channel !== f.txnChannel)) continue;
    const onDate = rule.applies_on === 'event' ? eventDate : today;
    if (!inEffect(onDate, rule.effective_from, rule.effective_to)) {
      superseded.push({ rule, onDate });
      continue;
    }
    if (seen.has(rule.check)) continue; // one rule per check in force
    seen.add(rule.check);

    let status = null;
    switch (rule.check) {
      case 'lateFee':
        if (!lf.applicable) continue;
        if (!lf.known) status = 'amber';
        else if (!lf.paidEnough) status = 'green';
        else status = lf.daysLate <= 3 ? 'red' : 'green';
        break;
      case 'minimumDue':
        if (!lf.applicable) continue;
        status = lf.paidEnough === true ? 'green' : lf.paidEnough === false ? 'red' : 'amber';
        break;
      case 'failedTxn':
        if (!ft.known) status = 'amber';
        else if (ft.late > 0) status = 'red';
        else status = ft.back ? 'green' : 'amber';
        break;
      case 'bankFirst':
        status = t.complained ? 'green' : 'amber';
        break;
      case 'bankWait':
      case 'issuerResponse':
        status = !t.complained ? 'grey' : today >= t.from ? 'green' : 'amber';
        break;
      case 'ombudsmanWindow':
        status = !t.complained || today < t.from ? 'grey' : today <= t.lastDay ? 'green' : 'red';
        break;
      case 'requiredDetails':
        status = missingOmb.length ? 'amber' : 'green';
        break;
      case 'maintainable':
        status = reason ? 'red' : 'green';
        break;
      default:
        continue;
    }
    // A "you paid at least the minimum" answer gives no rupee amount to quote.
    let outKey = rule.check === 'minimumDue' && status === 'green' && blank(f.paidAmount) && rule.outcomes?.green_noamount ? 'green_noamount' : status;
    // Failed transaction: "not late yet" and "facts missing" are both amber; money back late is its own message.
    if (rule.check === 'failedTxn') outKey = !ft.known ? 'need' : status === 'red' && ft.back ? 'red_back' : status;
    const outcomes = typeof rule.outcomes === 'string' ? book.outcome_sets?.[rule.outcomes] : rule.outcomes;
    const out = outcomes?.[outKey] || {};
    results.push({
      id: rule.id,
      check: rule.check,
      status,
      title: { ...rule.title, hd: rule.title.hd || rule.title.hi },
      text: { ...rule.text, hd: rule.text.hi_deva || rule.text.hi },
      para: rule.para,
      source: book.sources[rule.source],
      effective_from: rule.effective_from,
      effective_to: rule.effective_to,
      outcome: outKey,
      message: (() => {
        const hiDeva = fill(out.hi_deva, varsFor('hi_deva'));
        return { en: fill(out.en, varsFor('en')), hi: fill(out.hi, varsFor('hi')), hi_deva: hiDeva, hd: hiDeva };
      })(),
    });
  }

  // Today's step.
  let step;
  if (reason) step = 'blocked';
  else if (f.bankReply === 'resolved') step = 'resolved';
  else if (!t.complained) step = 'complain';
  else if (today < t.from) step = 'wait';
  else if (today <= t.lastDay) step = 'ombudsman';
  else step = 'closed';

  const lateFeeWrong = results.some((r) => r.check === 'lateFee' && r.status === 'red');
  // Early verdict, from the user's side (see COMPLAINT_TYPES).
  const decisiveMissing = type.decisive(f);
  const verdict = decisiveMissing.length ? 'unknown' : type.verdict(results);

  return {
    today,
    timeline: t,
    results,
    superseded,
    step,
    lateFeeWrong,
    complaintType: type.id,
    decisiveMissing,
    verdict,
    daysLate: lf.daysLate,
    paidEnough: lf.paidEnough,
    feeTotal,
    failedTxn: isFailedTxn ? { ...ft, channel: f.txnChannel, ruleId: txnRule?.id || null } : null,
    missingForBank: missingForBank(f),
    missingForOmbudsman: missingOmb,
    nonMaintainable: reason,
  };
}
