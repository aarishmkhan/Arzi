import { useEffect, useRef, useState } from 'react';
import Mic from '../components/Mic.jsx';
import { DEMO_STORY } from '../../shared/demoCase.js';
import { voiceSummary, voicesReady } from '../lib/tts.js';
import { fillText } from '../config/strings.js';
import { Spoken } from '../components/bits.jsx';
import { getCase, getCurrentId } from '../lib/storage.js';

function SoundCheck({ t, say }) {
  const [info, setInfo] = useState(null);
  async function run() {
    await voicesReady();
    setInfo(voiceSummary());
    say('greet');
  }
  return (
    <div className="small">
      <button className="linkish" data-keep-speech onClick={run}>🔊 {t('soundCheck')}</button>
      {info && (
        <div className="muted" style={{ marginTop: 4 }}>
          {info.cloud ? t('soundCloud') : info.count === 0 ? t('soundNone') : fillText(t('soundBrowser'), { hi: info.hi || t('notFound'), en: info.en || '—' })}
        </div>
      )}
    </div>
  );
}

export function Start({ ctx }) {
  const { t, health, startNew, startDemo, go, openCase } = ctx;
  // An unfinished complaint from before a reload: offer to continue it.
  const last = (() => {
    const id = getCurrentId();
    const k = id ? getCase(id) : null;
    return k && !k.demo && k.extractedBy && !k.stopped ? k : null;
  })();
  return (
    <>
      <div className="stack" style={{ marginTop: 6 }}>
        <div className="muted small">{t('tagline')}</div>
        <Spoken id="greet" as="h1" className="hero" text={t('greet')} />
      </div>
      {last && (
        <div className="card stack" style={{ gap: 6 }}>
          <b>{t('resumeAsk')}</b>
          <div className="small muted">
            {last.facts.issuer || '—'} · {(last.story || '').slice(0, 80)}
            {(last.story || '').length > 80 ? '…' : ''}
          </div>
          <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => openCase(last)}>
            {t('open')} →
          </button>
        </div>
      )}
      <button className="btn big" onClick={startNew}>🎙 {t('start')}</button>
      <button className="btn big accent" onClick={startDemo}>▶ {t('demo')}</button>
      <button className="btn ghost" onClick={() => go('cases')}>📁 {t('myCases')}</button>
      <p className="safety">🔒 {t('safety')}</p>
      <div className="card small stack" style={{ gap: 6 }}>
        <div>
          <b>{t('howTitle')}</b>
        </div>
        <div className="muted">{t('howBody')}</div>
      </div>
      <SoundCheck t={t} say={ctx.say} />
      <p className="keys">
        {health == null
          ? '…'
          : `${t('keysVoice')}: ${health.stt?.keySet ? `${health.stt.provider} ✓` : t('keysNotSetDemo')} · AI: ${health.llm?.keySet ? `${health.llm.provider} ✓` : t('keysNotSetTpl')} · ${t('keysSpeech')}: ${health.tts?.keySet ? `${health.tts.provider} ✓` : t('keysBrowser')}`}
      </p>
    </>
  );
}

export function Story({ ctx }) {
  const { t, lang, sttReady, processStory, say, c, noteMasked, onLangHint } = ctx;
  const [text, setText] = useState(c?.story || '');
  const [busy, setBusy] = useState(false);
  const [unclear, setUnclear] = useState(false);
  const typed = useRef(null);
  const prompted = useRef(false);

  // Silence: after 8 seconds with nothing said or typed, ask again once.
  // (Arzi stays quiet while the mic is recording; see setListening in tts.js.)
  useEffect(() => {
    const id = setTimeout(() => {
      if (!prompted.current && !typed.current?.value) {
        prompted.current = true;
        say('greet');
      }
    }, 8000);
    return () => clearTimeout(id);
  }, [say]);

  async function submit(s) {
    const v = (s ?? text).trim();
    if (!v) return;
    setBusy(true);
    await processStory(v);
    setBusy(false);
  }

  return (
    <>
      <Spoken id="greet" as="h2" text={t('greet')} />
      <Mic
        lang={lang}
        sttReady={sttReady}
        onLangHint={onLangHint}
        onText={(tx, r) => {
          setUnclear(false);
          prompted.current = true;
          noteMasked(r?.masked);
          setText((prev) => (prev ? prev + ' ' : '') + tx);
        }}
        onUnclear={() => {
          setUnclear(true);
          say('notUnderstood');
          typed.current?.focus();
        }}
      />
      {unclear && <Spoken id="notUnderstood" as="div" className="banner warn small" text={t('notUnderstood')} />}
      <label className="field">
        {t('typeInstead')}
        <textarea ref={typed} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('storyPlaceholder')} />
      </label>
      {!text && (
        <button className="linkish small" style={{ alignSelf: 'flex-start' }} onClick={() => setText(DEMO_STORY[lang === 'en' ? 'en' : lang === 'hd' ? 'hd' : 'hi'] || DEMO_STORY.hi)}>
          {t('fillExample')}
        </button>
      )}
      <button className="btn big" disabled={!text.trim() || busy} onClick={() => submit()}>
        {busy ? t('transcribing') : t('understand')} →
      </button>
    </>
  );
}
