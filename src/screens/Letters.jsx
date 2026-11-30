import { useEffect, useMemo, useRef, useState } from 'react';
import rulesBook from '../../shared/rules.json';
import { bankComplaint, ombudsmanComplaint } from '../../shared/templates.js';
import { addDays, fmtDate } from '../../shared/dates.js';
import { evaluate, FIELD_LABELS } from '../../shared/engine.js';
import { checkField } from '../../shared/numbers.js';
import { SpeakButton, CopyShare, FieldMsg } from '../components/bits.jsx';
import Mic from '../components/Mic.jsx';
import { Timeline } from './CheckToday.jsx';
import { draftLetter } from '../lib/api.js';
import { listCases, deleteCase } from '../lib/storage.js';
import { DEMO_ANSWERS } from '../../shared/demoCase.js';
import { UI, pick, fillText } from '../config/strings.js';
import { tplLang } from '../config/languages.js';

/**
 * A letter with English / Hindi tabs, read-aloud, copy and share, plus:
 *  - edit it yourself (your edits are kept until you reset them);
 *  - say or type what should change, and the AI rewrites it (with a key).
 */
function LetterView({ ctx, kind }) {
  const { t, lang, c, ev, say, llmReady, sttReady, update, flash, onLangHint } = ctx;
  const [tab, setTab] = useState('en');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [change, setChange] = useState('');
  const build = kind === 'bank' ? bankComplaint : ombudsmanComplaint;
  const local = tplLang(lang); // 'hi' (Roman) or 'hd' (Devanagari)
  const tpl = useMemo(
    () => ({ en: build(c.facts, ev, 'en'), local: build(c.facts, ev, local === 'en' ? 'hi' : local), spoken: build(c.facts, ev, 'hi_deva') }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [c.facts, ev, local],
  );
  const ai = c.ai?.[kind];
  const aiFresh = ai && ai.factsKey === JSON.stringify(c.facts) && ai.today === ev.today;
  const edits = c.edits?.[kind] || {};
  const tabKey = lang === 'en' ? 'en' : tab;
  const generated = {
    en: aiFresh && ai.en ? ai.en : tpl.en.body,
    // The AI's Hindi is in Roman script, so the Devanagari mode keeps the template's Devanagari letter.
    hi: local === 'hi' && aiFresh && ai.hi ? ai.hi : tpl.local.body,
  };
  const letter = { en: edits.en ?? generated.en, hi: edits.hi ?? generated.hi };
  const shown = letter[tabKey];
  const edited = edits[tabKey] != null;

  async function redraft(instruction) {
    setBusy(true);
    const r = await draftLetter({
      kind,
      lang,
      facts: c.facts,
      evaluation: summarize(ev),
      template: { en: tpl.en.body, hi: tpl.local.body },
      ...(instruction ? { instruction, current: letter.en } : {}),
    });
    setBusy(false);
    if (r?.en) {
      const nextEdits = { ...(c.edits || {}) };
      delete nextEdits[kind]; // the rewrite starts from the current letter, so it replaces the edits
      update({ ai: { ...(c.ai || {}), [kind]: { en: r.en, hi: r.hi, hi_deva: r.hi_deva, factsKey: JSON.stringify(c.facts), today: ev.today } }, edits: nextEdits });
      setChange('');
    } else flash(r?.message || r?.error || 'AI draft failed; the template letter is shown.');
  }

  const saveEdit = () => {
    update({ edits: { ...(c.edits || {}), [kind]: { ...edits, [tabKey]: draft } } });
    setEditing(false);
  };
  const resetEdit = () => {
    const rest = { ...edits };
    delete rest[tabKey];
    update({ edits: { ...(c.edits || {}), [kind]: rest } });
  };

  const readAloud = () => {
    if (lang === 'en') say(letter.en);
    else say(aiFresh && ai.hi_deva ? ai.hi_deva : tpl.spoken.body);
  };

  return (
    <div className="stack">
      {lang !== 'en' && (
        <div className="tabs">
          <button className={tab === 'en' ? 'on' : ''} onClick={() => (setTab('en'), setEditing(false))}>{t('english')}</button>
          <button className={tab === 'hi' ? 'on' : ''} onClick={() => (setTab('hi'), setEditing(false))}>{t('hindi')}</button>
        </div>
      )}
      <div className="row">
        <SpeakButton lang={lang} onSpeak={readAloud} />
        <span className="spacer" />
        <CopyShare text={shown} title={tpl.en.subject} lang={lang} />
      </div>
      {editing ? (
        <div className="stack" style={{ gap: 8 }}>
          <textarea className="letter-edit" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus />
          <div className="row">
            <button className="btn sm" onClick={saveEdit}>{t('doneEditing')}</button>
          </div>
        </div>
      ) : (
        <div className="card letter">{shown}</div>
      )}
      <div className="small muted">{edited ? t('editedNote') : aiFresh ? t('aiNote') : t('templateNote')}</div>
      {!editing && (
        <div className="row">
          <button className="btn sm secondary" onClick={() => (setDraft(shown), setEditing(true))}>{t('editLetter')}</button>
          {edited && <button className="btn sm ghost" onClick={resetEdit}>{t('resetLetter')}</button>}
        </div>
      )}
      <div className="card stack" style={{ gap: 8 }}>
        <b className="small">{t('changeAsk')}</b>
        {llmReady ? (
          <>
            <textarea style={{ minHeight: 60 }} value={change} placeholder={t('changePlaceholder')} onChange={(e) => setChange(e.target.value)} />
            <div className="row">
              <button className="btn sm" disabled={busy || !change.trim()} onClick={() => redraft(change.trim())}>
                {busy ? t('aiDrafting') : t('applyChange')}
              </button>
              <button className="btn sm secondary" disabled={busy} onClick={() => redraft()}>
                {t('aiDraft')}
              </button>
            </div>
            {sttReady && <Mic lang={lang} sttReady compact onLangHint={onLangHint} onText={(tx) => setChange((p) => (p ? p + ' ' : '') + tx)} />}
          </>
        ) : (
          <div className="small muted">{t('needKeyForChange')}</div>
        )}
      </div>
    </div>
  );
}

function summarize(ev) {
  return {
    today: ev.today,
    step: ev.step,
    lateFeeWrong: ev.lateFeeWrong,
    verdict: ev.verdict,
    timeline: ev.timeline,
    rules: ev.results.map((r) => ({ id: r.id, status: r.status, message: r.message.en, source: `${r.source.name}, ${r.para}` })),
  };
}

export function Letter({ ctx }) {
  const { t, L, lang, c, ev, go, markSent, simulate31, today, say, date } = ctx;
  const spoke = useRef(false);
  const [num, setNum] = useState(c.facts.bankComplaintNumber || '');
  const [sentDate, setSentDate] = useState(c.facts.bankComplaintDate || today);
  useEffect(() => {
    if (spoke.current) return;
    spoke.current = true;
    say('letterIntro');
  }, [say]);
  const issuer = c.facts.issuer || pick({ en: 'the bank', hi: 'bank', hd: 'बैंक' }, lang);

  return (
    <>
      <h2>{t('letterTitle')}</h2>
      {!c.facts.complainedToBank && (
        <div className="card stack" style={{ gap: 6 }}>
          <h3>📮 {t('sendHowTitle')}</h3>
          <div className="small" style={{ whiteSpace: 'pre-line' }}>{fillText(L(UI.sendHowBody), { issuer })}</div>
        </div>
      )}
      {c.goodwill && ev.verdict === 'allowed' && <div className="banner warn small">{t('todayGoodwill')}</div>}
      <LetterView ctx={ctx} kind="bank" />
      <div className="card stack">
        <h3>{t('sentTitle')}</h3>
        {c.facts.complainedToBank ? (
          <div className="small">
            ✓ {t('sentOn')} {date(c.facts.bankComplaintDate, true)}
            {c.facts.bankComplaintNumber ? ` · #${c.facts.bankComplaintNumber}` : ''}
          </div>
        ) : (
          <>
            <label className="field">
              {t('complaintNo')}
              <input type="text" value={num} onChange={(e) => setNum(e.target.value)} placeholder="e.g. DB-CC-2611-48213" />
            </label>
            <label className="field">
              {t('complaintDate')}
              <input type="date" value={sentDate} max={today} onChange={(e) => setSentDate(e.target.value)} />
            </label>
            <button className="btn secondary" onClick={() => markSent({ number: num.trim(), date: sentDate })}>✓ {t('markSent')}</button>
          </>
        )}
      </div>
      <div className="card stack" style={{ gap: 6 }}>
        <div className="small muted">{t('noReplyHint')}</div>
        {ctx.sttReady && <Mic lang={lang} sttReady compact onLangHint={ctx.onLangHint} onText={() => {}} />}
      </div>
      <button className="btn big accent" onClick={simulate31}>{t('simulate')}</button>
      {ev.step === 'wait' && (
        <button className="btn ghost" onClick={() => go('today')}>
          {t('timeline')} →
        </button>
      )}
    </>
  );
}

const HELP = { reliefSought: UI.reliefHelp, address: UI.addressHelp };

/** One Ombudsman detail: type or say it, Enter or Save, checked before it is kept. */
function DetailField({ k, ctx }) {
  const { t, L, lang, c, updateFacts, sttReady, today, say, onLangHint } = ctx;
  const [v, setV] = useState(c.facts[k] || '');
  const [err, setErr] = useState(null);
  const [saved, setSaved] = useState(false);
  const save = () => {
    const r = checkField(k, v, { today });
    if (!r.ok) {
      setErr(r.error);
      say(r.error);
      return;
    }
    updateFacts({ [k]: r.value });
    setSaved(true);
  };
  return (
    <div className="stack" style={{ gap: 6 }}>
      <label className="field">
        <span>{L(FIELD_LABELS[k] || { en: k })}</span>
        {HELP[k] && <span className="small muted">{L(HELP[k])}</span>}
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input
            type={k === 'bankComplaintDate' ? 'date' : 'text'}
            max={k === 'bankComplaintDate' ? today : undefined}
            value={v}
            onChange={(e) => (setV(e.target.value), setErr(null), setSaved(false))}
            onKeyDown={(e) => e.key === 'Enter' && save()}
          />
          <button type="button" className="btn sm" disabled={!String(v).trim()} onClick={save}>
            {saved ? '✓' : t('save')}
          </button>
        </div>
      </label>
      <FieldMsg msg={err} lang={lang} />
      {c.demo && DEMO_ANSWERS[k] && (
        <button type="button" className="btn sm secondary" style={{ alignSelf: 'flex-start' }} onClick={() => (setV(DEMO_ANSWERS[k]), updateFacts({ [k]: DEMO_ANSWERS[k] }))}>
          {t('useDemo')}: {DEMO_ANSWERS[k]}
        </button>
      )}
      {sttReady && k !== 'bankComplaintDate' && <Mic lang={lang} sttReady compact onLangHint={onLangHint} onText={(tx) => (setV((p) => (p ? p + ' ' : '') + tx), setSaved(false))} />}
    </div>
  );
}

export function Ombudsman({ ctx }) {
  const { t, lang, ev, say, go, simulate31, date } = ctx;
  const tl = ev.timeline;
  const spoke = useRef(false);

  useEffect(() => {
    if (spoke.current) return;
    spoke.current = true;
    if (ev.step === 'ombudsman') say('omb', { days: tl.daysLeft, last: lang === 'en' ? date(tl.lastDay, true) : fmtDate(tl.lastDay, 'deva') });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (ev.step === 'blocked')
    return (
      <>
        <h2>{t('blockedTitle')}</h2>
        <div className="card rule red">{fillText(t('blockedBody'), { reason: pick(ev.nonMaintainable, lang) })}</div>
        <button className="btn secondary" onClick={() => go('check')}>{t('checkTitle')}</button>
      </>
    );

  if (ev.step === 'complain')
    return (
      <>
        <h2>{t('ombTitle')}</h2>
        <div className="card rule amber">{t('bankFirstBody')}</div>
        <button className="btn" onClick={() => go('letter')}>{t('seeLetter')}</button>
      </>
    );

  if (ev.step === 'wait')
    return (
      <>
        <h2>{t('waitTitle')}</h2>
        <div className="card today stack">
          <div className="big-num">{tl.daysToDeadline}</div>
          <div>{fillText(t('waitBig'), { date: date(tl.deadline, true) })}</div>
        </div>
        <Timeline ev={ev} ctx={ctx} />
        <div className="card stack" style={{ gap: 6 }}>
          <div className="small muted">{t('noReplyHint')}</div>
          {ctx.sttReady && <Mic lang={lang} sttReady compact onLangHint={ctx.onLangHint} onText={() => {}} />}
        </div>
        <button className="btn big accent" onClick={simulate31}>{t('simulate')}</button>
      </>
    );

  if (ev.step === 'closed' || ev.step === 'resolved')
    return (
      <>
        <h2>{t(ev.step === 'closed' ? 'closedTitle' : 'resolvedTitle')}</h2>
        <Timeline ev={ev} ctx={ctx} />
      </>
    );

  // step === 'ombudsman'
  const need = ev.missingForOmbudsman;
  return (
    <>
      <h2>{t('ombTitle')}</h2>
      <div className="card today row">
        <div className="big-num">{tl.daysLeft}</div>
        <div className="spacer">
          <div style={{ fontWeight: 800 }}>{t('daysLeft')}</div>
          <div className="muted">
            {t('lastDay')}: {date(tl.lastDay, true)}
          </div>
        </div>
      </div>
      <div className="small muted">{fillText(t('ombSummary'), { complaint: date(tl.complaintDate, true), deadline: date(tl.deadline, true) })}</div>
      {need.length > 0 && (
        <div className="card stack">
          <b>{t('stillNeeded')}</b>
          {need.map((k) => (
            <DetailField key={k} k={k} ctx={ctx} />
          ))}
        </div>
      )}
      <LetterView ctx={ctx} kind="omb" />
      <a className="btn big" href="https://cms.rbi.org.in" target="_blank" rel="noreferrer" style={{ textAlign: 'center', textDecoration: 'none' }}>
        {t('openCms')} ↗
      </a>
      <Timeline ev={ev} ctx={ctx} />
    </>
  );
}

const STATUS = { complain: 'stComplain', wait: 'stWait', ombudsman: 'stOmb', closed: 'stClosed', resolved: 'stResolved', blocked: 'stBlocked' };

export function Cases({ ctx }) {
  const { t, openCase, startNew, date } = ctx;
  const [list, setList] = useState(listCases());
  return (
    <>
      <h2>{t('myCases')}</h2>
      <p className="small muted">{t('casesNote')}</p>
      {list.length === 0 && <p className="muted">{t('noCases')}</p>}
      <div className="stack">
        {list.map((k) => {
          const e = evaluate(k.facts, rulesBook, addDays(k.baseToday, k.simDays || 0));
          const open = e.missingForBank.filter((x) => !(k.skipped || []).includes(x));
          const status = k.stopped ? 'stStopped' : !k.extractedBy || open.length ? 'stNotFinished' : STATUS[e.step] || 'stNotFinished';
          return (
            <div key={k.id} className="card stack" style={{ gap: 6 }}>
              <div className="row">
                <b className="spacer">
                  {k.facts.issuer || '—'}
                  {k.demo ? ` (${t('demoTag')})` : ''}
                </b>
                <span className="small muted">{date((k.updatedAt || '').slice(0, 10), true)}</span>
              </div>
              <div className="small">
                <span className={`pill ${status === 'stNotFinished' ? 'amber' : status === 'stStopped' ? 'grey' : 'green'}`}>{t(status)}</span>
              </div>
              <div className="small muted">
                {(k.story || '').slice(0, 110)}
                {(k.story || '').length > 110 ? '…' : ''}
              </div>
              <div className="row">
                <button className="btn sm" onClick={() => openCase(k)}>{t('open')}</button>
                <button
                  className="btn sm ghost"
                  onClick={() => {
                    deleteCase(k.id);
                    setList(listCases());
                  }}
                >
                  {t('delete')}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <button className="btn big" onClick={startNew}>+ {t('newCase')}</button>
    </>
  );
}
