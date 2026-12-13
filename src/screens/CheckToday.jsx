import { useEffect, useRef, useState } from 'react';
import { StatusPill, SpeakButton, Spoken, useSpokenNow, toneOf } from '../components/bits.jsx';
import Icon from '../components/Icon.jsx';
import VoiceNav from '../components/VoiceNav.jsx';
import AnswerList from '../components/AnswerList.jsx';
import { useVoiceActions } from '../lib/voiceCommands.js';
import { fmtDate } from '../../shared/dates.js';
import { UI, pick, fillText } from '../config/strings.js';
import { reminderEvents, buildICS, REMINDER_TEXT } from '../../shared/reminders.js';
import { decisionTrace, TRACE_TEXT } from '../lib/trace.js';

const ORDER = { red: 0, amber: 1, green: 2, grey: 3 };

function RuleCard({ r, ctx, speaking }) {
  const { t, L, lang } = ctx;
  const [open, setOpen] = useState(false);
  return (
    <div className={`card rule tone-${toneOf(r.status, r.check)} ${speaking ? 'speaking-block' : ''}`}>
      <div>
        <StatusPill status={r.status} lang={lang} check={r.check} />
      </div>
      <h3>{L(r.title)}</h3>
      <div>{L(r.message)}</div>
      <button className="linkish small" style={{ alignSelf: 'flex-start' }} aria-expanded={open} onClick={() => setOpen(!open)}>
        {t('ruleAndSource')}
        <Icon name="down" size={16} stroke={2.4} style={{ transform: open ? 'rotate(180deg)' : 'none' }} />
      </button>
      {open && (
        <div className="small" style={{ marginTop: 6 }}>
          <div>{L(r.text)}</div>
          <div className="src" style={{ marginTop: 4 }}>
            {t('source')}: <a href={r.source.url} target="_blank" rel="noreferrer">{r.source.name}</a>, {r.para}. {t('inForce')} {t('from')} {fmtDate(r.effective_from, 'en')}
            {r.effective_to ? ` ${t('to')} ${fmtDate(r.effective_to, 'en')}` : ''}. ID: {r.id}
          </div>
        </div>
      )}
    </div>
  );
}

/** "How Arzi decided": the facts, the dated rule, the working, and what was AI vs Arzi's code. Closed until tapped. */
export function HowDecided({ ctx, open = false }) {
  const { t, lang, c, ev, health } = ctx;
  if (!c || !ev) return null;
  const tr = decisionTrace(c, ev, health, lang);
  return (
    <details className="card how small" data-how open={open || undefined}>
      <summary>
        <Icon name="search" size={20} />
        <b>{t('traceTitle')}</b>
      </summary>
      {tr.facts.length > 0 && (
        <>
          <div className="how-h">{t('traceFacts')}</div>
          <ul className="how-facts">
            {tr.facts.map((x) => (
              <li key={x.label}>
                <span className="muted">{x.label}:</span> <b>{x.value}</b>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="how-h">{t('traceRule')}</div>
      <div>{tr.rule}</div>
      <div className="how-h">{t('traceWorking')}</div>
      <ol className="how-steps">
        {tr.working.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ol>
      <div className="how-h">{t('traceWho')}</div>
      <ul className="how-who">
        {tr.parts.map((p) => (
          <li key={p.text}>
            <span className={`tag ${p.kind}`}>{pick(TRACE_TEXT.tag[p.kind], lang)}</span> {p.text}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function Checklist({ ctx }) {
  const { t, L, lang, ev, say, go } = ctx;
  const spoke = useRef(false);
  const next = () => go(ev.step === 'ombudsman' || ev.step === 'wait' ? 'omb' : 'today');
  // Change an earlier answer: back to the questions with that one asked again.
  const asked = ctx.c?.asked || [];
  const change = (k) => (ctx.update({ revisit: k }), go('missing'));
  useVoiceActions({ next, back: () => (asked.length ? change(asked[asked.length - 1]) : false) });
  const results = [...ev.results].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  // The deciding rule (late fee, or failed transaction) is the one read aloud.
  const late = ev.results.find((r) => r.check === 'lateFee' || r.check === 'failedTxn');

  // Speak the deciding rule and the next step only, not the whole screen.
  const speakAll = () => {
    const en = [];
    const hd = [];
    if (late) {
      en.push(late.message.en);
      hd.push(late.message.hd);
    }
    if (ev.step === 'complain') {
      const first = ctx.c?.facts?.product === 'credit_card' ? UI.bankFirstSay : UI.bankFirstSayAccount;
      en.push(first.en);
      hd.push(first.hd);
    }
    if (en.length) say({ en: en.join(' '), hd: hd.join(' ') }, {}, { id: 'check', then: UI.pCheck });
    else if (ctx.sttReady) say(UI.pCheck, {}, { id: 'prompt' });
  };

  const now = useSpokenNow();
  useEffect(() => {
    if (spoke.current) return;
    spoke.current = true;
    speakAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div className="row">
        <h2 className="spacer">{t('checkTitle')}</h2>
        <SpeakButton lang={lang} onSpeak={speakAll} />
      </div>
      <p className="muted small">{t('checkIntro')}</p>
      <div className="stack">
        {results.map((r) => (
          <RuleCard key={r.id} r={r} ctx={ctx} speaking={now?.id === 'check' && (r === late || (ev.step === 'complain' && r.check === 'bankFirst'))} />
        ))}
      </div>
      <HowDecided ctx={ctx} />
      <AnswerList ctx={ctx} asked={asked} onPick={change} />
      {ev.superseded.length > 0 && (
        <details className="card small">
          <summary>
            {t('notApplied')} ({ev.superseded.length})
          </summary>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
            {ev.superseded.map(({ rule, onDate }) => (
              <li key={rule.id} style={{ marginBottom: 6 }}>
                <b>{L({ ...rule.title, hd: rule.title.hd || rule.title.hi })}</b> ({rule.id}). {t('inForce')} {fmtDate(rule.effective_from, 'en')}
                {rule.effective_to ? ` – ${fmtDate(rule.effective_to, 'en')}` : ` ${t('onwards')}`}; {t('caseDated')} {fmtDate(onDate, 'en')}.
              </li>
            ))}
          </ul>
        </details>
      )}
      <button className="btn big" onClick={next}>
        {t('todayTitle')}
        <Icon name="next" size={20} stroke={2.4} />
      </button>
      <VoiceNav ctx={ctx} prompt={UI.pCheck} onYes={next} />
    </>
  );
}

export function Timeline({ ev, ctx }) {
  const { t, date } = ctx;
  const tl = ev.timeline;
  const today = ev.today;
  const items = [
    { d: tl.complaintDate, label: t(tl.planned ? 'tlToday' : 'tlComplained') },
    { d: tl.deadline, label: t('tlDeadline') },
    { d: tl.from, label: t('tlFrom') },
    { d: tl.lastDay, label: fillText(t('tlLast'), { n: tl.windowDays }) },
  ];
  return (
    <div className="card">
      <h3 style={{ marginBottom: 10 }}>{t('timeline')}</h3>
      <ul className="timeline">
        {items.map((it, i) => {
          const next = items[i + 1];
          const cls = today >= it.d && (!next || today < next.d) ? 'now' : today > it.d ? 'done' : '';
          return (
            <li key={i} className={cls}>
              <div className="d">{date(it.d, true)}</div>
              <div className="small muted">{it.label}</div>
            </li>
          );
        })}
      </ul>
      <Reminders ev={ev} ctx={ctx} />
    </div>
  );
}

/** Save the case's deadlines as a calendar file (.ics). Made in the browser; nothing is sent anywhere. */
export function Reminders({ ev, ctx, top = 12 }) {
  const { t, lang, c, date, flash } = ctx;
  const events = reminderEvents(ev, { issuer: c?.facts?.issuer, lang });
  if (!c || events.length === 0) return null;
  const save = () => {
    const ics = buildICS(events, { caseId: c.id });
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'arzi-reminders.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    flash?.(t('remindSaved'), 5000);
  };
  return (
    <div className="stack" style={{ gap: 6, marginTop: top }}>
      <button className="btn secondary" data-reminders onClick={save}>
        <Icon name="calendar" size={20} />
        {t('remindBtn')}
      </button>
      <div className="small muted">
        {fillText(t('remindOn'), { dates: events.map((e) => date(e.date, true)).join(', ') })}
        {ev.timeline.planned ? ` ${fillText(pick(REMINDER_TEXT.planned, lang), { date: date(ev.timeline.complaintDate, true) })}` : ''}
      </div>
    </div>
  );
}

export function Today({ ctx }) {
  const { t, lang, ev, c, say, go, date } = ctx;
  const spoke = useRef(false);
  const issuer = c.facts.issuer || pick({ en: 'the card company', hi: 'card company', hd: 'कार्ड कंपनी' }, lang);
  const issuerSpoken = c.facts.issuer || (lang === 'en' ? 'the card company' : 'कार्ड कंपनी');
  const tl = ev.timeline;
  const spokenDate = (iso) => fmtDate(iso, lang === 'en' ? 'enLong' : 'deva');

  const toLetter = ev.step === 'complain' || ev.step === 'wait';
  const next = () => go(toLetter ? 'letter' : 'omb');
  const prompt = toLetter ? UI.pTodayLetter : UI.pTodayOmb;
  useVoiceActions({ next, showLetter: toLetter ? next : undefined, readLetter: toLetter ? next : undefined });
  const line = () => {
    if (ev.step === 'complain') say('todayComplain', { issuer: issuerSpoken }, { then: prompt });
    else if (ev.step === 'wait') say('todayWait', { date: spokenDate(tl.deadline) }, { then: prompt });
    else if (ctx.sttReady) say(prompt, {}, { id: 'prompt' });
  };
  useEffect(() => {
    ctx.prefetchSay(ctx.sttReady ? 'letterIntroShort' : 'letterIntro', {}, { then: UI.pLetter }); // next screen's line, ready before the user taps
    if (spoke.current) return;
    spoke.current = true;
    line();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  let head;
  let sub;
  if (ev.step === 'complain') {
    head = fillText(t('todayComplainHead'), { issuer });
    sub = t('todayComplainSub');
  } else if (ev.step === 'wait') {
    head = fillText(t('todayWaitHead'), { date: date(tl.deadline, true) });
    sub = fillText(t('todayWaitSub'), { n: tl.daysToDeadline });
  } else {
    head = t(ev.step === 'ombudsman' ? 'ombTitle' : ev.step === 'blocked' ? 'blockedTitle' : ev.step === 'closed' ? 'closedTitle' : 'resolvedTitle');
    sub = '';
  }

  return (
    <>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <div className="eyebrow spacer">{t('todayTitle')}</div>
        <button className="speak" data-keep-speech aria-label={t('readAloud')} onClick={line}>
          <Icon name="speaker" size={18} />
        </button>
      </div>
      <div className="today stack">
        <Spoken id={ev.step === 'complain' ? 'todayComplain' : ev.step === 'wait' ? 'todayWait' : 'todayOther'} as="div" className="today-head" text={head} />
        {sub && <div className="lede">{sub}</div>}
      </div>
      {c.goodwill && ev.verdict === 'allowed' && <div className="banner warn small">{t('todayGoodwill')}</div>}
      <Timeline ev={ev} ctx={ctx} />
      <button className="btn big" onClick={next}>
        {t(toLetter ? 'seeLetter' : 'ombTitle')}
        <Icon name="next" size={20} stroke={2.4} />
      </button>
      <VoiceNav ctx={ctx} prompt={prompt} onYes={next} />
    </>
  );
}
