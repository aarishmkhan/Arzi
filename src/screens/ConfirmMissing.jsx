import { useEffect, useRef, useState } from 'react';
import Mic from '../components/Mic.jsx';
import { FACT_FIELDS, QUESTIONS } from '../config/strings.js';
import { fmtDate } from '../../shared/dates.js';
import { money } from '../../shared/engine.js';
import { DEMO_ANSWERS } from '../../shared/demoCase.js';
import { digitGroups } from '../lib/tts.js';
import { extractFacts } from '../lib/api.js';

function display(field, v, lang) {
  if (v == null || v === '') return '—';
  if (field.type === 'money') return money(v);
  if (field.type === 'date') return fmtDate(v, lang === 'hi' ? 'hi' : 'en');
  if (field.type === 'bool') return v ? (lang === 'hi' ? 'Haan' : 'Yes') : lang === 'hi' ? 'Nahi' : 'No';
  if (field.type === 'last4') return `•••• ${v}`;
  return String(v);
}

function Editor({ field, value, onSave, lang, t }) {
  const [v, setV] = useState(value ?? '');
  if (field.type === 'bool')
    return (
      <div className="row">
        <button className="btn sm" onClick={() => onSave(true)}>{t('yes')}</button>
        <button className="btn sm secondary" onClick={() => onSave(false)}>{t('no')}</button>
      </div>
    );
  const type = field.type === 'date' ? 'date' : field.type === 'money' ? 'number' : field.type === 'tel' ? 'tel' : 'text';
  return (
    <div className="row" style={{ flexWrap: 'nowrap' }}>
      <input
        type={type}
        inputMode={field.type === 'money' || field.type === 'last4' ? 'numeric' : undefined}
        maxLength={field.type === 'last4' ? 4 : undefined}
        value={v}
        autoFocus
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && onSave(field.type === 'money' ? (v === '' ? null : Number(v)) : v)}
        aria-label={field.label[lang]}
      />
      <button className="btn sm" onClick={() => onSave(field.type === 'money' ? (v === '' ? null : Number(v)) : v)}>{t('save')}</button>
    </div>
  );
}

export function Confirm({ ctx }) {
  const { t, lang, c, say, updateFacts, update, confirmed, sttReady, llmReady, today } = ctx;
  const f = c.facts;
  const [editing, setEditing] = useState(null);
  const [heard, setHeard] = useState('');
  const spoke = useRef(false);

  useEffect(() => {
    if (spoke.current) return;
    spoke.current = true;
    if (f.dueDate && f.paymentDate && f.lateFee)
      say('confirm', {
        due: fmtDate(f.dueDate, lang === 'hi' ? 'deva' : 'enLong', { year: false }),
        paid: fmtDate(f.paymentDate, lang === 'hi' ? 'deva' : 'enLong', { year: false }),
        fee: Number(f.lateFee).toLocaleString('en-IN'),
      });
  }, [f, lang, say]);

  // Spoken reply on the confirm screen: "haan" confirms, anything else is a correction.
  async function onVoice(text) {
    setHeard(text);
    if (/^\s*(haan|ha|haa|hān|yes|sahi|theek|ठीक|हाँ|हां|सही|ji haan|जी)\b/i.test(text) && !/nahi|नहीं|no\b/i.test(text)) return confirmed();
    if (!llmReady) return;
    const r = await extractFacts({ text, lang, today, facts: f, mode: 'correction' });
    if (r?.facts) updateFacts(Object.fromEntries(Object.entries(r.facts).filter(([, v]) => v != null && v !== '')));
  }

  const fields = FACT_FIELDS.filter((fl) => f.product === 'credit_card' || fl.key !== 'cardLast4');

  return (
    <>
      <h2>{t('confirmTitle')}</h2>
      {c.story && (
        <div className="card small">
          <div className="muted">{t('yourStory')}</div>
          <div>“{c.story}”</div>
        </div>
      )}
      <p className="muted small">{t('confirmHint')}</p>
      {c.bankCandidates?.length > 1 && (
        <div className="card stack">
          <b>
            {c.bankCandidates.map((n) => n.split(' ')[0]).join(lang === 'hi' ? ' ya ' : ' or ')}? {t('whichBank')}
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
      <div className="stack">
        {fields.map((fl) => (
          <div key={fl.key} className="card fact" onClick={() => editing !== fl.key && setEditing(fl.key)} style={{ cursor: 'pointer' }}>
            <div className="spacer">
              <div className="k">{fl.label[lang] || fl.label.en}</div>
              {editing === fl.key ? (
                <div onClick={(e) => e.stopPropagation()}>
                  <Editor
                    field={fl}
                    value={f[fl.key]}
                    lang={lang}
                    t={t}
                    onSave={(v) => {
                      updateFacts({ [fl.key]: v, ...(fl.key === 'paidInFull' && v && f.billAmount ? { paidAmount: f.billAmount } : {}) });
                      setEditing(null);
                    }}
                  />
                </div>
              ) : (
                <div className="v">{display(fl, f[fl.key], lang)}</div>
              )}
            </div>
            {editing !== fl.key && <span className="small muted">✎</span>}
          </div>
        ))}
      </div>
      {sttReady && (
        <div className="card stack">
          <div className="small muted">{lang === 'hi' ? '"Haan" boliye, ya galti bataiye ("nahi, 8 November ko")' : 'Say "yes", or the correction ("no, 8 November")'}</div>
          <Mic lang={lang} sttReady compact onText={onVoice} />
          {heard && <div className="small">🗣 {heard}</div>}
        </div>
      )}
      <button className="btn big" onClick={confirmed}>✓ {t('allCorrect')}</button>
    </>
  );
}

export function Missing({ ctx }) {
  const { t, lang, c, ev, say, updateFacts, update, go, sttReady } = ctx;
  const queue = ev.missingForBank.filter((k) => !(c.skipped || []).includes(k));
  const key = queue[0];
  const q = key ? QUESTIONS[key] : null;
  const [v, setV] = useState('');
  const asked = useRef('');

  useEffect(() => {
    if (!key) {
      go('check');
      return;
    }
    if (asked.current !== key) {
      asked.current = key;
      setV('');
      say(q.en, {}, q.hi_deva);
    }
  }, [key, q, go, say]);

  if (!q) return null;

  const answer = (val) => {
    if (val === '' || val == null) return;
    updateFacts({ [key]: val });
  };
  const demoAns = c.demo ? DEMO_ANSWERS[key] : undefined;

  return (
    <>
      <h2>{t('missingTitle')}</h2>
      <div className="card stack">
        <div className="small muted">
          {lang === 'hi' ? 'Sawaal' : 'Question'} · {queue.length} {lang === 'hi' ? 'baaki' : 'left'}
        </div>
        <h3 style={{ fontSize: '1.15rem' }}>{q[lang] || q.en}</h3>
        {q.type === 'bool' && (
          <div className="row">
            <button className="btn" onClick={() => answer(true)}>{t('yes')}</button>
            <button className="btn secondary" onClick={() => answer(false)}>{t('no')}</button>
          </div>
        )}
        {q.type === 'choice' && (
          <div className="stack">
            {q.options.map((o) => (
              <button key={o.value} className="btn secondary" onClick={() => answer(o.value)}>{o[lang] || o.en}</button>
            ))}
          </div>
        )}
        {['text', 'date', 'tel', 'last4'].includes(q.type) && (
          <>
            <input
              type={q.type === 'date' ? 'date' : q.type === 'tel' ? 'tel' : 'text'}
              inputMode={q.type === 'last4' || key === 'paymentRef' ? 'numeric' : undefined}
              maxLength={q.type === 'last4' ? 4 : undefined}
              value={v}
              onChange={(e) => setV(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && answer(v.trim())}
              autoFocus
            />
            {v && /\d{6,}/.test(v) && <div className="small muted">{lang === 'hi' ? 'Check kariye' : 'Check'}: {digitGroups(v)}</div>}
            <div className="row">
              <button className="btn" disabled={!v.trim()} onClick={() => answer(v.trim())}>{t('save')}</button>
              {q.optional && (
                <button className="btn ghost" onClick={() => update({ skipped: [...(c.skipped || []), key] })}>{t('skip')}</button>
              )}
            </div>
          </>
        )}
        {demoAns !== undefined && (
          <button className="btn sm secondary" style={{ alignSelf: 'flex-start' }} onClick={() => answer(demoAns)}>
            {t('useDemo')}: {typeof demoAns === 'boolean' ? (demoAns ? t('yes') : t('no')) : digitGroups(demoAns)}
          </button>
        )}
        {sttReady && ['text', 'tel', 'last4'].includes(q.type) && (
          <Mic lang={lang} sttReady compact onText={(tx) => setV(tx.replace(/[^\p{L}\p{N} /-]/gu, '').trim())} />
        )}
      </div>
    </>
  );
}
