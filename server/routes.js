// /api routes: speech-to-text, fact extraction, letter drafting.
// Without a key each answers 503 { error: "key_not_set" } and the app falls
// back to the demo, typing, the plain-code parser and template letters.

import express from 'express';
import fs from 'node:fs';
import { config, hasSttKey, hasSttPrimary, hasSttBackup, hasLlmKey, hasTtsKey, providerName, TIMEOUTS } from './config.js';
import { transcribeWithBackup, chatJSON, looksUnreliable, hasDevanagari, ProviderError, synthesizeSpeech, pingProvider } from './ai.js';
import { EXTRACT_SYSTEM, TRANSLIT_SYSTEM, DRAFT_SYSTEM } from './prompts.js';
import { maskSensitive, last4 } from '../shared/mask.js';
import { matchBank } from '../shared/parse.js';
import { isISODate } from '../shared/dates.js';
import { TXN_CHANNELS } from '../shared/engine.js';
import { unknownDetails, datesIn } from '../shared/draftCheck.js';

const banksDoc = JSON.parse(fs.readFileSync(new URL('../shared/banks.json', import.meta.url)));

export const apiRouter = express.Router();

// --- small per-IP rate limit, so a public link can't burn the key ---
const hits = new Map();
function limit(max, windowMs) {
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip + req.path;
    const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (list.length >= max) return res.status(429).json({ error: 'rate_limited', message: 'Too many requests. Please wait a minute.' });
    list.push(now);
    hits.set(key, list);
    next();
  };
}

const keyNotSet = (res, which) =>
  res.status(503).json({ error: 'key_not_set', which, message: `${which} key not set. Use the demo or type instead.` });

const fail = (res, e) => {
  const status = e instanceof ProviderError ? (e.status >= 400 && e.status < 600 ? e.status : 502) : 500;
  console.error('[api]', e.message);
  // 503 is reserved for "key not set"; kind lets the browser pick a clear message in the user's language.
  res.status(status === 503 ? 502 : status).json({ error: 'provider_error', kind: e.kind || 'failed', message: e.message });
};

async function toRoman(text, ms = TIMEOUTS.translit) {
  // Optional nicety: if it is slow (or there's no time left after a backup), the user simply sees the Devanagari they said.
  if (!hasLlmKey() || !hasDevanagari(text) || ms < 1500) return null;
  try {
    const r = await chatJSON(TRANSLIT_SYSTEM, text, { maxTokens: 600, timeoutMs: ms });
    return typeof r.roman === 'string' && r.roman.trim() ? r.roman.trim() : null;
  } catch {
    return null;
  }
}

// POST /api/transcribe?lang=hi   body: raw audio
apiRouter.post(
  '/transcribe',
  limit(40, 10 * 60 * 1000),
  express.raw({ type: ['audio/*', 'video/webm', 'application/octet-stream'], limit: '15mb' }),
  async (req, res) => {
    if (!hasSttKey()) return keyNotSet(res, 'Speech-to-text');
    if (!req.body?.length || req.body.length < 1500) return res.json({ text: '', unclear: true });
    try {
      const lang = /^[a-z]{2}$/.test(req.query.lang) ? req.query.lang : undefined;
      // The recording is only passed on to speech-to-text: it is never written to disk or kept in memory.
      res.set('Cache-Control', 'no-store');
      const started = Date.now();
      const { text: raw, used } = await transcribeWithBackup(req.body, req.headers['content-type'], lang);
      if (looksUnreliable(raw)) return res.json({ text: '', unclear: true, stt: used });
      const masked = maskSensitive(raw);
      // Hindi (Roman) mode shows Roman script; Hindi (Devanagari) mode keeps the original.
      const left = Math.min(TIMEOUTS.translit, TIMEOUTS.sttBudget - (Date.now() - started));
      const roman = lang === 'hi' && req.query.script !== 'deva' ? await toRoman(masked.text, left) : null;
      res.json({ text: roman || masked.text, original: masked.text, masked: masked.found, stt: used });
    } catch (e) {
      fail(res, e);
    }
  },
);

const NUM = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Math.round(Number(v) * 100) / 100);
const STR = (v, n = 200) => (typeof v === 'string' && v.trim() ? maskSensitive(v.trim().slice(0, n)).text : null);
const BOOL = (v) => (typeof v === 'boolean' ? v : null);
const DATE = (v) => (isISODate(v) ? v : null);

/** Validate and clean whatever the LLM returned into Arzi's fact shape. */
export function cleanFacts(r) {
  const f = {
    product: r.product === 'credit_card' || r.product === 'other' ? r.product : null,
    issuer: STR(r.issuer, 80),
    cardLast4: r.cardLast4 ? last4(r.cardLast4) || null : null,
    billAmount: NUM(r.billAmount),
    minDue: NUM(r.minDue),
    paidAmount: NUM(r.paidAmount),
    paidInFull: BOOL(r.paidInFull),
    dueDate: DATE(r.dueDate),
    paymentDate: DATE(r.paymentDate),
    paymentMode: STR(r.paymentMode, 30),
    paymentRef: STR(r.paymentRef, 30),
    lateFee: NUM(r.lateFee),
    gst: NUM(r.gst),
    complainedToBank: BOOL(r.complainedToBank),
    bankComplaintDate: DATE(r.bankComplaintDate),
    bankComplaintNumber: STR(r.bankComplaintNumber, 40),
    bankReply: ['none', 'unsatisfactory', 'resolved'].includes(r.bankReply) ? r.bankReply : null,
    bankReplyDate: DATE(r.bankReplyDate),
    reliefSought: STR(r.reliefSought, 300),
    complaintKind: r.complaintKind === 'late_fee' || r.complaintKind === 'failed_txn' ? r.complaintKind : null,
    txnChannel: TXN_CHANNELS.includes(r.txnChannel) ? r.txnChannel : null,
    txnAmount: NUM(r.txnAmount),
    moneyBack: BOOL(r.moneyBack),
    reversalDate: DATE(r.reversalDate),
    inCourt: BOOL(r.inCourt),
    courtOrPoliceOrder: BOOL(r.courtOrPoliceOrder),
    storySummary: STR(r.storySummary, 600),
  };
  if (f.cardLast4 && f.cardLast4.length !== 4) f.cardLast4 = null;
  return f;
}

// POST /api/extract  { text, lang, today, facts?, mode? }
apiRouter.post('/extract', limit(40, 10 * 60 * 1000), express.json({ limit: '64kb' }), async (req, res) => {
  if (!hasLlmKey()) return keyNotSet(res, 'LLM');
  const { text, today, facts, mode } = req.body || {};
  if (typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'no_text' });
  const masked = maskSensitive(text.slice(0, 4000));
  try {
    const user = { today: isISODate(today) ? today : new Date().toISOString().slice(0, 10), mode: mode === 'correction' ? 'correction' : 'story', text: masked.text };
    if (mode === 'correction' && facts) user.currentFacts = facts;
    const r = await chatJSON(EXTRACT_SYSTEM, user);
    const clean = cleanFacts(r || {});
    // Bank names: match against all banks; sound-alikes (HDFC/IDFC) go back to the user.
    const bank = matchBank(`${clean.issuer || ''} ${masked.text}`, banksDoc);
    if (bank.issuer) clean.issuer = bank.issuer;
    res.json({
      facts: clean,
      bankCandidates: bank.candidates,
      storyRoman: STR(r?.storyRoman, 2000),
      relativeDates: Array.isArray(r?.relativeDates) ? r.relativeDates.slice(0, 5).map(String) : [],
      masked: masked.found,
    });
  } catch (e) {
    fail(res, e);
  }
});

/**
 * Rupee amounts in a draft that the user did not confirm. Allowed: the confirmed amount
 * fields (fee + GST together too), and numbers in the user's own words (their story and
 * what they asked for), which the letter quotes, e.g. "5000 rupaye kat gaye" in a UPI complaint.
 */
export function unknownAmounts(draft, facts, evaluation = {}) {
  // A failed transaction: the amount debited, the compensation Arzi's code worked out (₹100 a day), and both together.
  const ft = evaluation?.failedTxn || {};
  const ftAmounts = [facts.txnAmount, ft.compensation, ft.perDay, (Number(facts.txnAmount) || 0) + (Number(ft.compensation) || 0)];
  const ownWords = [facts.storySummary, facts.reliefSought]
    .filter((v) => typeof v === 'string')
    .flatMap((v) => [...v.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, '')));
  const allowed = new Set(
    [facts.lateFee, facts.gst, (Number(facts.lateFee) || 0) + (Number(facts.gst) || 0), facts.billAmount, facts.paidAmount, facts.minDue, ...ftAmounts, ...ownWords]
      .filter((v) => v != null && v !== '' && !Number.isNaN(Number(v)))
      .map((v) => Number(v)),
  );
  const s = String(draft);
  const found = [
    ...[...s.matchAll(/(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d+)?)/giu)].map((m) => m[1]),
    ...[...s.matchAll(/([\d,]+(?:\.\d+)?)\s*(?:rupees?|rupaye|rupaiye|रुपये|रुपए)/giu)].map((m) => m[1]),
  ].map((v) => Number(v.replace(/,/g, '')));
  return [...new Set(found.filter((n) => !allowed.has(n)))];
}

export const amountsAreKnown = (draft, facts) => unknownAmounts(draft, facts).length === 0;

/**
 * Everything in an AI draft that the user didn't confirm: amounts (only confirmed facts),
 * and dates and reference numbers (only what Arzi gave the AI; see shared/draftCheck.js).
 * @returns {{ kind: 'amount'|'date'|'reference'|'card', value: string }[]}
 */
export function draftProblems(drafts, given) {
  const out = [];
  for (const d of drafts.filter(Boolean)) {
    for (const n of unknownAmounts(d, given.facts, given.evaluation)) out.push({ kind: 'amount', value: `₹${n.toLocaleString('en-IN')}` });
    out.push(...unknownDetails(d, given));
  }
  // The same detail in the English and Hindi versions ("6 November 2026", "6 November") is listed once.
  const key = (p) => {
    if (p.kind !== 'date') return p.kind + '|' + p.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const d = datesIn(p.value)[0];
    return d ? `date|${d.d}-${d.m}` : 'date|' + p.value;
  };
  return out.filter((p, i) => out.findIndex((q) => key(q) === key(p)) === i).slice(0, 5);
}

// POST /api/draft  { kind: "bank"|"omb", facts, evaluation, template: {en, hi} }
apiRouter.post('/draft', limit(20, 10 * 60 * 1000), express.json({ limit: '128kb' }), async (req, res) => {
  if (!hasLlmKey()) return keyNotSet(res, 'LLM');
  const { kind, facts, evaluation, template, instruction, current } = req.body || {};
  if (!facts || !evaluation) return res.status(400).json({ error: 'bad_request' });
  try {
    const r = await chatJSON(
      DRAFT_SYSTEM,
      {
        kind: kind === 'omb' ? 'omb' : 'bank',
        facts,
        rules: evaluation.rules,
        timeline: evaluation.timeline,
        today: evaluation.today,
        template,
        // The user's own request for a change ("make it shorter"), and the letter as it is now.
        ...(typeof instruction === 'string' && instruction.trim() ? { instruction: maskSensitive(instruction.trim().slice(0, 600)).text } : {}),
        ...(typeof current === 'string' && current.trim() ? { current: maskSensitive(current.slice(0, 8000)).text } : {}),
      },
      { temperature: 0.2, maxTokens: 2500, timeoutMs: TIMEOUTS.draft },
    );
    const en = STR(r?.en, 8000);
    if (!en) throw new ProviderError('The AI draft was empty.', 502);
    const hi = STR(r?.hi, 8000);
    const hiDeva = STR(r?.hi_deva, 3000);
    // The instruction is not a source: a change request can't add a date, number or amount.
    const problems = draftProblems([en, hi, hiDeva], { facts, evaluation, template, current: typeof current === 'string' ? current : '' });
    if (problems.length) {
      console.warn('[api] AI draft rejected:', problems.map((p) => p.kind).join(', '));
      return res.status(422).json({
        error: 'unverified_details',
        problems,
        message: `The AI draft had details you did not confirm (${problems.map((p) => `${p.kind} ${p.value}`).join(', ')}), so Arzi kept your letter.`,
      });
    }
    res.json({ en, hi, hi_deva: hiDeva });
  } catch (e) {
    fail(res, e);
  }
});


// POST /api/speak  { text, lang }  -> audio/mpeg
const ttsCache = new Map(); // same line twice (e.g. the greeting) costs nothing
apiRouter.post('/speak', limit(120, 10 * 60 * 1000), express.json({ limit: '16kb' }), async (req, res) => {
  if (!hasTtsKey()) return keyNotSet(res, 'Text-to-speech');
  const text = typeof req.body?.text === 'string' ? maskSensitive(req.body.text.slice(0, 1500)).text.trim() : '';
  const lang = req.body?.lang === 'en' ? 'en' : 'hi';
  if (!text) return res.status(400).json({ error: 'no_text' });
  const key = lang + '|' + text;
  try {
    let audio = ttsCache.get(key);
    if (!audio) {
      audio = await synthesizeSpeech(text, lang);
      if (ttsCache.size > 200) ttsCache.delete(ttsCache.keys().next().value);
      ttsCache.set(key, audio);
    }
    res.set('Content-Type', 'audio/mpeg').set('Cache-Control', 'no-store').send(audio);
  } catch (e) {
    fail(res, e);
  }
});

// GET /api/check  -> can each configured provider be reached with its key, and how fast?
// Shown on the start screen so the team knows before a judge tries the mic.
apiRouter.get('/check', limit(30, 10 * 60 * 1000), async (_req, res) => {
  const services = { stt: [hasSttPrimary(), config.stt], sttBackup: [hasSttBackup(), config.sttBackup], llm: [hasLlmKey(), config.llm], tts: [hasTtsKey(), config.tts] };
  const pings = new Map(); // one request per provider + key, even if all three share it
  const out = {};
  await Promise.all(
    Object.entries(services).map(async ([name, [keySet, c]]) => {
      if (!keySet) return (out[name] = { keySet: false });
      const id = c.baseUrl + '|' + c.apiKey;
      if (!pings.has(id)) pings.set(id, pingProvider(c.baseUrl, c.apiKey));
      out[name] = { keySet: true, provider: providerName(c.baseUrl), ...(await pings.get(id)) };
    }),
  );
  res.set('Cache-Control', 'no-store').json(out);
});
