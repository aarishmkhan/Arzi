import { useEffect, useState } from 'react';
import { onSpeakingChange, isSpeaking, stop, onSpokenChange, currentSpoken, splitSentences } from '../lib/tts.js';
import { ui, pick, PILLS, fillText } from '../config/strings.js';
import { countdown } from '../lib/flow.js';
import Icon from './Icon.jsx';
import { gmailLinks, deviceKind } from '../lib/email.js';

/**
 * How a status looks. For the rules that decide a case (late fee, failed transaction) the engine's
 * "red" means the bank broke the rule, which is good news for the user: it is shown as "favour" (green).
 */
export function toneOf(status, check) {
  if (check === 'lateFee' || check === 'failedTxn') return { red: 'favour', green: 'neutral', amber: 'amber', grey: 'grey' }[status] || status;
  return status;
}

/** Status label. For the late-fee rule it says whose favour the rule is in. */
export function StatusPill({ status, lang, check }) {
  const set = PILLS[check] || PILLS.default;
  const tone = toneOf(status, check);
  return (
    <span className={`pill ${tone}`}>
      {tone === 'favour' && <Icon name="check" size={14} stroke={3} />}
      {pick(set[status] || { en: status }, lang)}
    </span>
  );
}

export function SpeakButton({ lang, onSpeak }) {
  const [on, setOn] = useState(isSpeaking());
  useEffect(() => onSpeakingChange(setOn), []);
  return (
    <button type="button" className="speak" data-keep-speech onClick={() => (on ? stop() : onSpeak())}>
      <Icon name={on ? 'stop' : 'speaker'} size={18} />
      {on ? ui('stop', lang) : ui('readAloud', lang)}
    </button>
  );
}

export async function writeClipboard(text) {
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
}

/**
 * Copy, Gmail and Share for a letter. Gmail opens with the recipient, subject and letter filled in: the Gmail
 * app on a phone (Android falls back to Gmail's website by itself; on an iPhone we do it if the app did not
 * open), Gmail's website in a new tab on a computer. The letter is copied too, for links cut short.
 */
function openGmailIOS(web) {
  // If the Gmail app opens, this page is hidden; if it is still showing after a moment, use the website.
  let left = false;
  const away = () => (left = true);
  document.addEventListener('visibilitychange', away, { once: true });
  window.addEventListener('pagehide', away, { once: true });
  setTimeout(() => {
    document.removeEventListener('visibilitychange', away);
    window.removeEventListener('pagehide', away);
    if (!left && document.visibilityState === 'visible') window.location.href = web;
  }, 1600);
}

/**
 * Open Gmail from a voice command (no tap): the website in a new tab on a computer, the app on a phone.
 * Browsers may block a new tab that no tap opened; returns false then, so the screen can ask for a tap.
 */
export function openGmailByVoice(text, title, to) {
  const kind = deviceKind(navigator.userAgent, navigator.maxTouchPoints || 0);
  const gmail = gmailLinks(text, title, to);
  writeClipboard(text).catch(() => {});
  if (kind === 'web') {
    const w = window.open(gmail.web, '_blank');
    if (!w) return false;
    w.opener = null;
    return true;
  }
  if (kind === 'ios') openGmailIOS(gmail.web);
  window.location.href = gmail[kind];
  return true;
}

export function CopyShare({ text, title, lang, to = '', onEmail }) {
  const [done, setDone] = useState(false);
  const kind = deviceKind(navigator.userAgent, navigator.maxTouchPoints || 0);
  const gmail = gmailLinks(text, title, to);
  async function copy() {
    await writeClipboard(text);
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
      <button type="button" className="btn sm secondary" onClick={copy}>
        <Icon name={done ? 'check' : 'copy'} size={18} />
        {done ? ui('copied', lang) : ui('copy', lang)}
      </button>
      <a
        className="btn sm secondary"
        data-gmail={kind}
        href={kind === 'web' ? gmail.web : gmail[kind]}
        {...(kind === 'web' ? { target: '_blank', rel: 'noreferrer' } : {})}
        onClick={() => {
          writeClipboard(text);
          onEmail?.();
          if (kind === 'ios') openGmailIOS(gmail.web);
        }}
      >
        <Icon name="mail" size={18} />
        {ui('email', lang)}
      </a>
      <button type="button" className="btn sm secondary" onClick={share}>
        <Icon name="share" size={18} />
        {ui('share', lang)}
      </button>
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
    <ol className="stages" aria-label="Progress" style={{ '--p': stage }}>
      {names.map((k, i) => (
        <li key={k} className={i < stage ? 'done' : i === stage ? 'now' : ''} aria-current={i === stage ? 'step' : undefined}>
          <span className="dot" aria-hidden="true" />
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
export function FieldMsg({ msg, lang, warn, id }) {
  if (!msg) return null;
  return (
    <div className={`banner small ${warn ? 'warn' : 'err'}`} role="alert">
      {id ? <Spoken id={id} text={pick(msg, lang)} /> : pick(msg, lang)}
    </div>
  );
}

/** What Arzi is saying right now: { id, i, n } or null. */
export function useSpokenNow() {
  const [cur, setCur] = useState(currentSpoken());
  useEffect(() => onSpokenChange(setCur), []);
  return cur;
}

/**
 * Text that Arzi also says aloud. While it is being said, the sentence being
 * spoken is highlighted. Both Hindi modes speak the same sentences that are
 * shown, so sentence i on screen is sentence i being spoken. If the counts
 * ever differ, the whole text is highlighted instead.
 */
export function Spoken({ id, text, as: Tag = 'span', className = '', style }) {
  const cur = useSpokenNow();
  if (!cur || cur.id !== id) return <Tag className={className} style={style} data-say={id}>{text}</Tag>;
  const parts = splitSentences(text);
  if (parts.length !== cur.n) return <Tag className={`${className} speaking`} style={style} data-say={id}>{text}</Tag>;
  return (
    <Tag className={className} style={style} data-say={id}>
      {parts.map((p, i) => (
        <span key={i} className={i === cur.i ? 'speaking' : ''}>
          {p}
          {i < parts.length - 1 ? ' ' : ''}
        </span>
      ))}
    </Tag>
  );
}

/** "Days left ..." for a case card: the next deadline from the engine's timeline. */
export function Countdown({ ev, t, date }) {
  const cd = countdown(ev);
  if (!cd) return null;
  const tone = cd.key === 'cdClosed' ? 'grey' : cd.urgent ? 'red' : cd.key === 'cdComplain' ? 'amber' : 'brand';
  return (
    <div className={`countdown ${tone}`} data-countdown>
      <Icon name="clock" size={18} />
      <span>{fillText(t(cd.key), { n: cd.n, date: cd.date ? date(cd.date, true) : '' })}</span>
    </div>
  );
}
