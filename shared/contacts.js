/**
 * Where a complaint goes, from shared/contacts.json (addresses copied from official websites, with the
 * source page and date). Plain lookup: no guessing, and nothing for a bank that is not in the list.
 */

const EMAIL = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/;

/** A single plausible email address, or ''. Used before putting a typed address in a mailto: link. */
export function cleanEmail(v) {
  const s = String(v || '').trim();
  return EMAIL.test(s) ? s : '';
}

/**
 * The bank's complaint contact for this case.
 * @returns {{ code, issuer, email, form, escalate, source, escalateSource, checked } | null}
 */
export function bankContact(facts, banksDoc, contactsDoc) {
  const issuer = String(facts?.issuer || '').trim();
  if (!issuer) return null;
  const bank = banksDoc.banks.find((b) => b.name.toLowerCase() === issuer.toLowerCase() || b.code.toLowerCase() === issuer.toLowerCase());
  const entry = bank && contactsDoc.banks[bank.code];
  if (!entry) return null;
  const email = (facts.product === 'credit_card' ? entry.card : entry.account) || '';
  if (!email && !entry.form) return null; // e.g. SBI accounts: only SBI Card is verified
  return {
    code: bank.code,
    issuer: bank.name,
    email,
    form: email ? '' : entry.form || '',
    escalate: entry.escalate || '',
    source: entry.source,
    escalateSource: entry.escalateSource || '',
    checked: contactsDoc.checked,
  };
}
