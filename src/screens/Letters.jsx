import { useEffect, useMemo, useRef, useState } from 'react';
import rulesBook from '../../shared/rules.json';
import { bankComplaint, ombudsmanComplaint, documentsFor } from '../../shared/templates.js';
import { fmtDate } from '../../shared/dates.js';
import { evaluate, FIELD_LABELS } from '../../shared/engine.js';
import { checkField, typedMobile } from '../../shared/numbers.js';
import { routeDetails } from '../../shared/route.js';
import { maskSensitive } from '../../shared/mask.js';
import banksDoc from '../../shared/banks.json';
import contactsDoc from '../../shared/contacts.json';
import { bankContact, cleanEmail } from '../../shared/contacts.js';
import { SpeakButton, CopyShare, FieldMsg, Spoken, useSpokenNow, Countdown, openGmailByVoice } from '../components/bits.jsx';
import { SayChips } from '../components/VoiceNav.jsx';
import { useVoiceActions } from '../lib/voiceCommands.js';
import Icon from '../components/Icon.jsx';
import { caseToday, showCountdown } from '../lib/flow.js';
import Mic from '../components/Mic.jsx';
import { Timeline, Reminders } from './CheckToday.jsx';
import { draftLetter, errorText, unverifiedText } from '../lib/api.js';
import { listCases, deleteCase } from '../lib/storage.js';
import { DEMO_ANSWERS } from '../../shared/demoCase.js';
import { UI, pick, fillText } from '../config/strings.js';
import { tplLang } from '../config/languages.js';

/**
 * Who the email goes to. For the bank letter it starts with the bank's complaint address, copied from the
 * bank's own website (shared/contacts.json, with the source and date shown); the user can change it. For a
 * bank not in that list, or the Ombudsman letter, the user types an address. Saved with the case.
 */
function SendTo({ ctx, kind, contact, value, setValue }) {
  const { t, L, c, date } = ctx;
  const typed = value.trim();
  const bad = typed && !cleanEmail(typed);
  const fromList = !!contact?.email && typed.toLowerCase() === contact.email.toLowerCase();
  const formOnly = !!contact?.form && !typed;
  let hint = null;
  if (kind === 'omb') hint = t('sendToOmb');
  else if (fromList) hint = fillText(t('sendToFrom'), { issuer: contact.issuer, date: date(contact.checked, true) });
  else if (formOnly) hint = fillText(t('sendToForm'), { issuer: contact.issuer });
  else if (!cleanEmail(typed)) hint = fillText(t('sendToNone'), { statement: L(documentsFor(c.facts).statement) });
  return (
    <div className="send-to" data-send-to={kind}>
      <label className="field">
        {t('sendTo')}
        <input type="email" inputMode="email" autoComplete="off" spellCheck={false} value={value} onChange={(e) => setValue(e.target.value)} placeholder="name@bank.in" />
      </label>
      {bad && <div className="banner small warn">{t('sendToBad')}</div>}
      {hint && (
        <div className="small muted">
          {hint}
          {(fromList || formOnly) && (
            <>
              {' '}
              <a href={contact.source} target="_blank" rel="noreferrer">{t('source')}</a>
            </>
          )}
        </div>
      )}
      {formOnly && (
        <a className="btn sm secondary" href={contact.form} target="_blank" rel="noreferrer" data-bank-form>
          {t('openForm')}
          <Icon name="external" size={16} />
        </a>
      )}
      {contact?.escalate && (
        <div className="small muted">
          {fillText(t('sendToEscalate'), { email: contact.escalate })}{' '}
          <a href={contact.escalateSource} target="_blank" rel="noreferrer">{t('source')}</a>
        </div>
      )}
    </div>
  );
}

/**
 * A letter with English / Hindi tabs, read-aloud, copy and share, plus:
 *  - edit it yourself (your edits are kept until you reset them);
 *  - say or type what should change, and the AI rewrites it (with a key).
 */
function LetterView({ ctx, kind, micOn = true, hint = null }) {
  const { t, lang, c, ev, say, llmReady, sttReady, update, flash, onLangHint } = ctx;
  const [tab, setTab] = useState('en');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [change, setChange] = useState('');
  const now = useSpokenNow();
  const contact = kind === 'bank' ? bankContact(c.facts, banksDoc, contactsDoc) : null;
  const sendTo = c.sendTo?.[kind] ?? contact?.email ?? '';
  const setSendTo = (v) => {
    const m = maskSensitive(v);
    if (m.found.length) ctx.noteMasked(m.found);
    update({ sendTo: { ...(c.sendTo || {}), [kind]: m.text } });
  };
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
    } else if (r?.error === 'unverified_details') flash(ctx.L(unverifiedText(r.problems)), 9000);
    else flash(ctx.L(errorText(r, 'draft')), 7000);
  }

  const saveEdit = () => {
    // Edits are stored and shared, so they get the same masking as everything else.
    const m = maskSensitive(draft);
    if (m.found.length) ctx.noteMasked(m.found);
    update({ edits: { ...(c.edits || {}), [kind]: { ...edits, [tabKey]: m.text } } });
    setEditing(false);
  };
  const resetEdit = () => {
    const rest = { ...edits };
    delete rest[tabKey];
    update({ edits: { ...(c.edits || {}), [kind]: rest } });
  };

  const readAloud = () => {
    if (lang === 'en') say(letter.en, {}, { id: 'letter-' + kind });
    else say(aiFresh && ai.hi_deva ? ai.hi_deva : tpl.spoken.body, {}, { id: 'letter-' + kind });
  };

  // Spoken commands for the letter: "letter padho", "Gmail kholo", "copy karo", "letter dikhao".
  const sheet = useRef(null);
  const subject = (tabKey === 'en' ? tpl.en : tpl.local).subject || tpl.en.subject;
  useVoiceActions({
    readLetter: readAloud,
    showLetter: () => sheet.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    gmail: () => {
      if (openGmailByVoice(shown, subject, sendTo)) flash(t('emailNote'), 7000);
      else say(UI.tapGmail, {}, { id: 'tapGmail' });
    },
    copy: () => {
      navigator.clipboard
        .writeText(shown)
        .then(() => flash(t('copied')))
        .catch(() => say(UI.tapCopy, {}, { id: 'tapCopy' }));
    },
  });

  return (
    <div className="stack">
      {lang !== 'en' && (
        <div className="tabs">
          <button className={tab === 'en' ? 'on' : ''} onClick={() => (setTab('en'), setEditing(false))}>{t('english')}</button>
          <button className={tab === 'hi' ? 'on' : ''} onClick={() => (setTab('hi'), setEditing(false))}>{t('hindi')}</button>
        </div>
      )}
      <SendTo ctx={ctx} kind={kind} contact={contact} value={sendTo} setValue={setSendTo} />
      <div className="letter-actions">
        <SpeakButton lang={lang} onSpeak={readAloud} />
        <CopyShare text={shown} title={subject} lang={lang} to={sendTo} onEmail={() => flash(t('emailNote'), 7000)} />
      </div>
      {editing ? (
        <div className="stack" style={{ gap: 8 }}>
          <textarea className="letter-edit" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus />
          <div className="row">
            <button className="btn sm" onClick={saveEdit}>{t('doneEditing')}</button>
          </div>
        </div>
      ) : (
        <div ref={sheet} className={`card letter ${now?.id === 'letter-' + kind ? 'speaking-block' : ''}`}>{shown}</div>
      )}
      <div className="small muted">{edited ? t('editedNote') : aiFresh ? t('aiNote') : t('templateNote')}</div>
      {!editing && (
        <div className="row">
          <button className="btn sm secondary" onClick={() => (setDraft(shown), setEditing(true))}>
            <Icon name="edit" size={16} />
            {t('editLetter')}
          </button>
          {edited && <button className="btn sm ghost" onClick={resetEdit}>{t('resetLetter')}</button>}
        </div>
      )}
      <div className="card stack" style={{ gap: 8 }}>
        <b className="small">{t('changeAsk')}</b>
        {hint && <div className="small muted">{hint}</div>}
        {llmReady ? (
          <>
            <textarea style={{ minHeight: 60 }} value={change} placeholder={t('changePlaceholder')} onChange={(e) => setChange(e.target.value)} />
            <div className="row">
              <button className="btn sm" disabled={busy || !change.trim()} onClick={() => redraft(change.trim())}>
                <Icon name="sparkle" size={16} />
                {busy ? t('aiDrafting') : t('applyChange')}
              </button>
              <button className="btn sm secondary" disabled={busy} onClick={() => redraft()}>
                <Icon name="sparkle" size={16} />
                {t('aiDraft')}
              </button>
            </div>
          </>
        ) : (
          <div className="small muted">{t('needKeyForChange')}</div>
        )}
        {/* The screen's one mic: spoken commands ("Koi jawab nahi aaya") are handled first; anything else is a change request. */}
        {sttReady && micOn && (
          <>
            <Mic lang={lang} sttReady compact say={say} onLangHint={onLangHint} onText={(tx) => (llmReady ? setChange((p) => (p ? p + ' ' : '') + tx) : flash(t('needKeyForChange')))} />
            <SayChips chips={kind === 'bank' ? ['cmdRead', 'cmdGmail', 'cmdSent'] : ['cmdRead', 'cmdGmail']} lang={lang} />
          </>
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
    failedTxn: ev.failedTxn,
    verdict: ev.verdict,
    timeline: ev.timeline,
    rules: ev.results.map((r) => ({ id: r.id, status: r.status, message: r.message.en, source: `${r.source.name}, ${r.para}` })),
  };
}

export function Letter({ ctx }) {
  const { t, L, lang, c, ev, go, markSent, simulate31, today, say, date } = ctx;
  const spoke = useRef(false);
  // With a mic, the intro is short and the spoken commands follow ("'letter padho' boliye"); without one,
  // it points at the Listen button as before.
  const introKey = ctx.sttReady ? 'letterIntroShort' : 'letterIntro';
  const [num, setNum] = useState(c.facts.bankComplaintNumber || '');
  const [sentDate, setSentDate] = useState(c.facts.bankComplaintDate || today);
  useEffect(() => {
    if (spoke.current) return;
    spoke.current = true;
    say(introKey, {}, { then: UI.pLetter });
  }, [say]);
  const sent = () => markSent({ number: num.trim(), date: sentDate });
  useVoiceActions({ sent: c.facts.complainedToBank ? undefined : sent });
  const issuer = c.facts.issuer || pick({ en: 'the bank', hi: 'bank', hd: 'बैंक' }, lang);

  return (
    <>
      <h2>{t('letterTitle')}</h2>
      <Spoken id={introKey} as="p" className="spoken-line small" text={t(introKey)} />
      {ctx.sttReady && <div className="prompt small" data-prompt>{t('pLetter')}</div>}
      {c.goodwill && ev.verdict === 'allowed' && <div className="banner warn small">{t('todayGoodwill')}</div>}
      <LetterView ctx={ctx} kind="bank" hint={t('noReplyHint')} />
      {!c.facts.complainedToBank && (
        <details className="card how" data-send-how>
          <summary>
            <Icon name="mail" size={20} />
            <b>{t('sendHowTitle')}</b>
          </summary>
          <div className="small" style={{ whiteSpace: 'pre-line', marginTop: 10 }}>
            {(() => {
              const docs = documentsFor(c.facts);
              const sep = lang === 'en' ? '; ' : ', ';
              return fillText(L(UI.sendHowBody), { issuer, statement: L(docs.statement), docs: (lang === 'en' ? docs.en : lang === 'hd' ? docs.hd : docs.hi).join(sep) });
            })()}
          </div>
        </details>
      )}
      <div className="card stack">
        <h3>{t('sentTitle')}</h3>
        {c.facts.complainedToBank ? (
          <div className="small">
            <span className="tick">✓</span> {t('sentOn')} {date(c.facts.bankComplaintDate, true)}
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
            <button className="btn big" onClick={sent}>
              <Icon name="check" size={22} stroke={2.6} />
              {t('markSent')}
            </button>
          </>
        )}
      </div>
      {ev.step === 'wait' && (
        <div className="card">
          <Reminders ev={ev} ctx={ctx} top={0} />
        </div>
      )}
      <button className="btn big secondary" onClick={simulate31}>
        <Icon name="forward" size={18} />
        {t('simulate')}
      </button>
      {ev.step === 'wait' && (
        <button className="btn ghost" onClick={() => go('today')}>
          {t('timeline')}
          <Icon name="next" size={18} stroke={2.4} />
        </button>
      )}
    </>
  );
}

const HELP = { reliefSought: UI.reliefHelp, address: UI.addressHelp };

/**
 * The Ombudsman details still needed, with ONE mic for all of them: say it all
 * in one go ("mera pata … 226001, aur late fee wapas chahiye") and each part
 * goes to its field (shared/route.js). Typing works per field. Every value is
 * checked before it is kept.
 */
function DetailsCard({ keys, ctx }) {
  const { t, L, lang, c, updateFacts, sttReady, today, say, onLangHint } = ctx;
  const shown = useRef(keys).current; // keep saved fields visible with a tick
  const [vals, setVals] = useState(() => Object.fromEntries(shown.map((k) => [k, c.facts[k] || ''])));
  const [errs, setErrs] = useState({});
  const [heard, setHeard] = useState('');
  const isSaved = (k) => !keys.includes(k);

  const save = (k, value = vals[k]) => {
    const r = checkField(k, value, { today });
    if (!r.ok) {
      setErrs((e) => ({ ...e, [k]: r.error }));
      return r.error;
    }
    setErrs((e) => ({ ...e, [k]: null }));
    setVals((v) => ({ ...v, [k]: r.value }));
    updateFacts({ [k]: r.value });
    return null;
  };

  const onVoice = (tx) => {
    setHeard(tx);
    const open = keys.filter((k) => k !== 'bankComplaintDate');
    const routed = routeDetails(tx, open);
    if (!Object.keys(routed).length) return false; // the mic re-asks
    setVals((v) => ({ ...v, ...routed }));
    const errsNow = Object.entries(routed).map(([k, val]) => [k, save(k, val)]).filter(([, e]) => e);
    if (errsNow.length) say(errsNow[0][1], {}, { id: 'err-' + errsNow[0][0] });
  };

  return (
    <div className="card stack">
      <b>{t('stillNeeded')}</b>
      {sttReady && (
        <div className="stack" style={{ gap: 4 }}>
          <div className="small muted">{t('detailsVoiceHint')}</div>
          <Mic lang={lang} sttReady compact roman say={say} showHeard={false} onLangHint={onLangHint} onText={onVoice} />
          {heard && <div className="small muted">“{heard}”</div>}
        </div>
      )}
      {shown.map((k) => (
        <div key={k} className="stack" style={{ gap: 6 }}>
          <label className="field">
            <span>
              {L(FIELD_LABELS[k] || { en: k })} {isSaved(k) && <span className="tick">✓</span>}
            </span>
            {HELP[k] && <span className="small muted">{L(HELP[k])}</span>}
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input
                type={k === 'bankComplaintDate' ? 'date' : k === 'mobile' ? 'tel' : 'text'}
                inputMode={k === 'mobile' ? 'numeric' : undefined}
                maxLength={k === 'mobile' ? 10 : undefined}
                max={k === 'bankComplaintDate' ? today : undefined}
                value={vals[k] ?? ''}
                onChange={(e) => (setVals((v) => ({ ...v, [k]: k === 'mobile' ? typedMobile(e.target.value) : e.target.value })), setErrs((x) => ({ ...x, [k]: null })))}
                onKeyDown={(e) => e.key === 'Enter' && save(k)}
              />
              <button type="button" className="btn sm" disabled={!String(vals[k] ?? '').trim()} onClick={() => save(k)}>
                {isSaved(k) && c.facts[k] === vals[k] ? '✓' : t('save')}
              </button>
            </div>
          </label>
          <FieldMsg msg={errs[k]} lang={lang} id={'err-' + k} />
          {c.demo && DEMO_ANSWERS[k] && !isSaved(k) && (
            <button type="button" className="btn sm secondary wrap" style={{ alignSelf: 'flex-start' }} onClick={() => save(k, DEMO_ANSWERS[k])}>
              {t('useDemo')}: {DEMO_ANSWERS[k]}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export function Ombudsman({ ctx }) {
  const { t, lang, ev, say, go, simulate31, date } = ctx;
  const tl = ev.timeline;
  const spoke = useRef(false);
  const detailsOpen = useRef(false);

  useEffect(() => {
    if (spoke.current) return;
    spoke.current = true;
    if (ev.step === 'ombudsman')
      say('omb', { days: tl.daysLeft, last: lang === 'en' ? date(tl.lastDay, true) : fmtDate(tl.lastDay, 'deva') }, { then: ev.missingForOmbudsman.length ? undefined : UI.pOmb });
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
          {ctx.sttReady && <Mic lang={lang} sttReady compact onLangHint={ctx.onLangHint} onText={() => ctx.flash(t('noReplyHint'))} />}
        </div>
        <button className="btn big secondary" onClick={simulate31}>
          <Icon name="forward" size={18} />
          {t('simulate')}
        </button>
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
  if (need.length > 0) detailsOpen.current = true; // keep the card (with ticks) after the last field is saved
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
      <Spoken id="omb" as="p" className="spoken-line" text={fillText(t('ombLine'), { days: tl.daysLeft, last: date(tl.lastDay, true) })} />
      <div className="small muted">{fillText(t('ombSummary'), { complaint: date(tl.complaintDate, true), deadline: date(tl.deadline, true) })}</div>
      {(need.length > 0 || detailsOpen.current) && <DetailsCard keys={need} ctx={ctx} />}
      <LetterView ctx={ctx} kind="omb" micOn={need.length === 0} />
      <a className="btn big" href="https://cms.rbi.org.in" target="_blank" rel="noreferrer" style={{ textAlign: 'center', textDecoration: 'none' }}>
        {t('openCms')}
        <Icon name="external" size={18} />
      </a>
      <div className="small muted" data-crpc>
        <b>{t('crpcTitle')}</b> {lang === 'hd' ? contactsDoc.rbi.crpc.hd : contactsDoc.rbi.crpc.en}{' '}
        <a href={contactsDoc.rbi.source} target="_blank" rel="noreferrer">{t('source')}</a>
      </div>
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
          const e = evaluate(k.facts, rulesBook, caseToday(k));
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
              {showCountdown(k, e) && <Countdown ev={e} t={t} date={date} />}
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
