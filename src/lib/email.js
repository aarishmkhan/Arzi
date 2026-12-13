/**
 * "Email": opens the user's own email app with the letter filled in. The user checks the recipient and
 * presses send themselves; Arzi never sends anything. The recipient is only ever an address the user typed
 * or one copied from the bank's own website (shared/contacts.json).
 */
import { cleanEmail } from '../../shared/contacts.js';

const SUBJECT_LINE = /^[ \t]*(?:Subject|Vishay|विषय)[ \t]*:[ \t]*(.+)$/m;

/** The subject for the email: the letter's own subject line (so edits and AI drafts count), else the fallback. */
export function emailSubject(text, fallback = '') {
  const m = String(text || '').match(SUBJECT_LINE);
  return (m ? m[1] : fallback || 'Complaint').trim();
}

/** A mailto: link: the recipient (if it is a valid address), the subject, and the letter (CRLF breaks, RFC 6068). */
export function mailtoHref(text, fallbackSubject = '', to = '') {
  const body = String(text || '').replace(/\r?\n/g, '\r\n');
  const addr = cleanEmail(to);
  return `mailto:${addr ? encodeURIComponent(addr).replace(/%40/g, '@') : ''}?subject=${encodeURIComponent(emailSubject(text, fallbackSubject))}&body=${encodeURIComponent(body)}`;
}
