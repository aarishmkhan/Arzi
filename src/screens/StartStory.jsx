import { useEffect, useRef, useState } from 'react';
import Mic from '../components/Mic.jsx';
import { DEMO_STORY } from '../../shared/demoCase.js';
import { voiceSummary, voicesReady } from '../lib/tts.js';

function SoundCheck({ lang, say }) {
  const [info, setInfo] = useState(null);
  async function run() {
    await voicesReady();
    setInfo(voiceSummary());
    say('greet');
  }
  const L = lang === 'hi';
  return (
    <div className="small">
      <button className="linkish" onClick={run}>🔊 {L ? 'Awaaz check kariye' : 'Sound check'}</button>
      {info && (
        <div className="muted" style={{ marginTop: 4 }}>
          {info.cloud
            ? L
              ? 'Awaaz: OpenAI (key se). Kuch sunai nahi diya? Computer ki volume aur Chrome tab ka mute check kariye.'
              : "Voice: OpenAI (via your key). Heard nothing? Check your computer's volume and that the Chrome tab isn't muted."
            : info.count === 0
            ? L
              ? 'Is browser mein koi awaaz nahi mili. Chrome use kariye.'
              : 'This browser has no speech voices. Please use Chrome.'
            : `${L ? 'Hindi awaaz' : 'Hindi voice'}: ${info.hi || (L ? 'nahi mili' : 'not found')} · English: ${info.en || '—'}. ${L ? 'Kuch sunai nahi diya? Computer ki volume aur Chrome tab ka mute check kariye.' : "Heard nothing? Check your computer's volume and that the Chrome tab isn't muted."}`}
        </div>
      )}
    </div>
  );
}

export function Start({ ctx }) {
  const { t, lang, health, startNew, startDemo, go } = ctx;
  return (
    <>
      <div className="stack" style={{ marginTop: 6 }}>
        <div className="muted small">{t('tagline')}</div>
        <h1 className="hero">{t('greet')}</h1>
      </div>
      <button className="btn big" onClick={startNew}>🎙 {t('start')}</button>
      <button className="btn big accent" onClick={startDemo}>▶ {t('demo')}</button>
      <button className="btn ghost" onClick={() => go('cases')}>📁 {t('myCases')}</button>
      <p className="safety">🔒 {t('safety')}</p>
      <div className="card small stack" style={{ gap: 6 }}>
        <div>
          <b>{lang === 'hi' ? 'Kaise kaam karti hai' : 'How it works'}</b>
        </div>
        <div className="muted">
          {lang === 'hi'
            ? '1. Apni baat boliye ya likhiye. 2. Arzi RBI ke niyam check karti hai. 3. Aaj kya karna hai aur kab tak, yeh batati hai. 4. Bank ko letter likhti hai, aur zaroorat pade toh Ombudsman ki shikayat taiyaar rakhti hai.'
            : "1. Say or type what happened. 2. Arzi checks RBI's rules. 3. It tells you what to do today and by when. 4. It writes the letter to the bank, and has the Ombudsman complaint ready if needed."}
        </div>
      </div>
      <SoundCheck lang={lang} say={ctx.say} />
      <p className="keys">
        {health == null
          ? '…'
          : `${lang === 'hi' ? 'Awaaz' : 'Voice'}: ${health.stt?.keySet ? `${health.stt.provider} ✓` : lang === 'hi' ? 'key set nahi (demo/typing)' : 'key not set (demo/typing)'} · AI: ${health.llm?.keySet ? `${health.llm.provider} ✓` : lang === 'hi' ? 'key set nahi (template letters)' : 'key not set (template letters)'} · ${lang === 'hi' ? 'Bolne ki awaaz' : 'Speech'}: ${health.tts?.keySet ? `${health.tts.provider} ✓` : lang === 'hi' ? 'browser' : 'browser'}`}
      </p>
    </>
  );
}

export function Story({ ctx }) {
  const { t, lang, sttReady, processStory, say, c, noteMasked } = ctx;
  const [text, setText] = useState(c?.story || '');
  const [busy, setBusy] = useState(false);
  const [unclear, setUnclear] = useState(false);
  const typed = useRef(null);
  const prompted = useRef(false);

  // Silence: after 8 seconds with nothing said or typed, ask again, then offer typing.
  useEffect(() => {
    const id = setTimeout(() => {
      if (!prompted.current && !typed.current?.value) {
        prompted.current = true;
        say('greet');
        typed.current?.focus({ preventScroll: true });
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
      <h2>{t('greet')}</h2>
      <Mic
        lang={lang}
        sttReady={sttReady}
        onText={(tx, r) => {
          setUnclear(false);
          noteMasked(r?.masked);
          setText((prev) => (prev ? prev + ' ' : '') + tx);
        }}
        onUnclear={() => {
          setUnclear(true);
          say('notUnderstood');
          typed.current?.focus();
        }}
      />
      {unclear && <div className="banner warn small">{t('notUnderstood')}</div>}
      <label className="field">
        {t('typeInstead')}
        <textarea ref={typed} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('storyPlaceholder')} />
      </label>
      {!text && (
        <button className="linkish small" onClick={() => setText(DEMO_STORY[lang] || DEMO_STORY.hi)}>
          {lang === 'hi' ? 'Example story bhariye' : 'Fill an example story'}
        </button>
      )}
      <button className="btn big" disabled={!text.trim() || busy} onClick={() => submit()}>
        {busy ? t('transcribing') : t('understand')} →
      </button>
    </>
  );
}
