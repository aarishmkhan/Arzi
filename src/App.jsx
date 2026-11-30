import { useCallback, useEffect, useMemo, useState } from 'react';
import rulesBook from '../shared/rules.json';
import banksDoc from '../shared/banks.json';
import { evaluate, fill } from '../shared/engine.js';
import { addDays, diffDays, fmtDate, todayISO } from '../shared/dates.js';
import { maskSensitive, last4 } from '../shared/mask.js';
import { parseStory } from '../shared/parse.js';
import { defaultRelief } from '../shared/templates.js';
import { DEMO_FACTS, DEMO_STORY, DEMO_TODAY, DEMO_ANSWERS } from '../shared/demoCase.js';
import { SAY, ui } from './config/strings.js';
import { LANGUAGES, DEFAULT_LANG, langInfo } from './config/languages.js';
import { speak, stop, hasVoiceFor, ttsSupported } from './lib/tts.js';
import { saveCase, newId } from './lib/storage.js';
import { getHealth, extractFacts } from './lib/api.js';
import { Start, Story, Confirm, Missing, Checklist, Today, Letter, Ombudsman, Cases } from './screens/index.js';
import { Progress } from './components/bits.jsx';

export const EMPTY_FACTS = {
  product: 'credit_card',
  issuer: '',
  cardLast4: '',
  billAmount: null,
  minDue: null,
  paidAmount: null,
  paidInFull: null,
  dueDate: '',
  paymentDate: '',
  paymentMode: '',
  paymentRef: '',
  lateFee: null,
  gst: null,
  complainedToBank: null,
  bankComplaintDate: '',
  bankComplaintNumber: '',
  bankReply: '',
  bankReplyDate: '',
  reliefSought: '',
  storySummary: '',
  name: '',
  mobile: '',
  email: '',
  address: '',
  inCourt: false,
  courtOrPoliceOrder: false,
  outsidePurview: false,
};

const STEP_INDEX = { story: 1, confirm: 2, missing: 3, check: 4, today: 5, letter: 6, omb: 7 };
const STRING_FIELDS = ['issuer', 'paymentMode', 'paymentRef', 'bankComplaintNumber', 'reliefSought', 'storySummary', 'name', 'address', 'email'];

function sanitizeFacts(patch) {
  const out = { ...patch };
  let found = [];
  for (const k of STRING_FIELDS) {
    if (typeof out[k] === 'string') {
      const m = maskSensitive(out[k]);
      out[k] = m.text;
      found = found.concat(m.found);
    }
  }
  if (out.cardLast4 != null) out.cardLast4 = last4(out.cardLast4);
  if (out.mobile != null) out.mobile = String(out.mobile).replace(/[^\d+]/g, '').slice(-13);
  return { facts: out, found };
}

export default function App() {
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem('arzi.lang') || DEFAULT_LANG;
    } catch {
      return DEFAULT_LANG;
    }
  });
  const [health, setHealth] = useState(null);
  const [screen, setScreen] = useState('start');
  const [c, setC] = useState(null);
  const [toast, setToast] = useState('');
  const [maskWarn, setMaskWarn] = useState(false);

  useEffect(() => {
    getHealth().then(setHealth);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem('arzi.lang', lang);
    } catch {
      /* ignore */
    }
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    if (c) saveCase(c);
  }, [c]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  const sttReady = !!health?.stt?.keySet;
  const llmReady = !!health?.llm?.keySet;
  const today = c ? addDays(c.baseToday, c.simDays || 0) : todayISO();
  const ev = useMemo(() => (c ? evaluate(c.facts, rulesBook, today) : null), [c, today]);

  const flash = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  }, []);

  /** Speak a line in the current language. hi → Devanagari with hi-IN voice. */
  const say = useCallback(
    (textEnOrKey, vars = {}, devaText) => {
      const info = langInfo(lang);
      let text;
      if (SAY[textEnOrKey]) text = fill(lang === 'hi' ? SAY[textEnOrKey].hi_deva : SAY[textEnOrKey].en, vars);
      else text = lang === 'hi' ? devaText || textEnOrKey : textEnOrKey;
      if (!ttsSupported()) return;
      if (!hasVoiceFor(info.ttsLang) && window.speechSynthesis.getVoices().length) {
        flash(ui('noVoice', lang));
        return;
      }
      speak(text, info.ttsLang);
    },
    [lang, flash],
  );

  const go = useCallback((s) => {
    stop();
    setScreen(s);
  }, []);

  const update = useCallback((patch) => setC((prev) => ({ ...prev, ...patch })), []);

  const updateFacts = useCallback(
    (patch) => {
      const { facts, found } = sanitizeFacts(patch);
      if (found.length) {
        setMaskWarn(true);
        say('masked');
      }
      setC((prev) => ({ ...prev, facts: { ...prev.facts, ...facts } }));
    },
    [say],
  );

  function newCase({ demo }) {
    return {
      id: newId(),
      demo,
      createdAt: new Date().toISOString(),
      baseToday: demo ? DEMO_TODAY : todayISO(),
      simDays: 0,
      story: demo ? DEMO_STORY[lang] || DEMO_STORY.hi : '',
      facts: demo ? { ...DEMO_FACTS } : { ...EMPTY_FACTS },
      bankCandidates: [],
      skipped: [],
      extractedBy: demo ? 'demo' : null,
      ai: {},
    };
  }

  function startNew() {
    setMaskWarn(false);
    setC(newCase({ demo: false }));
    say('greet');
    go('story');
  }

  function startDemo() {
    setMaskWarn(false);
    setC(newCase({ demo: true }));
    go('confirm');
  }

  function openCase(saved) {
    setMaskWarn(false);
    setC(saved);
    const e = evaluate(saved.facts, rulesBook, addDays(saved.baseToday, saved.simDays || 0));
    go(e.step === 'ombudsman' || e.step === 'wait' ? 'omb' : saved.extractedBy ? 'check' : 'story');
  }

  /** Story text (typed or transcribed) → facts → confirm cards. */
  async function processStory(rawText) {
    const m = maskSensitive(rawText);
    if (m.found.length) {
      setMaskWarn(true);
      say('masked');
    }
    const text = m.text;
    let facts = null;
    let candidates = [];
    let by = 'parser';
    let shownStory = text;
    if (llmReady) {
      const r = await extractFacts({ text, lang, today, facts: c.facts });
      if (r && r.facts && !r.error && !r.keyNotSet) {
        facts = Object.fromEntries(Object.entries(r.facts).filter(([, v]) => v != null && v !== ''));
        by = 'ai';
        candidates = r.bankCandidates || [];
        if (r.storyRoman && /[\u0900-\u097F]/.test(text)) shownStory = r.storyRoman;
        if (r.relativeDates?.length)
          flash(lang === 'hi' ? `"${r.relativeDates[0]}": kripya exact tareekh bataiye.` : `"${r.relativeDates[0]}": please give the exact date.`);
      } else if (r?.error) {
        flash(r.message || r.error);
      }
    }
    const parsed = parseStory(text, today, banksDoc);
    if (!facts) facts = parsed.facts;
    else {
      // Fill gaps the AI missed with plain-code matches; keep AI values otherwise.
      for (const [k, v] of Object.entries(parsed.facts)) if (facts[k] == null || facts[k] === '') facts[k] = v;
    }
    if (!candidates.length) candidates = parsed.bankCandidates;
    const { facts: clean } = sanitizeFacts(facts);
    setC((prev) => ({
      ...prev,
      story: shownStory,
      facts: { ...prev.facts, ...Object.fromEntries(Object.entries(clean).filter(([, v]) => v != null && v !== '')), storySummary: prev.facts.storySummary || text },
      bankCandidates: candidates,
      extractedBy: by,
    }));
    go('confirm');
  }

  /** After the confirm cards: fill default relief and move on. */
  function confirmed() {
    if (!c.facts.reliefSought) {
      const r = defaultRelief(c.facts, ev);
      if (r) updateFacts({ reliefSought: r });
    }
    const missing = ev.missingForBank.filter((k) => !(c.skipped || []).includes(k));
    go(missing.length ? 'missing' : 'check');
  }

  function noteMasked(found) {
    if (found?.length) {
      setMaskWarn(true);
      say('masked');
    }
  }

  function markSent({ number, date }) {
    updateFacts({ complainedToBank: true, bankComplaintNumber: number || c.facts.bankComplaintNumber, bankComplaintDate: date || today, bankReply: 'none' });
  }

  /** Jump 31 days past the complaint with no reply from the bank. */
  function simulate31() {
    const f = c.facts;
    const complaintDate = f.complainedToBank && f.bankComplaintDate ? f.bankComplaintDate : today;
    const target = addDays(complaintDate, 31);
    setC((prev) => ({
      ...prev,
      simDays: diffDays(prev.baseToday, target),
      facts: {
        ...prev.facts,
        complainedToBank: true,
        bankComplaintDate: complaintDate,
        bankComplaintNumber: prev.facts.bankComplaintNumber || (prev.demo ? DEMO_ANSWERS.bankComplaintNumber : ''),
        bankReply: 'none',
      },
    }));
    go('omb');
  }

  const ctx = {
    lang,
    t: (k) => ui(k, lang),
    say,
    go,
    c,
    ev,
    today,
    update,
    updateFacts,
    health,
    sttReady,
    llmReady,
    flash,
    startNew,
    startDemo,
    openCase,
    processStory,
    confirmed,
    markSent,
    noteMasked,
    simulate31,
    banksDoc,
  };

  const Screen = { start: Start, story: Story, confirm: Confirm, missing: Missing, check: Checklist, today: Today, letter: Letter, omb: Ombudsman, cases: Cases }[screen] || Start;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand" onClick={() => go('start')} title="Home">
          Arzi <span className="deva">अर्ज़ी</span>
        </div>
        <div className="toggle" role="group" aria-label="Language">
          {LANGUAGES.map((l) => (
            <button key={l.code} className={lang === l.code ? 'on' : ''} onClick={() => (stop(), setLang(l.code))}>
              {l.label}
            </button>
          ))}
        </div>
      </header>
      <main className="screen">
        {STEP_INDEX[screen] && <Progress step={STEP_INDEX[screen]} />}
        {c && screen !== 'start' && screen !== 'cases' && (c.demo || c.simDays > 0) && (
          <div className="banner demo small">
            {c.simDays > 0 ? ui('simulatedDate', lang) : ui('demoDate', lang)}: {fmtDate(today, lang === 'hi' ? 'hi' : 'en')}
            {c.demo ? ' · Demo Bank (sample)' : ''}
          </div>
        )}
        {maskWarn && screen !== 'start' && (
          <div className="banner warn small" role="alert">
            🔒 {ui('maskedWarn', lang)}
          </div>
        )}
        <Screen ctx={ctx} />
        {toast && <div className="banner info small">{toast}</div>}
      </main>
      <footer className="disclaimer">
        {ui('disclaimer', lang)} · {ui('safety', lang)}
      </footer>
    </div>
  );
}
