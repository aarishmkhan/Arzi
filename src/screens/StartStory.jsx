import { useEffect, useRef, useState } from 'react';
import Mic from '../components/Mic.jsx';
import { DEMO_STORY } from '../../shared/demoCase.js';
import { voiceSummary, voicesReady } from '../lib/tts.js';
import { fillText, pick } from '../config/strings.js';
import { Spoken, Countdown, Progress } from '../components/bits.jsx';
import Icon from '../components/Icon.jsx';
import rulesBook from '../../shared/rules.json';
import { evaluate } from '../../shared/engine.js';
import { caseToday, showCountdown } from '../lib/flow.js';
import { getCase, getCurrentId } from '../lib/storage.js';
import { connLines, showDemoButton } from '../lib/connection.js';
import { AUTO_SEND_SECONDS, shouldAutoSend, STORY_NUDGE_MS } from '../lib/flow.js';

function SoundCheck({ t, say }) {
  const [info, setInfo] = useState(null);
  async function run() {
    await voicesReady();
    setInfo(voiceSummary());
    say('greet');
  }
  return (
    <div className="small" style={{ textAlign: 'center' }}>
      <button className="linkish" data-keep-speech onClick={run}>
        <Icon name="speaker" size={18} />
        {t('soundCheck')}
      </button>
      {info && (
        <div className="muted" style={{ marginTop: 4 }}>
          {info.cloud ? t('soundCloud') : info.count === 0 ? t('soundNone') : fillText(t('soundBrowser'), { hi: info.hi || t('notFound'), en: info.en || '—' })}
        </div>
      )}
    </div>
  );
}

function Connection({ ctx, problems }) {
  const { t, conn, recheck } = ctx;
  if (!conn) return null;
  if (conn === 'checking') return problems ? null : <div className="conn muted">{t('connChecking')}</div>;
  // The check itself failed (e.g. Arzi's own server is unreachable): say so as a problem.
  const lines = conn.error ? [{ provider: 'Arzi', state: 'down', ms: 0 }] : connLines(conn);
  const shown = lines.filter((l) => (problems ? l.state !== 'ok' : l.state === 'ok'));
  if (!shown.length) return null;
  const key = { key: 'connKey', down: 'connDown', slow: 'connSlow', ok: 'connOk' };
  return (
    <div className={problems ? 'banner warn small stack' : 'conn muted'} role={problems ? 'alert' : undefined} style={{ gap: 6 }}>
      {shown.map((l) => (
        <div key={l.provider}>
          {problems ? '' : '✓ '}
          {fillText(t(key[l.state]), { provider: l.provider, ms: l.ms })}
        </div>
      ))}
      {problems && (
        <button className="btn sm secondary" style={{ alignSelf: 'flex-start' }} onClick={recheck}>
          {t('connRecheck')}
        </button>
      )}
    </div>
  );
}

export function Start({ ctx }) {
  const { t, health, startNew, startDemo, go, openCase, date } = ctx;
  // An unfinished complaint from before a reload: offer to continue it.
  const last = (() => {
    const id = getCurrentId();
    const k = id ? getCase(id) : null;
    return k && !k.demo && k.extractedBy && !k.stopped ? k : null;
  })();
  const lastEv = last ? evaluate(last.facts, rulesBook, caseToday(last)) : null;
  const lang = ctx.lang;
  return (
    <>
      {/* The line is the map: three stations, the same ones every complaint goes through. */}
      <Progress stage={-1} lang={lang} />
      <div className="start-hero">
        <Spoken id="greet" as="h1" className="hero" text={t('greet')} />
      </div>
      <div className="start-mic">
        <button type="button" className="mic" aria-label={t('start')} onClick={startNew}>
          <Icon name="mic" size={56} />
        </button>
        <div className="label">{t('start')}</div>
      </div>
      {last && (
        <button type="button" className="resume" onClick={() => openCase(last)}>
          <span className="spacer stack" style={{ gap: 2 }}>
            <span className="meta">
              {t('resumeAsk')} · {last.facts.issuer || '—'}
            </span>
            {lastEv && showCountdown(last, lastEv) ? (
              <Countdown ev={lastEv} t={t} date={date} />
            ) : (
              <span style={{ fontWeight: 700 }}>
                {(last.story || '').slice(0, 60)}
                {(last.story || '').length > 60 ? '…' : ''}
              </span>
            )}
          </span>
          <Icon name="next" size={20} stroke={2.4} />
        </button>
      )}
      <div className="stack" style={{ gap: 6 }}>
        {showDemoButton(health, ctx.conn) && (
          <button type="button" className="btn big secondary" onClick={startDemo}>
            <Icon name="play" size={18} />
            {t('demo')}
          </button>
        )}
        <button type="button" className="btn ghost" style={{ alignSelf: 'center' }} onClick={() => go('cases')}>
          <Icon name="folder" size={18} />
          {t('myCases')}
        </button>
      </div>
      <Connection ctx={ctx} problems />
      {health?.stt?.keySet && <p className="safety">{t('recordingNote')}</p>}
      <div className="stack" style={{ gap: 6, alignItems: 'center', marginTop: 8 }}>
        <SoundCheck t={t} say={ctx.say} />
        <p className="keys">
          {health == null
            ? '…'
            : `${t('keysVoice')}: ${health.stt?.keySet ? `${health.stt.provider} ✓${health.stt.backup ? ` + ${health.stt.backup.provider} (${t('keysBackup')})` : ''}` : t('keysNotSetDemo')} · AI: ${health.llm?.keySet ? `${health.llm.provider} ✓` : t('keysNotSetTpl')} · ${t('keysSpeech')}: ${health.tts?.keySet ? `${health.tts.provider} ✓` : t('keysBrowser')}`}
        </p>
        <Connection ctx={ctx} />
      </div>
    </>
  );
}

export function Story({ ctx }) {
  const { t, lang, sttReady, processStory, say, c, noteMasked, onLangHint } = ctx;
  const [text, setText] = useState(c?.story || '');
  const [busy, setBusy] = useState(false);
  const [unclear, setUnclear] = useState(null); // the mic's re-ask line, {en, hi, hd}
  const [netErr, setNetErr] = useState(null); // speech-to-text failed or was slow: {en, hi, hd}
  // After a spoken story, Arzi sends it on its own after a short countdown, so a first-time
  // user who just speaks and waits reaches the verdict. Typing, the mic or "wait" cancels it.
  const [countdown, setCountdown] = useState(null);
  const spokeRef = useRef(false); // any part of the story came from the mic (for "How Arzi decided")
  const sttRef = useRef(null); // which speech-to-text answered (main or backup)
  const textRef = useRef(text); // the Mic calls back with the props from when recording began
  textRef.current = text;
  const typed = useRef(null);
  const prompted = useRef(false);

  // Silence: after 10 seconds with nothing said, typed or tapped, one short nudge.
  // Not the greeting again: it was just spoken, and hearing it twice sounds like a glitch.
  // (Arzi stays quiet from the mic tap until the transcript is back, so this
  // can't play over a recording or while it's being processed; see holdSpeech in tts.js.)
  useEffect(() => {
    const touched = () => (prompted.current = true);
    document.addEventListener('pointerdown', touched, true);
    const id = setTimeout(() => {
      if (!prompted.current && !typed.current?.value) {
        prompted.current = true;
        say('storyNudge');
      }
    }, STORY_NUDGE_MS);
    return () => {
      clearTimeout(id);
      document.removeEventListener('pointerdown', touched, true);
    };
  }, [say]);

  async function submit(s) {
    const v = (s ?? text).trim();
    setCountdown(null);
    if (!v || busy) return;
    setBusy(true);
    await processStory(v, { via: spokeRef.current ? 'voice' : 'typed', stt: sttRef.current });
    setBusy(false);
  }

  useEffect(() => {
    if (countdown == null) return;
    if (countdown <= 0) {
      submit();
      return;
    }
    const id = setTimeout(() => setCountdown((n) => (n == null ? null : n - 1)), 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown]);

  return (
    <>
      <Spoken id="greet" as="h2" text={t('greet')} />
      <Mic
        lang={lang}
        sttReady={sttReady}
        showHeard={false /* the story box already shows what was heard */}
        onLangHint={onLangHint}
        onStart={() => setCountdown(null)}
        onText={(tx, r) => {
          setUnclear(null);
          setNetErr(null);
          prompted.current = true;
          spokeRef.current = true;
          if (r?.stt) sttRef.current = r.stt;
          noteMasked(r?.masked);
          const next = (textRef.current ? textRef.current + ' ' : '') + tx;
          setText(next);
          if (shouldAutoSend(next)) setCountdown(AUTO_SEND_SECONDS);
        }}
        onUnclear={(msg) => {
          setUnclear(msg);
          setNetErr(null);
          say(msg, {}, { id: 'notUnderstood' });
          typed.current?.focus();
        }}
        onError={(msg) => {
          // Shown and spoken, and the typing box is ready.
          setNetErr(msg);
          setUnclear(null);
          prompted.current = true;
          say(msg, {}, { id: 'netErr' });
          typed.current?.focus();
        }}
      />
      {sttReady && <div className="small muted" style={{ textAlign: 'center' }}>{t('recordingNote')}</div>}
      {unclear && <Spoken id="notUnderstood" as="div" className="banner warn small" text={pick(unclear, lang)} />}
      {netErr && <Spoken id="netErr" as="div" className="banner warn small" text={pick(netErr, lang)} />}
      <label className="field">
        {t('typeInstead')}
        <textarea
          ref={typed}
          value={text}
          onChange={(e) => (setText(e.target.value), setCountdown(null), (prompted.current = true))}
          placeholder={t('storyPlaceholder')}
        />
      </label>
      {!text && (
        <button className="linkish small" style={{ alignSelf: 'flex-start' }} onClick={() => setText(DEMO_STORY[lang === 'en' ? 'en' : lang === 'hd' ? 'hd' : 'hi'] || DEMO_STORY.hi)}>
          {t('fillExample')}
        </button>
      )}
      <button className="btn big" disabled={!text.trim() || busy} onClick={() => submit()}>
        {busy ? t('transcribing') : t('understand')}
        {countdown != null && !busy ? ` (${countdown})` : <Icon name="next" size={20} stroke={2.4} />}
      </button>
      {countdown != null && !busy && (
        <button className="linkish small" style={{ alignSelf: 'center' }} onClick={() => setCountdown(null)}>
          {t('waitMore')}
        </button>
      )}
    </>
  );
}
