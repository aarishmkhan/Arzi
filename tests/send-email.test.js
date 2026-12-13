// Email the letter: a mailto: link to an address copied from the bank's own website, or one the user typed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bankContact, cleanEmail } from '../shared/contacts.js';
import { mailtoHref, emailSubject, gmailLinks, deviceKind } from '../src/lib/email.js';
import { bankComplaint } from '../shared/templates.js';
import { evaluate } from '../shared/engine.js';
import { DEMO_FACTS, DEMO_TODAY } from '../shared/demoCase.js';
import { UI } from '../src/config/strings.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../shared/${f}`, import.meta.url)));
const banksDoc = read('banks.json');
const contactsDoc = read('contacts.json');
const book = read('rules.json');

test('every listed contact is for a known bank, has a source page and a check date, and valid addresses', () => {
  assert.match(contactsDoc.checked, /^\d{4}-\d{2}-\d{2}$/);
  for (const [code, e] of Object.entries(contactsDoc.banks)) {
    assert.ok(banksDoc.banks.some((b) => b.code === code), `${code} is in banks.json`);
    assert.match(e.source, /^https:\/\//, `${code} source`);
    assert.ok(e.account || e.card || e.form, `${code} has somewhere to send`);
    for (const k of ['account', 'card', 'escalate']) if (e[k]) assert.equal(cleanEmail(e[k]), e[k], `${code}.${k}`);
    if (e.form) assert.match(e.form, /^https:\/\//);
    if (e.escalate) assert.match(e.escalateSource, /^https:\/\//);
  }
  assert.match(contactsDoc.rbi.source, /^https:\/\/cms\.rbi\.org\.in\//);
  assert.match(contactsDoc.rbi.crpc.en, /Chandigarh - 160 017$/);
});

test('bankContact picks the card or account address, and nothing for banks not in the list', () => {
  assert.equal(bankContact({ issuer: 'HDFC Bank', product: 'credit_card' }, banksDoc, contactsDoc).email, 'customerservices.cards@hdfc.bank.in');
  const acct = bankContact({ issuer: 'HDFC Bank', product: 'other' }, banksDoc, contactsDoc);
  assert.equal(acct.email, 'support@hdfc.bank.in');
  assert.equal(acct.escalate, 'Pnohdfcbank@hdfc.bank.in');
  assert.equal(acct.checked, contactsDoc.checked);
  assert.equal(bankContact({ issuer: 'State Bank of India / SBI Card', product: 'credit_card' }, banksDoc, contactsDoc).email, 'customercare@sbicard.com');
  assert.equal(bankContact({ issuer: 'State Bank of India / SBI Card', product: 'other' }, banksDoc, contactsDoc), null, 'SBI accounts: not verified, so none');
  const axis = bankContact({ issuer: 'Axis Bank', product: 'credit_card' }, banksDoc, contactsDoc);
  assert.equal(axis.email, '');
  assert.match(axis.form, /^https:\/\/application\.axis\.bank\.in\//);
  assert.equal(bankContact({ issuer: 'Demo Bank', product: 'credit_card' }, banksDoc, contactsDoc), null);
  assert.equal(bankContact({ issuer: 'Some Co-op Bank' }, banksDoc, contactsDoc), null);
  assert.equal(bankContact({}, banksDoc, contactsDoc), null);
});

test('cleanEmail accepts one address and rejects anything else', () => {
  assert.equal(cleanEmail('  a.b@bank.in '), 'a.b@bank.in');
  for (const bad of ['', 'abc', 'a@b', 'a@b.c', 'a b@bank.in', 'a@bank.in,b@bank.in', 'a@bank.in?cc=x@y.com']) assert.equal(cleanEmail(bad), '', bad);
});

test('the subject comes from the letter itself, in all three scripts', () => {
  assert.equal(emailSubject('Dear Sir\nSubject: Late fee on card 1234\n\nBody', 'x'), 'Late fee on card 1234');
  assert.equal(emailSubject('Vishay: Galat late fee\n', 'x'), 'Galat late fee');
  assert.equal(emailSubject('विषय: ग़लत लेट फ़ीस\n', 'x'), 'ग़लत लेट फ़ीस');
  assert.equal(emailSubject('No subject line here', 'Fallback'), 'Fallback');
  assert.equal(emailSubject('', ''), 'Complaint');
});

test('mailto link: recipient only if valid, letter as body with CRLF line breaks', () => {
  const href = mailtoHref('Subject: Test\nLine two', '', 'support@hdfc.bank.in');
  assert.ok(href.startsWith('mailto:support@hdfc.bank.in?subject=Test&body='));
  assert.ok(href.includes('%0D%0ALine%20two'));
  assert.ok(!/%0A(?<!%0D%0A)/.test(href.replace(/%0D%0A/g, '')));
  assert.ok(mailtoHref('x', 'S', 'not an email').startsWith('mailto:?subject=S'));
  assert.ok(mailtoHref('x', 'S', 'a@bank.in?bcc=evil@x.com').startsWith('mailto:?'), 'no header injection through the box');
});

test('Gmail links: website, Android app (with website fallback) and iPhone app, all with the same letter', () => {
  const text = 'Subject: Late fee\nLine two ₹1,300';
  const g = gmailLinks(text, '', 'support@hdfc.bank.in');
  const web = new URL(g.web);
  assert.equal(web.origin + web.pathname, 'https://mail.google.com/mail/');
  assert.equal(web.searchParams.get('view'), 'cm');
  assert.equal(web.searchParams.get('to'), 'support@hdfc.bank.in');
  assert.equal(web.searchParams.get('su'), 'Late fee');
  assert.equal(web.searchParams.get('body'), text.replace(/\n/g, '\r\n'));
  assert.ok(g.android.startsWith('intent:support@hdfc.bank.in?subject=Late%20fee&body='));
  assert.ok(g.android.includes('#Intent;scheme=mailto;package=com.google.android.gm;'));
  assert.ok(g.android.endsWith(`S.browser_fallback_url=${encodeURIComponent(g.web)};end`));
  const ios = new URL(g.ios.replace('googlegmail:///co', 'https://x/co'));
  assert.ok(g.ios.startsWith('googlegmail:///co?to=support@hdfc.bank.in&'));
  assert.equal(ios.searchParams.get('subject'), 'Late fee');
  assert.equal(ios.searchParams.get('body'), text.replace(/\n/g, '\r\n'));
  // No recipient, or a bad one: the links leave it out.
  for (const to of ['', 'a@bank.in&bcc=x@y.com']) {
    const n = gmailLinks(text, '', to);
    assert.ok(!new URL(n.web).searchParams.has('to') && !n.ios.includes('to=') && n.android.startsWith('intent:?subject='), to);
  }
});

test('deviceKind picks the Gmail app on phones and the website on computers', () => {
  assert.equal(deviceKind('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131 Mobile', 5), 'android');
  assert.equal(deviceKind('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1', 5), 'ios');
  assert.equal(deviceKind('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5), 'ios', 'iPad in desktop mode');
  assert.equal(deviceKind('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131', 0), 'web');
  assert.equal(deviceKind('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131', 0), 'web');
});

test('the demo letter emails cleanly: its own subject, no recipient (Demo Bank is not a real bank)', () => {
  const ev = evaluate(DEMO_FACTS, book, DEMO_TODAY);
  const letter = bankComplaint(DEMO_FACTS, ev, 'en');
  const href = mailtoHref(letter.body, letter.subject, bankContact(DEMO_FACTS, banksDoc, contactsDoc)?.email);
  assert.ok(href.startsWith(`mailto:?subject=${encodeURIComponent(letter.subject)}&body=`));
  assert.equal(decodeURIComponent(href.split('&body=')[1]).replace(/\r\n/g, '\n'), letter.body);
});

test('email strings exist in all three modes; Roman Hindi has no Devanagari', () => {
  for (const k of ['email', 'emailNote', 'sendTo', 'sendToFrom', 'sendToNone', 'sendToForm', 'openForm', 'sendToEscalate', 'sendToOmb', 'sendToBad', 'source', 'crpcTitle']) {
    for (const l of ['en', 'hi', 'hd']) assert.ok(UI[k]?.[l], `${k}.${l}`);
    assert.ok(!/[ऀ-ॿ]/.test(UI[k].hi), `${k}.hi`);
  }
});
