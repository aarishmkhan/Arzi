/**
 * "Gmail": opens Gmail with the letter filled in: the Gmail app on a phone, Gmail's website on a computer.
 * The user checks the recipient and presses send themselves; Arzi never sends anything. The recipient is only
 * ever an address the user typed or one copied from the bank's own website (shared/contacts.json).
 */
import { cleanEmail } from '../../shared/contacts.js';

const SUBJECT_LINE = /^[ \t]*(?:Subject|Vishay|विषय)[ \t]*:[ \t]*(.+)$/m;
const GMAIL_ANDROID = 'com.google.android.gm';

/** The subject for the email: the letter's own subject line (so edits and AI drafts count), else the fallback. */
export function emailSubject(text, fallback = '') {
  const m = String(text || '').match(SUBJECT_LINE);
  return (m ? m[1] : fallback || 'Complaint').trim();
}

const crlf = (text) => String(text || '').replace(/\r?\n/g, '\r\n');
const addr = (to) => {
  const a = cleanEmail(to);
  return a ? encodeURIComponent(a).replace(/%40/g, '@') : '';
};

/** A mailto: link: the recipient (if it is a valid address), the subject, and the letter (CRLF breaks, RFC 6068). */
export function mailtoHref(text, fallbackSubject = '', to = '') {
  return `mailto:${addr(to)}?subject=${encodeURIComponent(emailSubject(text, fallbackSubject))}&body=${encodeURIComponent(crlf(text))}`;
}

/**
 * The three ways into Gmail's compose screen:
 *  web:     Gmail's website (computers, and the fallback everywhere);
 *  android: an intent for the Gmail app only, falling back to the website if the app is not installed;
 *  ios:     the Gmail app's own link (the page falls back to the website if nothing opens).
 */
export function gmailLinks(text, fallbackSubject = '', to = '') {
  const su = encodeURIComponent(emailSubject(text, fallbackSubject));
  const body = encodeURIComponent(crlf(text));
  const a = addr(to);
  const web = `https://mail.google.com/mail/?view=cm&fs=1${a ? `&to=${a}` : ''}&su=${su}&body=${body}`;
  const mailto = mailtoHref(text, fallbackSubject, to).slice('mailto:'.length);
  const android = `intent:${mailto}#Intent;scheme=mailto;package=${GMAIL_ANDROID};S.browser_fallback_url=${encodeURIComponent(web)};end`;
  const ios = `googlegmail:///co?${a ? `to=${a}&` : ''}subject=${su}&body=${body}`;
  return { web, android, ios };
}

/** Which device this is, for picking the Gmail link. iPads report themselves as Macs, but with touch. */
export function deviceKind(ua = '', touchPoints = 0) {
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) return 'ios';
  return 'web';
}
