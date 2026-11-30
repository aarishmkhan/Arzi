import { useEffect, useRef, useState } from 'react';
import { StatusPill, SpeakButton } from '../components/bits.jsx';
import { fmtDate } from '../../shared/dates.js';

const ORDER = { red: 0, amber: 1, green: 2, grey: 3 };

function RuleCard({ r, lang, t }) {
  const [open, setOpen] = useState(false);
  const L = lang === 'hi' ? 'hi' : 'en';
  return (
    <div className={`card rule ${r.status}`}>
      <div className="row">
        <StatusPill status={r.status} lang={lang} />
        <h3 className="spacer">{r.title[L]}</h3>
      </div>
      <div style={{ marginTop: 6 }}>{r.message[L]}</div>
      <button className="linkish small" style={{ marginTop: 6 }} onClick={() => setOpen(!open)}>
        {open ? '▾' : '▸'} {lang === 'hi' ? 'Niyam aur srot' : 'Rule and source'}
      </button>
      {open && (
        <div className="small" style={{ marginTop: 6 }}>
          <div>{r.text[L]}</div>
          <div className="src" style={{ marginTop: 4 }}>
            {t('source')}: <a href={r.source.url} target="_blank" rel="noreferrer">{r.source.name}</a>, {r.para}. {t('inForce')} {t('from')}{' '}
            {fmtDate(r.effective_from, 'en')}
            {r.effective_to ? ` ${t('to')} ${fmtDate(r.effective_to, 'en')}` : ''}. ID: {r.id}
          </div>
        </div>
      )}
    </div>
  );
}

export function Checklist({ ctx }) {
  const { t, lang, ev, say, go } = ctx;
  const spoke = useRef(false);
  const results = [...ev.results].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const late = ev.results.find((r) => r.check === 'lateFee');

  const speakAll = () => {
    const parts = [];
    if (late) parts.push(lang === 'hi' ? late.message.hi_deva : late.message.en);
    if (ev.step === 'complain') parts.push(lang === 'hi' ? 'पहले कार्ड कंपनी को शिकायत करनी होगी।' : 'You must complain to the card company first.');
    say(parts.join(' '), {}, parts.join(' '));
  };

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
      <p className="muted small">
        {lang === 'hi'
          ? 'Har niyam RBI ke text se hai, tareekh ke saath. Jaanch code karta hai, AI nahi.'
          : "Every rule comes from RBI's own text, with its dates. Plain code checks them, not AI."}
      </p>
      <div className="stack">
        {results.map((r) => (
          <RuleCard key={r.id} r={r} lang={lang} t={t} />
        ))}
      </div>
      {ev.superseded.length > 0 && (
        <details className="card small">
          <summary>{t('notApplied')} ({ev.superseded.length})</summary>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
            {ev.superseded.map(({ rule, onDate }) => (
              <li key={rule.id} style={{ marginBottom: 6 }}>
                <b>{rule.title[lang === 'hi' ? 'hi' : 'en']}</b> ({rule.id}). {t('inForce')} {fmtDate(rule.effective_from, 'en')}
                {rule.effective_to ? ` – ${fmtDate(rule.effective_to, 'en')}` : ' onwards'}; {lang === 'hi' ? 'is case ki tareekh' : 'this case is dated'} {fmtDate(onDate, 'en')}.
              </li>
            ))}
          </ul>
        </details>
      )}
      <button className="btn big" onClick={() => go(ev.step === 'ombudsman' || ev.step === 'wait' ? 'omb' : 'today')}>
        {t('todayTitle')} →
      </button>
    </>
  );
}

export function Timeline({ ev, lang, t }) {
  const tl = ev.timeline;
  const S = lang === 'hi' ? 'hi' : 'en';
  const today = ev.today;
  const items = [
    {
      d: tl.complaintDate,
      label: tl.planned ? (lang === 'hi' ? 'Aaj: bank/card company ko complaint' : 'Today: complain to the bank/card company') : lang === 'hi' ? 'Bank ko complaint ki' : 'Complained to the bank',
    },
    { d: tl.deadline, label: lang === 'hi' ? 'Bank ke jawab ki aakhri tareekh (30 din)' : "Bank's deadline to reply (30 days)" },
    { d: tl.from, label: lang === 'hi' ? 'Ombudsman ke paas ja sakte hain' : 'You can go to the Ombudsman from' },
    { d: tl.lastDay, label: lang === 'hi' ? `Ombudsman ki aakhri tareekh (${tl.windowDays} din)` : `Last day for the Ombudsman (${tl.windowDays} days)` },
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
              <div className="d">{fmtDate(it.d, S)}</div>
              <div className="small muted">{it.label}</div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Today({ ctx }) {
  const { t, lang, ev, c, say, go } = ctx;
  const spoke = useRef(false);
  const issuer = c.facts.issuer || (lang === 'hi' ? 'card company' : 'the card company');
  const tl = ev.timeline;

  const line = () => {
    if (ev.step === 'complain') say('todayComplain', { issuer });
    else if (ev.step === 'wait') say('todayWait', { deadline: fmtDate(tl.deadline, lang === 'hi' ? 'deva' : 'enLong') });
  };
  useEffect(() => {
    if (spoke.current) return;
    spoke.current = true;
    line();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  let head;
  let sub;
  if (ev.step === 'complain') {
    head = lang === 'hi' ? `Aaj yeh complaint ${issuer} ko bhejiye aur complaint number save kariye.` : `Today, send this complaint to ${issuer} and save the complaint number.`;
    sub = lang === 'hi' ? 'RBI ko abhi nahi. Pehle bank, warna RBI complaint band kar dega.' : 'Not to RBI yet. Bank first, or RBI will close the complaint.';
  } else if (ev.step === 'wait') {
    head = lang === 'hi' ? `${fmtDate(tl.deadline, 'hi')} tak bank ke jawab ka intezaar kariye.` : `Wait for the bank's reply until ${fmtDate(tl.deadline, 'en')}.`;
    sub = lang === 'hi' ? `${tl.daysToDeadline} din baaki. Jawab na aaye toh Ombudsman complaint taiyaar hai.` : `${tl.daysToDeadline} days left. If no reply, the Ombudsman complaint is ready.`;
  } else {
    head = t(ev.step === 'ombudsman' ? 'ombTitle' : ev.step === 'blocked' ? 'blockedTitle' : ev.step === 'closed' ? 'closedTitle' : 'resolvedTitle');
    sub = '';
  }

  return (
    <>
      <div className="row">
        <h2 className="spacer">{t('todayTitle')}</h2>
        <button className="speak" onClick={line}>🔊</button>
      </div>
      <div className="card today stack">
        <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>{head}</div>
        {sub && <div className="muted">{sub}</div>}
      </div>
      <Timeline ev={ev} lang={lang} t={t} />
      {ev.step === 'complain' || ev.step === 'wait' ? (
        <button className="btn big" onClick={() => go('letter')}>{t('seeLetter')} →</button>
      ) : (
        <button className="btn big" onClick={() => go('omb')}>{t('ombTitle')} →</button>
      )}
    </>
  );
}
