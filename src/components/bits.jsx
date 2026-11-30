import { useEffect, useState } from 'react';
import { onSpeakingChange, isSpeaking, stop } from '../lib/tts.js';
import { ui, pick, PILLS } from '../config/strings.js';

/** Status label. For the late-fee rule it says whose favour the rule is in. */
export function StatusPill({ status, lang, check }) {
  const set = PILLS[check] || PILLS.default;
  return <span className={`pill ${status}`}>{pick(set[status] || { en: status }, lang)}</span>;
}

export function SpeakButton({ lang, onSpeak }) {
  const [on, setOn] = useState(isSpeaking());
  useEffect(() => onSpeakingChange(setOn), []);
  return (
    <button type="button" className="speak" data-keep-speech onClick={() => (on ? stop() : onSpeak())}>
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

/**
 * Where the user is, in three stages they can understand:
 *   1. Your story (story, confirm, questions)  2. Rule check  3. What to do (today, letter, Ombudsman)
 * Questions show their own count on the question card, not here.
 */
export const STAGE_OF = { story: 0, confirm: 0, missing: 0, check: 1, today: 2, letter: 2, omb: 2 };

export function Progress({ stage, lang }) {
  const names = ['stageStory', 'stageCheck', 'stageAct'];
  return (
    <ol className="stages" aria-label="Progress">
      {names.map((k, i) => (
        <li key={k} className={i < stage ? 'done' : i === stage ? 'now' : ''} aria-current={i === stage ? 'step' : undefined}>
          <span className="dot">{i < stage ? '✓' : i + 1}</span>
          <span className="name">{ui(k, lang)}</span>
        </li>
      ))}
    </ol>
  );
}

/** Mini progress for the question card: one segment per question in this run. */
export function QuestionBar({ done, total }) {
  return (
    <div className="qbar" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < done ? 'on' : i === done ? 'now' : ''} />
      ))}
    </div>
  );
}

/** Field error / warning in the current mode's words. */
export function FieldMsg({ msg, lang, warn }) {
  if (!msg) return null;
  return <div className={`banner small ${warn ? 'warn' : 'err'}`} role="alert">{pick(msg, lang)}</div>;
}
