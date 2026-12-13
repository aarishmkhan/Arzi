import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import rulesBook from '../shared/rules.json';
import banksDoc from '../shared/banks.json';
import { evaluate } from '../shared/engine.js';
import { addDays, diffDays, fmtDate, todayISO } from '../shared/dates.js';
import { maskSensitive, last4 } from '../shared/mask.js';
import { parseStory } from '../shared/parse.js';
import { defaultRelief } from '../shared/templates.js';
import { DEMO_FACTS, DEMO_STORY, DEMO_TODAY, DEMO_ANSWERS } from '../shared/demoCase.js';
import { SAY, UI, ui, pick, spoken, fillText } from './config/strings.js';
import { LANGUAGES, DEFAULT_LANG, langInfo } from './config/languages.js';
import { speak, stop, setCloudVoice, prefetch } from './lib/tts.js';
import { saveCase, newId, getCase, setCurrentId, getCurrentId } from './lib/storage.js';
import { getHealth, extractFacts, checkConnection, errorText } from './lib/api.js';
import { setCommandHandler, runScreenAction } from './lib/voiceCommands.js';
import { Start, Story, Confirm, Missing, Stopped, Checklist, Today, Letter, Ombudsman, Cases } from './screens/index.js';
import { Progress, STAGE_OF } from './components/bits.jsx';
import { verdictFirst, caseToday } from './lib/flow.js';
import Icon from './components/Icon.jsx';

export const EMPTY_FACTS = {
  product: 'credit_card',
  complaintKind: '', // 'late_fee' when the story is about a late fee (from its words)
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

const SCREENS = { start: Start, story: Story, confirm: Confirm, missing: Missing, stopped: Stopped, check: Checklist, today: Today, letter: Letter, omb: Ombudsman, cases: Cases };
const NEEDS_CASE = new Set(['story', 'confirm', 'missing', 'stopped', 'check', 'today', 'letter', 'omb']);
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
  if (out.cardLast4 != null) {
    const d = last4(out.cardLast4);
    out.cardLast4 = d.length === 4 ? d : ''; // never keep 1-3 digits as "the last 4"
  }
  if (out.mobile != null) out.mobile = String(out.mobile).replace(/[^\d+]/g, '').slice(-13);
  return { facts: out, found };
}

const hashScreen = () => {
  const s = (window.location.hash || '').replace(/^#\/?/, '');
  return SCREENS[s] ? s : null;
};

export default function App() {
  const [lang, setLang] = useState(() => {
    try {
      const v = localStorage.getItem('arzi.lang');
      return LANGUAGES.some((l) => l.code === v) ? v : DEFAULT_LANG;
    } catch {
      return DEFAULT_LANG;
    }
  });
  // On reload, come back to the same complaint and screen.
  const restored = useRef(null);
  if (restored.current === null) {
    const s = hashScreen();
    const id = getCurrentId();
    const saved = id ? getCase(id) : null;
    restored.current = s && (!NEEDS_CASE.has(s) || saved) ? { screen: s, c: NEEDS_CASE.has(s) ? saved : null } : { screen: 'start', c: null };
  }
  const [health, setHealth] = useState(null);
  const [screen, setScreen] = useState(restored.current.screen);
  const [c, setC] = useState(restored.current.c);
  const [toast, setToast] = useState('');
  const [maskWarn, setMaskWarn] = useState(false);
  const [langHint, setLangHint] = useState(null); // 'en' | 'hi' when the user seems to speak the other language
  const [conn, setConn] = useState(null); // start screen connection check: null | 'checking' | result of /api/check

  /** Can Arzi reach its AI services right now? If the voice service can't be reached, use the browser voice. */
  const recheck = useCallback(async () => {
    setConn('checking');
    const r = await checkConnection();
    setConn(r);
    if (r?.tts?.keySet) setCloudVoice(!!r.tts.ok);
    return r;
  }, []);

  useEffect(() => {
    getHealth().then((h) => {
      setHealth(h);
      setCloudVoice(!!h?.tts?.keySet);
      if (h?.stt?.keySet || h?.llm?.keySet || h?.tts?.keySet)
        recheck().then((r) => {
          if (r?.tts?.ok) for (const l of ['en', 'hd']) prefetch(spoken(SAY.greet, l), langInfo(l).ttsLang, { id: 'greet' });
        });
    });
  }, [recheck]);
  useEffect(() => {
    try {
      localStorage.setItem('arzi.lang', lang);
    } catch {
      /* ignore */
    }
    document.documentElement.lang = lang === 'en' ? 'en' : 'hi';
  }, [lang]);
  useEffect(() => {
    if (c) {
      saveCase(c);
      setCurrentId(c.id); // remembered for "continue your last complaint" after a reload
    }
  }, [c]);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (c && NEEDS_CASE.has(screen) && c.screen !== screen) setC((prev) => (prev ? { ...prev, screen } : prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

  // Browser history: each screen is an entry, so Back goes to the previous screen.
  useEffect(() => {
    window.history.replaceState({ screen }, '', `#/${screen}`);
    const onPop = (e) => {
      stop();
      const s = e.state?.screen || hashScreen() || 'start';
      setScreen(s);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Leaving the questions (back, home, anywhere) cancels changing an earlier answer.
  useEffect(() => {
    if (screen !== 'missing' && c?.revisit) update({ revisit: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

  // Arzi stops talking as soon as the user types or taps something.
  useEffect(() => {
    const quiet = (e) => {
      if (e.target?.closest?.('[data-keep-speech]')) return;
      stop();
    };
    document.addEventListener('input', quiet, true);
    document.addEventListener('pointerdown', quiet, true);
    return () => {
      document.removeEventListener('input', quiet, true);
      document.removeEventListener('pointerdown', quiet, true);
    };
  }, []);

  const sttReady = !!health?.stt?.keySet;
  const llmReady = !!health?.llm?.keySet;
  const today = c ? caseToday(c) : todayISO();
  const ev = useMemo(() => (c ? evaluate(c.facts, rulesBook, today) : null), [c, today]);
  const info = langInfo(lang);

  const toastTimer = useRef(null);
  const flash = useCallback((msg, ms = 3500) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), ms);
  }, []);

  /**
   * Speak in the current mode. `what` is a SAY key, an {en, hi, hd} object, or
   * a ready string. Both Hindi modes speak the Devanagari (hd) version.
   */
  // The last line a screen spoke, for "dobara boliye" / "repeat". Re-ask lines and errors don't count.
  const lastSay = useRef(null);
  const sttReadyRef = useRef(false);
  sttReadyRef.current = sttReady;
  /**
   * Speak a line. opts.id links it to the <Spoken> text on screen; opts.then is the screen's spoken next
   * step ("'Haan' boliye"), added only when there is a mic to answer with; opts.lead is said first
   * (the echo of an answer), as its own audio so the line itself still plays from the prefetch cache.
   */
  const say = useCallback(
    (what, vars = {}, opts = {}) => {
      const { id, then, lead } = opts;
      const isKey = typeof what === 'string' && SAY[what];
      const obj = isKey ? SAY[what] : what;
      let text = fillText(typeof obj === 'string' ? obj : spoken(obj, lang), vars);
      if (then && sttReadyRef.current) text += ' ' + spoken(then, lang);
      if (!['err', 'warn', 'mic-help'].includes(id)) lastSay.current = [what, vars, opts];
      // id links the spoken line to the <Spoken> text on screen, for highlighting.
      speak(text, info.ttsLang, { id: id || (isKey ? what : null), lead: lead ? spoken(lead, lang) : '' }).then((res) => {
        if (res === 'novoice') flash(ui('noVoice', lang));
      });
    },
    [lang, info.ttsLang, flash],
  );

  const go = useCallback((s, { replace = false } = {}) => {
    stop();
    setScreen(s);
    window.history[replace ? 'replaceState' : 'pushState']({ screen: s }, '', `#/${s}`);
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
      story: demo ? DEMO_STORY[lang === 'en' ? 'en' : 'hi'] : '',
      facts: demo ? { ...DEMO_FACTS } : { ...EMPTY_FACTS },
      bankCandidates: [],
      skipped: [],
      extractedBy: demo ? 'demo' : null,
      verdictSeen: false,
      stopped: false,
      ai: {},
      edits: {},
    };
  }

  function startNew() {
    setMaskWarn(false);
    setC(newCase({ demo: false }));
    go('story'); // navigate first: go() stops any speech
    say('greet');
  }

  function startDemo() {
    setMaskWarn(false);
    setC(newCase({ demo: true }));
    go('confirm');
  }

  function openCase(saved) {
    setMaskWarn(false);
    setC(saved);
    const e = evaluate(saved.facts, rulesBook, caseToday(saved));
    const fallback = e.step === 'ombudsman' || e.step === 'wait' ? 'omb' : saved.extractedBy ? 'check' : 'story';
    go(saved.screen && NEEDS_CASE.has(saved.screen) ? saved.screen : fallback);
  }

  /** Story text (typed or transcribed) → facts → confirm cards. */
  async function processStory(rawText, { via = 'typed', stt = null } = {}) {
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
    let aiNotice = null;
    if (llmReady) {
      const r = await extractFacts({ text, lang: lang === 'en' ? 'en' : 'hi', today, facts: c.facts });
      if (r && r.facts && !r.error && !r.keyNotSet) {
        facts = Object.fromEntries(Object.entries(r.facts).filter(([, v]) => v != null && v !== ''));
        by = 'ai';
        candidates = r.bankCandidates || [];
        // Roman Hindi mode shows Roman script; Devanagari mode keeps what was said.
        if (lang === 'hi' && r.storyRoman && /[ऀ-ॿ]/.test(text)) shownStory = r.storyRoman;
        if (r.relativeDates?.length) flash(fillText(pick(UI.exactDate, lang), { phrase: r.relativeDates[0] }));
      } else if (r?.error) {
        // Slow or failed AI: the plain-code reader below fills the cards instead, and the confirm screen says so.
        aiNotice = errorText(r, 'story');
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
      storyVia: via,
      sttUsed: stt,
      aiNotice,
    }));
    go('confirm');
  }

  /** After the confirm cards: fill default relief, then ask what is still needed (deciding facts first). */
  function confirmed() {
    if (c.aiNotice) update({ aiNotice: null });
    // A failed transaction's request is written live into each letter (its "so far" amount grows daily), so it isn't stored.
    if (!c.facts.reliefSought && ev.complaintType !== 'failed_txn') {
      const r = defaultRelief(c.facts, ev);
      if (r) updateFacts({ reliefSought: r });
    }
    const missing = ev.missingForBank.filter((k) => !(c.skipped || []).includes(k));
    go(missing.length || !c.verdictSeen ? 'missing' : 'check');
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

  /** The user seems to speak another language than the chosen mode: offer to switch, once per case. */
  const onLangHint = useCallback(
    (code) => {
      if (langHint || c?.langHintShown) return;
      setLangHint(code);
      if (c) setC((prev) => ({ ...prev, langHintShown: true }));
      const obj = code === 'en' ? SAY.speakingEnglish : SAY.speakingHindi;
      speak(spoken(obj, code === 'en' ? 'en' : 'hd'), code === 'en' ? 'en-IN' : 'hi-IN');
    },
    [langHint, c],
  );

  // Spoken commands (see lib/voiceCommands.js). Returns true when it acted.
  const commandRef = useRef(null);
  commandRef.current = (cmd) => {
    if (cmd === 'toEnglish') {
      if (lang !== 'en') setLang('en');
      setLangHint(null);
      speak(spoken(SAY.switched, 'en'), 'en-IN');
      return true;
    }
    if (cmd === 'toHindi') {
      if (lang === 'en') setLang('hi');
      setLangHint(null);
      speak(spoken(SAY.switched, 'hd'), 'hi-IN');
      return true;
    }
    if (cmd === 'noReply' && c && ev && ['letter', 'today', 'omb'].includes(screen)) {
      // Before the bank's 30 days are up: simulate them (demo and video). The "Simulated date" banner shows it.
      if (ev.step === 'complain' || ev.step === 'wait') simulate31();
      else go('omb');
      return true;
    }
    if (cmd === 'stop') {
      stop();
      return true;
    }
    if (cmd === 'repeat' && lastSay.current) {
      say(...lastSay.current);
      return true;
    }
    // The screen's own commands first ("aage" on the verdict, "letter padho" on the letter), then going back.
    if (runScreenAction(cmd)) return true;
    if (cmd === 'back' && screen !== 'start') {
      window.history.back();
      return true;
    }
    return false;
  };
  useEffect(() => {
    setCommandHandler((cmd) => commandRef.current?.(cmd));
    return () => setCommandHandler(null);
  }, []);

  const ctx = {
    lang,
    t: (k) => ui(k, lang),
    L: (o) => pick(o, lang),
    date: (iso, long) => fmtDate(iso, long ? info.dateLong : info.dateStyle),
    say,
    /** Start generating a line's voice now (same args as say), so it plays without delay later. */
    prefetchSay: (what, vars = {}, { id, then } = {}) => {
      const isKey = typeof what === 'string' && SAY[what];
      const obj = isKey ? SAY[what] : what;
      let text = fillText(typeof obj === 'string' ? obj : spoken(obj, lang), vars);
      if (then && sttReady) text += ' ' + spoken(then, lang); // the same text say() will speak
      prefetch(text, info.ttsLang, { id: id || (isKey ? what : null) });
    },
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
    onLangHint,
    banksDoc,
    conn,
    recheck,
  };

  const Screen = (NEEDS_CASE.has(screen) && !c ? null : SCREENS[screen]) || Start;
  // The verdict card (shown on the questions screen) is the rule check, so the stages say so, and
  // the detail questions after it stay there too: the stages never go backwards.
  const stage = screen === 'missing' && (verdictFirst(c, ev) || c?.verdictSeen) ? 1 : STAGE_OF[screen];

  return (
    <div className="app">
      <header className="topbar">
        <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          {screen !== 'start' && (
            <button className="backbtn" aria-label={ui('back', lang)} title={ui('back', lang)} onClick={() => window.history.back()}>
              <Icon name="back" size={20} stroke={2.4} />
            </button>
          )}
          <div className="brand" onClick={() => go('start')} title="Home">
            Arzi <span className="deva">अर्ज़ी</span>
          </div>
        </div>
        <div className="toggle" role="group" aria-label="Language">
          {LANGUAGES.map((l) => (
            <button key={l.code} className={`${lang === l.code ? 'on' : ''} ${l.code === 'hd' ? 'deva' : ''}`} title={l.name} aria-label={l.name} aria-pressed={lang === l.code} onClick={() => (stop(), setLangHint(null), setLang(l.code))}>
              {l.short || l.label}
            </button>
          ))}
        </div>
      </header>
      <main className="screen">
        {c && screen !== 'start' && screen !== 'cases' && (c.demo || c.simDays > 0) && (
          <div className="banner demo small">
            {c.simDays > 0 ? ui('simulatedDate', lang) : ui('demoDate', lang)}: {fmtDate(today, info.dateLong)}
            {c.demo ? ' · Demo Bank (sample)' : ''}
          </div>
        )}
        {stage != null && c && <Progress stage={stage} lang={lang} />}
        {langHint && (
          <div className="banner info small stack" role="alert" style={{ gap: 6 }}>
            <div>{pick(langHint === 'en' ? UI.speakingEnglish : UI.speakingHindi, langHint === 'en' ? 'en' : lang === 'en' ? 'hi' : lang)}</div>
            <div className="row">
              <button className="btn sm" onClick={() => (setLang(langHint === 'en' ? 'en' : 'hi'), setLangHint(null))}>
                {pick(UI.switchYes, langHint === 'en' ? 'en' : 'hi')}
              </button>
              <button className="btn sm ghost" onClick={() => setLangHint(null)}>
                {pick(UI.switchNo, langHint === 'en' ? 'en' : 'hi')}
              </button>
            </div>
          </div>
        )}
        {maskWarn && screen !== 'start' && (
          <div className="banner warn small row" role="alert" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            <Icon name="lock" size={18} />
            <span>{ui('maskedWarn', lang)}</span>
          </div>
        )}
        <Screen ctx={ctx} />
        {toast && (
          <div className="banner info small toast" role="status">
            {toast}
          </div>
        )}
      </main>
      <footer className="disclaimer">
        <Icon name="lock" size={16} />
        <span>
          {ui('safety', lang)} {ui('disclaimer', lang)}
        </span>
      </footer>
    </div>
  );
}
