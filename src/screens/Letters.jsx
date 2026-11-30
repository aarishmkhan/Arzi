import { useEffect, useMemo, useRef, useState } from 'react';
import { bankComplaint, ombudsmanComplaint } from '../../shared/templates.js';
import { fmtDate } from '../../shared/dates.js';
import { FIELD_LABELS } from '../../shared/engine.js';
import { SpeakButton, CopyShare } from '../components/bits.jsx';
import { Timeline } from './CheckToday.jsx';
import { draftLetter } from '../lib/api.js';
import { listCases, deleteCase } from '../lib/storage.js';
import { DEMO_ANSWERS } from '../../shared/demoCase.js';

/** Shows a letter with English / Hindi tabs, read-aloud, copy, share and optional AI redraft. */
function LetterView({ ctx, kind }) {
  const { t, lang, c, ev, say, llmReady, update, flash } = ctx;
  const [tab, setTab] = useState('en');
  const [busy, setBusy] = useState(false);
  const build = kind === 'bank' ? bankComplaint : ombudsmanComplaint;
  const tpl = useMemo(
    () => ({ en: build(c.facts, ev, 'en'), hi: build(c.facts, ev, 'hi'), hi_deva: build(c.facts, ev, 'hi_deva') }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [c.facts, ev],
  );
  const ai = c.ai?.[kind];
  const aiFresh = ai && ai.factsKey === JSON.stringify(c.facts) && ai.today === ev.today;
  const letter = {
    en: aiFresh && ai.en ? ai.en : tpl.en.body,
    hi: aiFresh && ai.hi ? ai.hi : tpl.hi.body,
  };
  const shown = lang === 'en' ? 'en' : tab;

  async function redraft() {
    setBusy(true);
    const r = await draftLetter({ kind, lang, facts: c.facts, evaluation: summarize(ev), template: { en: tpl.en.body, hi: tpl.hi.body } });
    setBusy(false);
    if (r?.en) update({ ai: { ...(c.ai || {}), [kind]: { en: r.en, hi: r.hi, hi_deva: r.hi_deva, factsKey: JSON.stringify(c.facts), today: ev.today } } });
    else flash(r?.message || r?.error || 'AI draft failed; the template letter is shown.');
  }

  const readAloud = () => {
    if (lang === 'hi') say(tpl.hi_deva.body, {}, aiFresh && ai.hi_deva ? ai.hi_deva : tpl.hi_deva.body);
    else say(letter.en);
  };

  return (
    <div className="stack">
      {lang !== 'en' && (
        <div className="tabs">
          <button className={tab === 'en' ? 'on' : ''} onClick={() => setTab('en')}>{t('english')}</button>
          <button className={tab === 'hi' ? 'on' : ''} onClick={() => setTab('hi')}>{t('hindi')}</button>
        </div>
      )}
      <div className="row">
        <SpeakButton lang={lang} onSpeak={readAloud} />
        <span className="spacer" />
        <CopyShare text={letter[shown]} title={tpl.en.subject} lang={lang} />
      </div>
      <div className="card letter">{letter[shown]}</div>
      <div className="small muted">{aiFresh ? t('aiNote') : t('templateNote')}</div>
      {llmReady && (
        <button className="btn sm secondary" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={redraft}>
          {busy ? t('aiDrafting') : t('aiDraft')}
        </button>
      )}
      <div className="banner info small">✋ {t('youSend')}</div>
    </div>
  );
}

function summarize(ev) {
  return {
    today: ev.today,
    step: ev.step,
    lateFeeWrong: ev.lateFeeWrong,
    timeline: ev.timeline,
    rules: ev.results.map((r) => ({ id: r.id, status: r.status, message: r.message.en, source: `${r.source.name}, ${r.para}` })),
  };
}

export function Letter({ ctx }) {
  const { t, lang, c, ev, go, markSent, simulate31, today, say } = ctx;
  const spoke = useRef(false);
  const [num, setNum] = useState(c.facts.bankComplaintNumber || '');
  const [date, setDate] = useState(c.facts.bankComplaintDate || today);
  useEffect(() => {
    if (spoke.current) return;
    spoke.current = true;
    say(lang === 'hi' ? '' : 'Here is your complaint letter. Tap read aloud to hear it.', {}, 'यह आपका शिकायत पत्र है। सुनने के लिए सुनिए दबाइए।');
  }, [lang, say]);

  return (
    <>
      <h2>{t('letterTitle')}</h2>
      <LetterView ctx={ctx} kind="bank" />
      <div className="card stack">
        <h3>{t('sentTitle')}</h3>
        {c.facts.complainedToBank ? (
          <div className="small">
            ✓ {lang === 'hi' ? 'Bheja gaya' : 'Sent'} {fmtDate(c.facts.bankComplaintDate, lang === 'hi' ? 'hi' : 'en')}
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
              <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
            </label>
            <button className="btn secondary" onClick={() => markSent({ number: num.trim(), date })}>✓ {t('markSent')}</button>
          </>
        )}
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

export function Ombudsman({ ctx }) {
  const { t, lang, c, ev, say, go, updateFacts, simulate31 } = ctx;
  const tl = ev.timeline;
  const spoke = useRef(false);
  const S = lang === 'hi' ? 'hi' : 'en';

  useEffect(() => {
    if (spoke.current) return;
    spoke.current = true;
    if (ev.step === 'ombudsman') say('omb', { days: tl.daysLeft, last: fmtDate(tl.lastDay, lang === 'hi' ? 'deva' : 'enLong') });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (ev.step === 'blocked')
    return (
      <>
        <h2>{t('blockedTitle')}</h2>
        <div className="card rule red">
          {lang === 'hi'
            ? `Ombudsman yeh case nahi le sakta: ${ev.nonMaintainable.hi}. Arzi iske liye Ombudsman complaint nahi banayegi. Aap bank se baat jaari rakh sakte hain, ya kisi vakil se salah le sakte hain.`
            : `The Ombudsman cannot take this case: ${ev.nonMaintainable.en}. Arzi will not draft an Ombudsman complaint for it. You can keep pursuing the bank, or take advice from a lawyer.`}
        </div>
        <button className="btn secondary" onClick={() => go('check')}>{t('checkTitle')}</button>
      </>
    );

  if (ev.step === 'complain')
    return (
      <>
        <h2>{t('ombTitle')}</h2>
        <div className="card rule amber">{lang === 'hi' ? 'Pehle bank ko complaint kariye. Ombudsman uske 30 din baad.' : 'Complain to the bank first. The Ombudsman comes 30 days after that.'}</div>
        <button className="btn" onClick={() => go('letter')}>{t('seeLetter')}</button>
      </>
    );

  if (ev.step === 'wait')
    return (
      <>
        <h2>{t('waitTitle')}</h2>
        <div className="card today stack">
          <div className="big-num">{tl.daysToDeadline}</div>
          <div>{lang === 'hi' ? `din, ${fmtDate(tl.deadline, 'hi')} tak bank ka jawab aana chahiye.` : `days until the bank's deadline, ${fmtDate(tl.deadline, 'en')}.`}</div>
        </div>
        <Timeline ev={ev} lang={lang} t={t} />
        <button className="btn big accent" onClick={simulate31}>{t('simulate')}</button>
      </>
    );

  if (ev.step === 'closed' || ev.step === 'resolved')
    return (
      <>
        <h2>{t(ev.step === 'closed' ? 'closedTitle' : 'resolvedTitle')}</h2>
        <Timeline ev={ev} lang={lang} t={t} />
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
            {t('lastDay')}: {fmtDate(tl.lastDay, S)}
          </div>
        </div>
      </div>
      <div className="small muted">
        {lang === 'hi'
          ? `Bank ko complaint ${fmtDate(tl.complaintDate, 'hi')} ko, 30 din ${fmtDate(tl.deadline, 'hi')} ko poore hue, koi jawab nahi.`
          : `Complained to the bank on ${fmtDate(tl.complaintDate, 'en')}; its 30 days ended ${fmtDate(tl.deadline, 'en')} with no reply.`}
      </div>
      {need.length > 0 && (
        <div className="card stack">
          <b>{t('stillNeeded')}</b>
          {need.map((k) => (
            <label key={k} className="field">
              {FIELD_LABELS[k]?.[lang === 'hi' ? 'hi' : 'en'] || k}
              <input
                type={k === 'bankComplaintDate' ? 'date' : 'text'}
                defaultValue={c.facts[k] || ''}
                onBlur={(e) => e.target.value.trim() && updateFacts({ [k]: e.target.value.trim() })}
              />
              {c.demo && DEMO_ANSWERS[k] && (
                <button type="button" className="btn sm secondary" style={{ alignSelf: 'flex-start' }} onClick={() => updateFacts({ [k]: DEMO_ANSWERS[k] })}>
                  {t('useDemo')}: {DEMO_ANSWERS[k]}
                </button>
              )}
            </label>
          ))}
        </div>
      )}
      <LetterView ctx={ctx} kind="omb" />
      <a className="btn big" href="https://cms.rbi.org.in" target="_blank" rel="noreferrer" style={{ textAlign: 'center', textDecoration: 'none' }}>
        {t('openCms')} ↗
      </a>
      <Timeline ev={ev} lang={lang} t={t} />
    </>
  );
}

export function Cases({ ctx }) {
  const { t, lang, openCase, startNew } = ctx;
  const [list, setList] = useState(listCases());
  return (
    <>
      <h2>{t('myCases')}</h2>
      {list.length === 0 && <p className="muted">{t('noCases')}</p>}
      <div className="stack">
        {list.map((k) => (
          <div key={k.id} className="card stack" style={{ gap: 6 }}>
            <div className="row">
              <b className="spacer">
                {k.facts.issuer || '—'}
                {k.demo ? ' (demo)' : ''}
              </b>
              <span className="small muted">{fmtDate((k.updatedAt || '').slice(0, 10), lang === 'hi' ? 'hi' : 'en')}</span>
            </div>
            <div className="small muted">{(k.story || '').slice(0, 110)}{(k.story || '').length > 110 ? '…' : ''}</div>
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
        ))}
      </div>
      <button className="btn big" onClick={startNew}>+ {t('newCase')}</button>
    </>
  );
}
