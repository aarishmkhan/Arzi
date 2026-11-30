import { useEffect, useState } from 'react';
import { onSpeakingChange, isSpeaking, stop } from '../lib/tts.js';
import { ui } from '../config/strings.js';

export function StatusPill({ status, lang }) {
  const label = {
    red: { en: 'Problem', hi: 'Galat' },
    amber: { en: 'To do', hi: 'Karna hai' },
    green: { en: 'OK', hi: 'Theek' },
    grey: { en: 'Later', hi: 'Baad mein' },
  }[status] || { en: status, hi: status };
  return <span className={`pill ${status}`}>{label[lang] || label.en}</span>;
}

export function SpeakButton({ lang, onSpeak }) {
  const [on, setOn] = useState(isSpeaking());
  useEffect(() => onSpeakingChange(setOn), []);
  return (
    <button type="button" className="speak" onClick={() => (on ? stop() : onSpeak())}>
      {on ? ui('stop', lang) : ui('readAloud', lang)}
    </button>
  );
}

export function CopyShare({ text, title, lang }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  }
  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title, text });
        return;
      } catch {
        /* cancelled */
      }
    }
    copy();
  }
  return (
    <div className="row">
      <button type="button" className="btn sm secondary" onClick={copy}>{done ? '✓ ' + ui('copied', lang) : ui('copy', lang)}</button>
      <button type="button" className="btn sm secondary" onClick={share}>{ui('share', lang)}</button>
    </div>
  );
}

export function Progress({ step }) {
  const total = 7;
  return (
    <div className="steps" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < step ? 'on' : ''} />
      ))}
    </div>
  );
}
