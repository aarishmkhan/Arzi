import { useEffect, useRef, useState } from 'react';
import Mic from '../components/Mic.jsx';
import { FACT_FIELDS, FT_FACT_FIELDS, QUESTIONS, UI, spoken, fillText } from '../config/strings.js';
import { money, COMPLAINT_TYPES, complaintTypeOf } from '../../shared/engine.js';
import { DEMO_ANSWERS } from '../../shared/demoCase.js';
import { digitGroups, prefetch } from '../lib/tts.js';
import { extractFacts, errorText } from '../lib/api.js';
import { checkField, spokenDigits, numberWordsToDigits, dayWordsToDigits, typedMobile, trimEndPunct, DIGIT_FIELDS } from '../../shared/numbers.js';
import { findDates } from '../../shared/parse.js';
import { fmtDate } from '../../shared/dates.js';
import { langInfo } from '../config/languages.js';
import { QuestionBar, FieldMsg, Spoken, useSpokenNow, StatusPill } from '../components/bits.jsx';
import Icon from '../components/Icon.jsx';
import { verdictFirst, verdictLook, pickOption, echoFor, previousQuestion, questionPosition, questionFor, DECISIVE_KEYS } from '../lib/flow.js';
import AnswerList, { displayValue as display } from '../components/AnswerList.jsx';
import { SAY, pick } from '../config/strings.js';
import { HowDecided } from './CheckToday.jsx';
import { yesNo, useVoiceActions } from '../lib/voiceCommands.js';
import VoiceNav, { SayChips } from '../components/VoiceNav.jsx';

export { yesNo }; // lives in lib/voiceCommands.js, so the voice bar on other screens can use it

/** Spoken or typed answer → value for a question type, before field checks. */
function fromSpeech(key, type, text, today) {
  if (DIGIT_FIELDS.has(key)) return spokenDigits(text);
  if (type === 'date') return findDates(dayWordsToDigits(numberWordsToDigits(text)), today)[0]?.iso || '';
  if (key === 'paymentRef' || key === 'bankComplaintNumber' || type === 'money') return numberWordsToDigits(text);
  const clean = text.replace(/[^\p{L}\p{M}\p{N} ,./-]/gu, '').trim();
  return key === 'reliefSought' ? clean : trimEndPunct(clean); // "Rahul Sharma." → "Rahul Sharma"
}

function Editor({ field, value, onSave, ctx }) {
  const { t, L, lang, today } = ctx;
  const [v, setV] = useState(value ?? '');
  const [err, setErr] = useState(null);
  if (field.type === 'bool')
    return (
      <div className="row">
        <button className="btn sm" onClick={() => onSave(true)}>{t('yes')}</button>
        <button className="btn sm secondary" onClick={() => onSave(false)}>{t('no')}</button>
      </div>
    );
  if (field.type === 'choice')
    return (
      <div className="row">
        {QUESTIONS[field.key].options.map((o) => (
          <button key={o.value} className={`btn sm ${value === o.value ? '' : 'secondary'}`} onClick={() => onSave(o.value)}>
            {L(o)}
          </button>
        ))}
      </div>
    );
  const save = () => {
    if (field.type === 'money') return onSave(v === '' ? null : Number(v));
    const r = checkField(field.key, v, { today });
    if (!r.ok) return setErr(r.error);
    onSave(r.value);
  };
  const type = field.type === 'date' ? 'date' : field.type === 'money' ? 'number' : field.type === 'tel' ? 'tel' : 'text';
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input
          type={type}
          inputMode={field.type === 'money' || field.type === 'last4' ? 'numeric' : undefined}
          maxLength={field.type === 'last4' ? 4 : undefined}
          max={field.type === 'date' ? today : undefined}
          value={v}
          autoFocus
          onChange={(e) => (setV(e.target.value), setErr(null))}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          aria-label={L(field.label)}
        />
        <button className="btn sm" onClick={save}>{t('save')}</button>
      </div>
      <FieldMsg msg={err} lang={lang} />
    </div>
  );
}

export function Confirm({ ctx }) {
  const { t, L, lang, c, say, updateFacts, update, confirmed, sttReady, llmReady, today, onLangHint, flash } = ctx;
  const f = c.facts;
  const [editing, setEditing] = useState(null);
  const [fixAsk, setFixAsk] = useState(false); // "nahi" alone: ask what to change
  const spoke = useRef(false);
  useVoiceActions({ next: confirmed });
  const ftx = complaintTypeOf(f).id === 'failed_txn';
  const canSummarise = !!(f.dueDate && f.paymentDate && f.lateFee);
  const canSummariseTxn = ftx && !!(f.paymentDate && Number(f.txnAmount) > 0);
  const noYear = (iso) => ctx.date(iso, true).replace(/ \d{4}$/, '');
  // The same sentence Arzi says, shown on screen (dates and amount in this mode's style).
  const summary = canSummariseTxn
    ? fillText(pick(SAY.confirmTxn, lang), { date: noYear(f.paymentDate), amount: String(Math.round(Number(f.txnAmount))) })
    : canSummarise
      ? fillText(pick(SAY.confirm, lang), { due: noYear(f.dueDate), paid: noYear(f.paymentDate), fee: String(Math.round(Number(f.lateFee))) })
      : '';

  useEffect(() => {
    // Get the first questions' voice ready while the user checks the cards.
    for (const k of ctx.ev.missingForBank.slice(0, 2)) ctx.prefetchSay(questionFor(k, f), {}, { id: 'q-' + k });
    if (spoke.current) return;
    spoke.current = true;
    const style = lang === 'en' ? 'enLong' : 'deva';
    if (canSummariseTxn) say('confirmTxn', { date: fmtSpoken(f.paymentDate, style), amount: String(Math.round(Number(f.txnAmount))) }, { id: 'confirm' });
    else if (f.dueDate && f.paymentDate && f.lateFee)
      say('confirm', {
        due: fmtSpoken(f.dueDate, style),
        paid: fmtSpoken(f.paymentDate, style),
        // Plain digits ("1300"), no grouping comma: TTS misread "1,300" inside Hindi.
        fee: String(Math.round(Number(f.lateFee))),
      });
    // Without the three late-fee facts there is no summary line, but Arzi still asks the question.
    else say(UI.confirmTitle, {}, { id: 'confirmTitle' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Spoken reply on the confirm screen: "haan" confirms, a bare "nahi" asks what to change, anything else
  // is a correction (sent to the AI extractor with the current facts, when there is a key).
  async function onVoice(text) {
    const yn = yesNo(text);
    if (yn === true) return confirmed();
    if (yn === false && text.trim().split(/\s+/).length <= 3) {
      setFixAsk(true);
      say(UI.whatToFix, {}, { id: 'whatToFix' });
      return;
    }
    if (!llmReady) return false;
    setFixAsk(false);
    const r = await extractFacts({ text, lang: lang === 'en' ? 'en' : 'hi', today, facts: f, mode: 'correction' });
    if (r?.facts) updateFacts(Object.fromEntries(Object.entries(r.facts).filter(([, v]) => v != null && v !== '')));
    else if (r?.error) flash(L(errorText(r, 'fix')), 7000);
  }

  const fields = ftx
    ? FT_FACT_FIELDS.filter((fl) => fl.key !== 'reversalDate' || f.moneyBack === true)
    : FACT_FIELDS.filter((fl) => f.product === 'credit_card' || fl.key !== 'cardLast4');

  return (
    <>
      {summary ? <div className="eyebrow">{t('confirmTitle')}</div> : <Spoken id="confirmTitle" as="h2" text={t('confirmTitle')} />}
      {/* The AI was slow or failed, so the plain-code reader filled the cards: ask the user to check them. */}
      {c.aiNotice && (
        <div className="banner warn small" role="alert">
          {L(c.aiNotice)}
        </div>
      )}
      {summary && <Spoken id="confirm" as="p" className="spoken-line summary" text={summary} />}
      {c.bankCandidates?.length > 1 && (
        <div className="card stack">
          <b>
            {c.bankCandidates.map((n) => n.split(' ')[0]).join(lang === 'en' ? ' or ' : lang === 'hd' ? ' या ' : ' ya ')}? {t('whichBank')}
          </b>
          <div className="row">
            {c.bankCandidates.map((n) => (
              <button key={n} className={`btn sm ${f.issuer === n ? '' : 'secondary'}`} onClick={() => (updateFacts({ issuer: n }), update({ bankCandidates: [] }))}>
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
      {/* The answer to "Sahi hai?" comes first, right under the question; the cards to fix things follow. */}
      <button className="btn big" onClick={confirmed}>
        <Icon name="check" size={22} stroke={2.6} />
        {t('allCorrect')}
      </button>
      {sttReady && (
        <div className="card stack">
          <div className="small muted">{t('confirmVoiceHint')}</div>
          <Mic lang={lang} sttReady compact say={say} onText={onVoice} onLangHint={onLangHint} />
          <SayChips chips={['cmdYes', 'cmdNo', 'cmdRepeat']} lang={lang} />
          {fixAsk && <Spoken id="whatToFix" as="div" className="banner info small" text={t('whatToFix')} />}
        </div>
      )}
      {c.story && (
        <div className="card small">
          <div className="muted">{t('yourStory')}</div>
          <div>“{c.story}”</div>
        </div>
      )}
      <p className="muted small">{t('confirmHint')}</p>
      <div className="facts">
        {fields.map((fl) =>
          editing === fl.key ? (
            <div key={fl.key} className="fact editing">
              <div className="k">{L(fl.label)}</div>
              <Editor
                field={fl}
                value={f[fl.key]}
                ctx={ctx}
                onSave={(v) => {
                  updateFacts({ [fl.key]: v, ...(fl.key === 'paidInFull' && v && f.billAmount ? { paidAmount: f.billAmount } : {}) });
                  setEditing(null);
                }}
              />
            </div>
          ) : (
            <button key={fl.key} type="button" className="fact" onClick={() => setEditing(fl.key)}>
              <span className="k">{L(fl.label)}</span>
              <span className="v">{display(fl, f[fl.key], ctx)}</span>
              <Icon name="edit" size={16} />
            </button>
          ),
        )}
      </div>
      {/* Again after the list, for someone who scrolled down to fix one. */}
      <button className="btn big secondary" onClick={confirmed}>
        <Icon name="check" size={22} stroke={2.6} />
        {t('allCorrect')}
      </button>
    </>
  );
}

// Dates for speech: "5 नवंबर" / "5 November", without the year.
function fmtSpoken(iso, style) {
  return fmtDate(iso, style, { year: false });
}

const VERDICT = {
  unassessed: {
    title: { en: 'Arzi has no specific RBI rule for this problem yet', hi: 'Is samasya ke liye Arzi ke paas abhi koi khaas RBI niyam nahi hai', hd: 'इस समस्या के लिए अर्ज़ी के पास अभी कोई ख़ास RBI नियम नहीं है' },
    body: {
      en: "So Arzi can't say whether the bank was wrong. The process still applies: complain to the bank first, and if it doesn't fix it in 30 days, go to the RBI Ombudsman. Arzi will help with both.",
      hi: 'Isliye Arzi nahi keh sakti ki bank galat tha ya nahi. Par prakriya wahi hai: pehle bank ko complaint, aur 30 din mein hal na ho toh RBI Ombudsman. Arzi dono mein madad karegi.',
      hd: 'इसलिए अर्ज़ी नहीं कह सकती कि बैंक ग़लत था या नहीं। पर प्रक्रिया वही है: पहले बैंक को कंप्लेंट, और 30 दिन में हल न हो तो RBI ओम्बड्समैन। अर्ज़ी दोनों में मदद करेगी।',
    },
  },
};

/** The early verdict, shown once the deciding facts are known and before identity details are asked. */
function Verdict({ ctx, onDone, onBack }) {
  const { t, L, c, ev, say, update, updateFacts, go } = ctx;
  const v = ev.verdict;
  const days = ev.daysLate ?? 0;
  const ftx = ev.complaintType === 'failed_txn';
  const ftRule = ftx ? ev.results.find((r) => r.check === 'failedTxn') : null;
  const lines = ftx
    ? [
        v === 'wrong' ? (ev.failedTxn?.back ? UI.ftWrongBackTitle : UI.ftWrongTitle) : v === 'early' ? UI.ftEarlyTitle : UI.ftOkTitle,
        ftRule.message,
        v === 'wrong' ? UI.ftSuoMoto : v === 'early' ? UI.ftEarlyNext : UI.ftOkNext,
      ]
    : v === 'wrong'
      ? [UI.verdictWrongTitle, fillTextObj(UI.verdictWrongBody, { days })]
      : v === 'allowed'
        ? [UI.verdictAllowedTitle, ev.paidEnough === false ? UI.verdictAllowedMin : fillTextObj(UI.verdictAllowedLate, { days }), UI.verdictAllowedNext]
        : [VERDICT.unassessed.title, VERDICT.unassessed.body];
  const seen = (patch = {}) => (update({ verdictSeen: true, ...patch }), onDone?.());
  // The two answers to the verdict: go on (write to the bank), or stop here. "Stop" only where the rules
  // don't back the user (fee allowed, transaction not late yet).
  const canStop = (ftx && v !== 'wrong') || v === 'allowed';
  const goOn = () => {
    if (v === 'allowed') {
      const fee = Number(c.facts.lateFee) || 0;
      if (fee) updateFacts({ reliefSought: `As a goodwill gesture, waive the late fee of ${money(fee)}${c.facts.gst ? ` and the GST of ${money(c.facts.gst)} on it` : ''}.` });
      return seen({ goodwill: true });
    }
    seen();
  };
  const stopHere = () => (seen({ stopped: true }), go('stopped'));
  // What Arzi asks after the verdict, said and shown with the mic.
  const prompt = canStop ? (v === 'early' ? UI.pVerdictEarly : UI.pVerdictChoice) : UI.pVerdictGo;
  useVoiceActions({ next: goOn, back: onBack || undefined }); // "peeche": the last question, to change it
  const spoke = useRef(false);
  useEffect(() => {
    if (spoke.current) return;
    spoke.current = true;
    say({ en: lines.map((o) => o.en).join(' '), hd: lines.map((o) => o.hd).join(' ') }, {}, { id: 'verdict', then: prompt });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Same pill and colour as the late-fee row on the rule check: a wrong fee is red, "In your favour".
  const { status, rule } = verdictLook(ev);
  const now = useSpokenNow();
  // In your favour: a full green field. Not late yet: blue. Allowed or no rule: plain.
  const vTone = v === 'wrong' ? 'favour' : v === 'early' ? 'early' : 'plain';
  return (
    <>
    <div className={`verdict tone-${vTone} ${now?.id === 'verdict' ? 'speaking-block' : ''}`} data-verdict={v}>
      <div className="status">
        <StatusPill status={status} lang={ctx.lang} check={rule?.check || 'lateFee'} />
      </div>
      <h3>{L(lines[0])}</h3>
      {lines.slice(1).map((o, i) => (
        <div key={i} className="why">
          {L(o)}
        </div>
      ))}
      {rule && (
        <div className="src row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start', gap: 6 }}>
          <Icon name="rule" size={16} style={{ marginTop: 2 }} />
          <span>
            {t('rbiRule')}:{' '}
            <a href={rule.source.url} target="_blank" rel="noreferrer">
              {rule.source.short || rule.source.name}, {rule.para}
            </a>
          </span>
        </div>
      )}
    </div>
    <div className="verdict-actions">
      {canStop ? (
        <div className="stack" style={{ gap: 8 }}>
          <button className="btn" onClick={goOn}>
            {t(ftx && v === 'early' ? 'ftWriteNow' : 'verdictStill')}
          </button>
          <button className="btn secondary" onClick={stopHere}>
            {t('verdictStop')}
          </button>
        </div>
      ) : (
        <button className="btn big" onClick={goOn}>
          {t('verdictContinue')}
          <Icon name="next" size={20} stroke={2.4} />
        </button>
      )}
    </div>
    <VoiceNav ctx={ctx} prompt={prompt} onYes={goOn} onNo={canStop ? stopHere : undefined} chips={canStop ? ['cmdYes', 'cmdNo', 'cmdRepeat'] : ['cmdYes', 'cmdRepeat', 'cmdBack']} />
    </>
  );
}

function fillTextObj(o, vars) {
  return { en: fillText(o.en, vars), hi: fillText(o.hi, vars), hd: fillText(o.hd, vars) };
}

export function Missing({ ctx }) {
  const { t, L, lang, c, ev, say, updateFacts, update, go, sttReady, today, onLangHint } = ctx;
  const queue = ev.missingForBank.filter((k) => !(c.skipped || []).includes(k));
  // Questions answered (or skipped) so far, in order, kept with the case: "Previous question", "peeche"
  // and "Your answers" go back to one of them. c.revisit is the earlier question being asked again.
  const asked = (c.asked || []).filter((k) => questionFor(k, c.facts));
  const revisit = c.revisit && questionFor(c.revisit, c.facts) ? c.revisit : null;
  // Only types with a rule that judges the case get a verdict card; other complaints go straight to the process questions.
  const showVerdict = !revisit && verdictFirst(c, ev);
  const key = showVerdict ? null : revisit || queue[0];
  const q = key ? questionFor(key, c.facts) : null;
  const prevKey = showVerdict ? asked[asked.length - 1] || null : previousQuestion(asked, key);
  const goBack = () => (prevKey ? (update({ revisit: prevKey }), true) : false);
  const [v, setV] = useState('');
  const [err, setErr] = useState(null);
  const [warn, setWarn] = useState(null);
  const [help, setHelp] = useState(false);
  const shown = useRef(''); // the question last put on screen (and spoken)
  const echo = useRef(null); // said before the next question: "7 November, theek hai."
  const showHelp = () => {
    if (!q) return false;
    setHelp(true);
    say(q.help, {}, { id: 'help-' + key });
  };
  const skip = () =>
    update({ skipped: [...new Set([...(c.skipped || []), key])], asked: asked.includes(key) ? asked : [...asked, key], revisit: null });
  // "samjhaiye" explains the question; "pata nahi" skips an optional one (or explains a required one);
  // "aage" saves what is in the box.
  useVoiceActions({
    back: goBack, // "peeche": the previous question; at the first one, the previous screen
    help: showHelp,
    skip: () => (!q ? false : q.optional ? skip() : showHelp()),
    next: () => (q && String(v).trim() ? answer(String(v).trim()) : false),
  });

  // Generate the voice for the upcoming questions now, so each plays without delay.
  useEffect(() => {
    for (const k of queue.slice(0, 4)) ctx.prefetchSay(questionFor(k, c.facts), {}, { id: 'q-' + k });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue.join(','), lang]);

  useEffect(() => {
    if (showVerdict) return;
    if (!key) {
      go('check', { replace: true });
      return;
    }
    if (shown.current !== key) {
      shown.current = key;
      // Asked again: the box starts with the earlier answer, ready to change.
      const old = revisit ? c.facts[key] : null;
      setV(old != null && typeof old !== 'boolean' ? String(old) : '');
      setErr(null);
      setWarn(null);
      setHelp(false);
      const e = echo.current;
      echo.current = null;
      say(q, {}, { id: 'q-' + key, lead: e });
    }
  }, [key, q, go, say, showVerdict]);

  if (showVerdict) return (
    <>
      <Verdict ctx={ctx} onBack={prevKey ? goBack : null} />
      <HowDecided ctx={ctx} />
      <AnswerList ctx={ctx} asked={asked} current={null} onPick={(k) => update({ revisit: k })} />
    </>
  );
  if (!q) return null;

  const fail = (msg) => {
    setErr(msg);
    say(msg, {}, { id: 'err' });
  };
  const answer = (val) => {
    if (val === '' || val == null) return;
    const r = checkField(key, val, { today });
    if (!r.ok) return fail(r.error);
    if (r.warn && !warn) {
      // Show the warning once; a second Save keeps the value.
      setWarn(r.warn);
      setV(String(r.value));
      say(r.warn, {}, { id: 'warn' });
      return;
    }
    echo.current = echoFor(q, r.value);
    // A changed answer that decides the verdict: show the verdict again, worked out with the new answer.
    const changedDecisive = revisit && DECISIVE_KEYS.has(key) && r.value !== c.facts[key];
    update({
      asked: asked.includes(key) ? asked : [...asked, key],
      revisit: null,
      skipped: (c.skipped || []).filter((k) => k !== key),
      ...(changedDecisive ? { verdictSeen: false } : {}),
    });
    if (key === 'paidInFull' && r.value === true && c.facts.billAmount && c.facts.paidAmount == null) {
      updateFacts({ paidInFull: true });
    } else updateFacts({ [key]: r.value });
  };
  // A spoken answer is saved straight away (no Save tap), then echoed back before the next question.
  // Returning false tells the mic it was not a usable answer, so it re-asks (more helpfully each time).
  const onVoice = (tx) => {
    setErr(null);
    if (q.type === 'bool') {
      const yn = yesNo(tx);
      if (yn == null) return false;
      return void answer(yn);
    }
    if (q.type === 'choice') {
      const opt = pickOption(q, tx) || (key === 'bankReply' && yesNo(tx) === false ? q.options[0] : null);
      if (!opt) return false;
      return void answer(opt.value);
    }
    const val = fromSpeech(key, q.type, tx, today);
    if (!String(val).trim()) return false;
    setV(val);
    answer(val);
  };
  const demoAns = c.demo ? DEMO_ANSWERS[key] : undefined;
  const { n, total } = questionPosition(asked, queue, key);

  return (
    <>
      <h2>{t('missingTitle')}</h2>
      <div className="card stack">
        <div className="row small muted">
          <span className="spacer">
            {t('question')} {n} / {total}
          </span>
          <button className="linkish small" data-keep-speech onClick={showHelp}>
            <Icon name="help" size={18} />
            {t('dontUnderstand')}
          </button>
        </div>
        <QuestionBar done={n - 1} total={total} />
        {revisit && <div className="small muted" data-revisit>{t('changingAnswer')}</div>}
        <Spoken id={'q-' + key} as="h3" style={{ fontSize: '1.15rem' }} text={L(q)} />
        {help && <Spoken id={'help-' + key} as="div" className="banner info small" text={L(q.help)} />}
        {q.type === 'bool' && (
          <div className="pair">
            <button className="btn" onClick={() => answer(true)}>{t('yes')}</button>
            <button className="btn secondary" onClick={() => answer(false)}>{t('no')}</button>
          </div>
        )}
        {q.type === 'choice' && (
          <div className="stack">
            {q.options.map((o) => (
              <button key={o.value} className="btn secondary" onClick={() => answer(o.value)}>{L(o)}</button>
            ))}
          </div>
        )}
        {['text', 'date', 'tel', 'last4', 'money'].includes(q.type) && (
          <>
            <input
              type={q.type === 'date' ? 'date' : q.type === 'tel' ? 'tel' : 'text'}
              inputMode={q.type === 'last4' || q.type === 'tel' || q.type === 'money' || key === 'paymentRef' ? 'numeric' : undefined}
              maxLength={q.type === 'last4' ? 4 : q.type === 'tel' ? 10 : undefined}
              max={q.type === 'date' ? today : undefined}
              value={v}
              onChange={(e) => (setV(q.type === 'tel' ? typedMobile(e.target.value) : e.target.value), setErr(null), setWarn(null))}
              onKeyDown={(e) => e.key === 'Enter' && answer(v.trim())}
              autoFocus
            />
            {v && /\d{6,}/.test(v) && (
              <div className="small muted">
                {lang === 'en' ? 'Check' : lang === 'hd' ? 'चेक करिए' : 'Check kariye'}: {digitGroups(v)}
              </div>
            )}
            <FieldMsg msg={err} lang={lang} id="err" />
            <FieldMsg msg={warn} lang={lang} warn id="warn" />
            <div className="row">
              <button className="btn" disabled={!String(v).trim()} onClick={() => answer(String(v).trim())}>{t('save')}</button>
              {q.optional && (
                <button className="btn ghost" onClick={skip}>{t('skip')}</button>
              )}
            </div>
          </>
        )}
        {!['text', 'tel', 'last4', 'money', 'date'].includes(q.type) && <FieldMsg msg={err} lang={lang} id="err" />}
        {demoAns !== undefined && (
          <button className="btn sm secondary wrap" style={{ alignSelf: 'flex-start' }} onClick={() => answer(demoAns)}>
            {t('useDemo')}: {typeof demoAns === 'boolean' ? (demoAns ? t('yes') : t('no')) : digitGroups(demoAns)}
          </button>
        )}
        {/* A name goes into the English letter, so it is transcribed in Roman letters even in Devanagari mode. */}
        {sttReady && (
          <>
            <Mic lang={lang} sttReady compact roman={key === 'name'} onText={onVoice} onLangHint={onLangHint} onUnclear={fail} onError={fail} />
            <SayChips chips={[...(q.type === 'bool' ? ['cmdYes', 'cmdNo'] : []), 'cmdHelp', ...(q.optional ? ['cmdSkip'] : []), ...(prevKey ? ['cmdBack'] : []), 'cmdRepeat']} lang={lang} />
          </>
        )}
      </div>
      {prevKey && (
        <button className="btn ghost" data-prev-question onClick={goBack} style={{ alignSelf: 'flex-start' }}>
          <Icon name="back" size={18} stroke={2.4} />
          {t('prevQuestion')}
        </button>
      )}
      <AnswerList ctx={ctx} asked={asked} current={key} onPick={(k) => update({ revisit: k })} />
    </>
  );
}

/** "Stop here" after the verdict said the bank's charge looks allowed. */
export function Stopped({ ctx }) {
  const { t, L, ev, go, update } = ctx;
  const type = COMPLAINT_TYPES.find((x) => x.id === ev.complaintType);
  return (
    <>
      <h2>{t('stoppedTitle')}</h2>
      <div className="card stack">
        {type && <div className="small muted">{L(type.label)}</div>}
        <div>{t('stoppedBody')}</div>
      </div>
      <button className="btn secondary" onClick={() => (update({ stopped: false, verdictSeen: false }), go('missing'))}>
        {t('verdictStill')}
      </button>
      <button className="btn ghost" onClick={() => go('start')}>{t('home')}</button>
    </>
  );
}
