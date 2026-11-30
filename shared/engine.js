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
  return tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? vars[k] === 0 ? String(vars[k]) : '—'));
}

const STYLE = { en: 'en', hi: 'hi', hi_deva: 'deva' };

/** Field labels used in "still needed" lists. */
export const FIELD_LABELS = {
  issuer: { en: 'bank / card company', hi: 'bank / card company' },
  cardLast4: { en: 'last 4 digits of card', hi: 'card ke aakhri 4 ank' },
  dueDate: { en: 'due date', hi: 'due date' },
  paymentDate: { en: 'payment date', hi: 'payment ki date' },
  lateFee: { en: 'late fee amount', hi: 'late fee ki rakam' },
  paymentRef: { en: 'payment reference (UPI/UTR)', hi: 'payment reference (UPI/UTR)' },
  paidInFull: { en: 'whether you paid at least the minimum due', hi: 'minimum due bhara ya nahi' },
  complainedToBank: { en: 'whether you complained to the bank', hi: 'bank ko complaint ki ya nahi' },
  name: { en: 'Your name', hi: 'Aapka naam' },
  mobile: { en: 'Mobile number', hi: 'Mobile number' },
  address: { en: 'Address (with PIN code)', hi: 'Pata (PIN code ke saath)' },
  bankComplaintNumber: { en: "Bank's complaint number", hi: 'Bank ka complaint number' },
  bankComplaintDate: { en: 'Bank complaint date', hi: 'Bank complaint ki date' },
  bankReply: { en: "the bank's reply", hi: 'bank ka jawab' },
  reliefSought: { en: 'Relief you want', hi: 'Aap kya chahte hain' },
};

const blank = (v) => v == null || v === '' || (typeof v === 'number' && Number.isNaN(v));

/** Fields Arzi still needs before it can write the complaint to the bank (asked one at a time). */
export function missingForBank(f) {
  const need = [];
  if (f.complainedToBank == null) need.push('complainedToBank');
  if (f.complainedToBank === true) {
    if (blank(f.bankComplaintDate)) need.push('bankComplaintDate');
    if (blank(f.bankComplaintNumber)) need.push('bankComplaintNumber');
    if (blank(f.bankReply)) need.push('bankReply');
  }
  if (blank(f.issuer)) need.push('issuer');
  if (f.product === 'credit_card' && blank(f.cardLast4)) need.push('cardLast4');
  if (f.lateFee > 0) {
    if (blank(f.dueDate)) need.push('dueDate');
    if (blank(f.paymentDate)) need.push('paymentDate');
    if (f.paidInFull == null && (blank(f.paidAmount) || blank(f.minDue))) need.push('paidInFull');
  }
  if (blank(f.paymentRef) && !blank(f.paymentDate)) need.push('paymentRef');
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
  if (f.inCourt) return { en: 'the matter is already in a court or another forum', hi: 'maamla pehle se court ya kisi aur forum mein hai' };
  if (f.courtOrPoliceOrder) return { en: 'the bank acted on a court or police order', hi: 'bank ne court ya police ke order par kaam kiya' };
  if (f.outsidePurview) return { en: "it is outside RBI's purview", hi: 'yeh RBI ke daayre se bahar hai' };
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
  const eventDate = isISODate(f.dueDate) ? f.dueDate : today;
  const issuer = f.issuer || 'the card issuer';

  const windowRule = ruleFor(rules, 'ombudsmanWindow', today);
  const windowDays = windowRule?.window_days || 90;
  const t = computeTimeline(f, today, windowDays);
  const reason = nonMaintainableReason(f);
  const missingOmb = missingForOmbudsman(f);
  const lf = lateFeeFacts(f);
  const feeTotal = (Number(f.lateFee) || 0) + (Number(f.gst) || 0);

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
      issuer: lang === 'hi_deva' ? 'कार्ड कंपनी' : issuer,
      dueDate: fmtDate(f.dueDate, s),
      payDate: fmtDate(f.paymentDate, s),
      complaintDate: fmtDate(t.complaintDate, s),
      deadline: fmtDate(t.deadline, s),
      from: fmtDate(t.from, s),
      lastDay: fmtDate(t.lastDay, s),
      missing: missingOmb.map((k) => FIELD_LABELS[k]?.[lang === 'en' ? 'en' : 'hi'] || k).join(', '),
      reason: reason ? reason[lang === 'en' ? 'en' : 'hi'] : '',
    };
  };

  const results = [];
  const superseded = [];
  const seen = new Set();

  for (const rule of rules) {
    if (rule.scope === 'credit_card' && f.product !== 'credit_card') continue;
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
    const out = rule.outcomes?.[status] || {};
    results.push({
      id: rule.id,
      check: rule.check,
      status,
      title: rule.title,
      text: rule.text,
      para: rule.para,
      source: book.sources[rule.source],
      effective_from: rule.effective_from,
      effective_to: rule.effective_to,
      message: { en: fill(out.en, varsFor('en')), hi: fill(out.hi, varsFor('hi')), hi_deva: fill(out.hi_deva, varsFor('hi_deva')) },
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

  return {
    today,
    timeline: t,
    results,
    superseded,
    step,
    lateFeeWrong,
    feeTotal,
    missingForBank: missingForBank(f),
    missingForOmbudsman: missingOmb,
    nonMaintainable: reason,
  };
}
