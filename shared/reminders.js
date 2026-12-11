// Calendar reminders for a complaint's two deadlines, as a standard .ics file
// (RFC 5545) that any phone calendar can import. Plain code: the dates come
// from the engine's timeline, never from the AI. The file is made in the
// browser and saved on the user's device; Arzi sends it nowhere.
//
//   1. The day after the bank's 30 days: "no reply? complain to RBI from today".
//   2. The last day to complain to the RBI Ombudsman, with a warning 7 days before.

import { addDays, fmtDate } from './dates.js';
import { maskSensitive } from './mask.js';

export const CMS_URL = 'https://cms.rbi.org.in';

// Every text in the three display modes (en, Roman Hindi, Devanagari).
export const REMINDER_TEXT = {
  fromTitle: {
    en: "Arzi: {issuer}'s 30 days to reply are over",
    hi: 'Arzi: {issuer} ke jawab ke 30 din poore',
    hd: 'अर्ज़ी: {issuer} के जवाब के 30 दिन पूरे',
  },
  fromBody: {
    en: 'If {issuer} has not replied, or you are not happy with the reply, you can complain to the RBI Ombudsman from today. Last day: {last}. Open Arzi and say "no reply came".',
    hi: 'Agar {issuer} ka jawab nahi aaya, ya jawab theek nahi hai, to aaj se RBI Ombudsman ko shikayat kar sakte hain. Aakhri din: {last}. Arzi kholiye aur boliye "koi jawab nahi aaya".',
    hd: 'अगर {issuer} का जवाब नहीं आया, या जवाब ठीक नहीं है, तो आज से RBI ओम्बड्समैन को शिकायत कर सकते हैं। आख़िरी दिन: {last}। अर्ज़ी खोलिए और बोलिए "कोई जवाब नहीं आया"।',
  },
  lastTitle: {
    en: 'Arzi: last day to complain to RBI about {issuer}',
    hi: 'Arzi: {issuer} ki RBI shikayat ka aakhri din',
    hd: 'अर्ज़ी: {issuer} की RBI शिकायत का आख़िरी दिन',
  },
  lastBody: {
    en: 'Today is the last day to complain to the RBI Ombudsman about {issuer}. After today the complaint may not be accepted.',
    hi: 'Aaj {issuer} ki RBI Ombudsman shikayat ka aakhri din hai. Iske baad shikayat shayad na li jaaye.',
    hd: 'आज {issuer} की RBI ओम्बड्समैन शिकायत का आख़िरी दिन है। इसके बाद शिकायत शायद न ली जाए।',
  },
  planned: {
    en: 'These dates assume you send the letter to the bank on {date}.',
    hi: 'Ye tareekhein maan kar chalti hain ki aap {date} ko bank ko letter bhejenge.',
    hd: 'ये तारीख़ें मान कर चलती हैं कि आप {date} को बैंक को लेटर भेजेंगे।',
  },
  bank: { en: 'your bank', hi: 'aapke bank', hd: 'आपके बैंक' },
};

const DATE_STYLE = { en: 'enLong', hi: 'hi', hd: 'deva' };

function txt(key, lang, vars = {}) {
  const o = REMINDER_TEXT[key];
  const s = o[lang] ?? o.en;
  return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

/**
 * The reminders a case should get today, in the chosen display mode.
 * Only future (or today's) dates; none once the case is closed, resolved or blocked.
 * @param {object} ev     engine.evaluate() result (has step, timeline, today)
 * @param {object} opts   { issuer, lang: 'en'|'hi'|'hd' }
 * @returns {Array<{kind, date, title, body, alarms}>}  alarms: days before the date (0 = on the day), at 9 am
 */
export function reminderEvents(ev, { issuer = '', lang = 'en' } = {}) {
  if (!ev || !['complain', 'wait', 'ombudsman'].includes(ev.step)) return [];
  const tl = ev.timeline;
  const today = ev.today;
  const name = maskSensitive(String(issuer || '').trim()).text || txt('bank', lang);
  const d = (iso) => fmtDate(iso, DATE_STYLE[lang] || 'enLong');
  const note = tl.planned ? `\n\n${txt('planned', lang, { date: d(tl.complaintDate) })}` : '';
  const out = [];
  if (ev.step !== 'ombudsman' && tl.from >= today) {
    out.push({
      kind: 'from',
      date: tl.from,
      title: txt('fromTitle', lang, { issuer: name }),
      body: `${txt('fromBody', lang, { issuer: name, last: d(tl.lastDay) })}\n${CMS_URL}${note}`,
      alarms: [0],
    });
  }
  if (tl.lastDay >= today) {
    out.push({
      kind: 'last',
      date: tl.lastDay,
      title: txt('lastTitle', lang, { issuer: name }),
      body: `${txt('lastBody', lang, { issuer: name })}\n${CMS_URL}${note}`,
      alarms: [7, 0],
    });
  }
  return out;
}

/** Escape a TEXT value (RFC 5545 3.3.11). */
export function icsEscape(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

function utf8Len(ch) {
  const cp = ch.codePointAt(0);
  return cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
}

/** Fold a content line to at most 75 octets per line (RFC 5545 3.1), never splitting a character. */
export function icsFold(line) {
  const parts = [];
  let cur = '';
  let len = 0;
  for (const ch of line) {
    const n = utf8Len(ch);
    const max = parts.length ? 74 : 75; // continuation lines start with one space
    if (len + n > max) {
      parts.push(cur);
      cur = '';
      len = 0;
    }
    cur += ch;
    len += n;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

const compact = (iso) => iso.replace(/-/g, '');

function stamp(now) {
  return new Date(now).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** 9 am on the event day, `daysBefore` days earlier, as an offset from the all-day event's start (midnight). */
function trigger(daysBefore) {
  if (daysBefore === 0) return 'PT9H';
  return `-P${daysBefore - 1}DT15H`;
}

/**
 * Build the .ics text for a list of reminderEvents().
 * @param {Array} events
 * @param {object} opts  { caseId, now }  caseId keeps UIDs stable, so saving again updates rather than duplicates.
 */
export function buildICS(events, { caseId = 'case', now = Date.now() } = {}) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Arzi//Complaint reminders//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:arzi-${String(caseId).replace(/[^\w-]/g, '')}-${e.kind}@arzi`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${compact(e.date)}`,
      `DTEND;VALUE=DATE:${compact(addDays(e.date, 1))}`,
      `SUMMARY:${icsEscape(e.title)}`,
      `DESCRIPTION:${icsEscape(e.body)}`,
      `URL:${CMS_URL}`,
      'TRANSP:TRANSPARENT',
    );
    for (const a of e.alarms) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(e.title)}`, `TRIGGER:${trigger(a)}`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}
