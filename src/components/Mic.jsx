import { useEffect, useRef, useState } from 'react';
import { transcribe, errorText } from '../lib/api.js';
import { ui, pick, MIC, UI } from '../config/strings.js';
import { langInfo } from '../config/languages.js';
import { holdSpeech } from '../lib/tts.js';
import { detectSpokenLanguage } from '../lib/langDetect.js';
import { runCommand } from '../lib/voiceCommands.js';
import Icon from './Icon.jsx';

// Microphone. Works two ways:
//   - hold to talk: press, speak, release;
//   - tap to talk: tap once, speak, tap again (or just stop talking: it ends
//     itself after a pause).
// A live meter shows the mic is hearing you. Audio goes to the server, which
// calls speech-to-text with the toggle's language as the hint.

const HOLD_MS = 600; // pressed longer than this = hold-to-talk
const SPEECH_LEVEL = 0.02; // RMS above this counts as speech
const END_SILENCE_MS = 2200; // tap mode: stop after this much quiet following speech
const NO_SPEECH_MS = 8000; // stop if nothing is said at all
const MAX_MS = 90000;

const tt = (k, lang) => pick(MIC[k], lang);

/**
 * onText(text, result)      what was heard (Roman Hindi in 'hi' mode, Devanagari in 'hd'). Return false
 *                           if it was not a usable reply here: the mic then re-asks, like for unclear speech.
 * onUnclear(msg, info)      nothing usable was heard. msg is the re-ask line ({en, hi, hd}), from a ladder:
 *                           silence → "I didn't hear anything"; first miss → "say it again, shorter";
 *                           second miss on → "tap a button or type". info = { kind: 'silence'|'unclear', misses }
 * say                       ctx.say: when given, the mic speaks its own re-ask lines (if there is no onUnclear)
 * showHeard                 show "You said: …" under the mic (default true)
 * onError(msg)              speech-to-text failed or was too slow; msg is {en, hi, hd}. Without
 *                           onError the mic shows the message itself.
 * onStart()                 the user tapped the mic (e.g. to cancel a pending auto-send)
 * onLangHint(code)          the user seems to be speaking another language than the mode
 * If onUnclear is not given, the mic shows (and, with say, speaks) the re-ask line itself.
 *
 * Arzi stays silent from the first tap until the transcript is back (holdSpeech),
 * so nothing is spoken over the user or while their words are being processed.
 */
export default function Mic({ lang, sttReady, onText, onUnclear, onError, onStart, onLangHint, say, showHeard = true, compact = false, roman = false }) {
  const [state, setState] = useState('idle'); // idle | starting | rec | busy
  const [mode, setMode] = useState('hold'); // hold | tap
  const [level, setLevel] = useState(0);
  const [err, setErr] = useState('');
  const [heard, setHeard] = useState('');
  const misses = useRef(0); // replies in a row that could not be used: the re-ask gets more helpful
  const r = useRef({}); // recorder, stream, audio context, timers, flags

  const mounted = useRef(true);
  const release = useRef(null); // ends this mic's speech hold
  useEffect(
    () => () => {
      mounted.current = false;
      cleanup();
      unhold();
    },
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );

  function unhold() {
    release.current?.();
    release.current = null;
  }

  /** Mic and meter off. The speech hold stays until the transcript is back (see finish). */
  function cleanup() {
    const s = r.current;
    clearInterval(s.poll);
    s.stream?.getTracks().forEach((t) => t.stop());
    s.ctx?.close?.().catch(() => {});
    r.current = {};
    setLevel(0);
  }

  async function begin() {
    setErr('');
    onStart?.();
    unhold();
    release.current = holdSpeech(); // stop Arzi talking; quiet until the transcript is back
    setState('starting');
    const s = (r.current = { pressedAt: Date.now(), released: false, heard: false, maxLevel: 0, chunks: [] });
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error(tt('cantRecord', lang));
      s.stream = await navigator.mediaDevices.getUserMedia({
        audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true, channelCount: 1 },
      });
      if (r.current !== s) return; // cancelled meanwhile
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';
      s.rec = new MediaRecorder(s.stream, mime ? { mimeType: mime } : undefined);
      s.rec.ondataavailable = (ev) => ev.data.size && s.chunks.push(ev.data);
      s.rec.onstop = () => finish(s);
      s.rec.start(250);
      s.startedAt = Date.now();
      s.lastSpeech = Date.now();
      setupMeter(s);
      // Released before recording began (e.g. while Chrome's permission prompt was open):
      // treat it as a tap and keep listening until a second tap or a pause.
      setMode(s.released ? 'tap' : 'hold');
      setState('rec');
    } catch (ex) {
      cleanup();
      unhold();
      setState('idle');
      setErr(ex?.name === 'NotAllowedError' ? tt('denied', lang) : ex?.name === 'NotFoundError' ? tt('none', lang) : String(ex?.message || ex));
    }
  }

  function setupMeter(s) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      s.ctx = new AC();
      const src = s.ctx.createMediaStreamSource(s.stream);
      const an = s.ctx.createAnalyser();
      an.fftSize = 1024;
      src.connect(an);
      const buf = new Float32Array(an.fftSize);
      // "Quiet" is relative to the room: a fan or traffic must not count as talking.
      // floor = a low level (20th percentile) over the last ~4 s, i.e. the pauses between words,
      // so one long unbroken sentence doesn't raise it and cut the speaker off;
      // talking = clearly above the floor; silence = back near the floor (or far below the loudest speech).
      const recent = [];
      s.poll = setInterval(() => {
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        recent.push(rms);
        if (recent.length > 40) recent.shift();
        const floor = [...recent].sort((a, b) => a - b)[Math.floor(recent.length * 0.2)];
        s.maxLevel = Math.max(s.maxLevel, rms);
        setLevel(Math.min(1, rms * 8));
        const now = Date.now();
        const talkLevel = Math.max(SPEECH_LEVEL, floor * 2.2);
        const quietLevel = Math.max(SPEECH_LEVEL * 0.75, floor * 1.6, s.maxLevel * 0.2);
        if (rms > talkLevel && rms > quietLevel) {
          s.heard = true;
          s.lastSpeech = now;
        }
        const tapMode = s.released;
        if (tapMode && s.heard && now - s.lastSpeech > END_SILENCE_MS) end();
        if (!s.heard && now - s.startedAt > NO_SPEECH_MS) end();
        if (now - s.startedAt > MAX_MS) end();
      }, 100);
    } catch {
      /* meter is optional */
    }
  }

  function end() {
    const s = r.current;
    if (s.rec && s.rec.state === 'recording') s.rec.stop();
  }

  async function finish(s) {
    const ms = Date.now() - (s.startedAt || Date.now());
    const blob = new Blob(s.chunks, { type: s.rec?.mimeType || 'audio/webm' });
    s.chunks = []; // the recording lives only in this blob, which is sent once and then dropped
    const silentMic = s.ctx && s.maxLevel < 0.004; // the meter saw essentially nothing
    cleanup();
    setMode('hold');
    if (silentMic) {
      unhold();
      setState('idle');
      setErr(tt('noSound', lang));
      return;
    }
    // Nothing above the room's noise at all is silence; something we could not use is unclear.
    const unclear = (kind = 'unclear') => {
      misses.current += 1;
      const msg = kind === 'silence' ? UI.micSilence : misses.current >= 2 ? UI.micUnclear2 : UI.micUnclear1;
      if (onUnclear) return onUnclear(msg, { kind, misses: misses.current });
      setErr(pick(msg, lang));
      say?.(msg, {}, { id: 'mic-help' });
    };
    if (ms < 500 || blob.size < 1500 || (s.ctx && s.maxLevel < 0.012)) {
      unhold();
      setState('idle');
      unclear(s.heard ? 'unclear' : 'silence');
      return;
    }
    setState('busy');
    // roman: values for the English letter / RBI form (name, address) come back in Roman letters.
    const res = await transcribe(blob, langInfo(lang).sttHint, lang === 'hd' && !roman ? 'deva' : 'roman');
    // Only now may Arzi speak again (the callbacks below may say something).
    unhold();
    if (!mounted.current) return;
    setState('idle');
    if (res.keyNotSet) return setErr(ui('keyNotSet', lang));
    if (res.error) {
      const msg = errorText(res, 'mic');
      if (onError) onError(msg);
      else setErr(pick(msg, lang));
      return;
    }
    const text = (res.text || '').trim();
    if (!text || res.unclear) return unclear(s.heard ? 'unclear' : 'silence');
    setHeard(text); // "You said: …", so the user sees what Arzi heard
    setErr('');
    // Commands first ("aage", "dobara boliye", "letter padho", "speak in English", …): see lib/voiceCommands.js.
    if (runCommand(res.original || text) || runCommand(text)) {
      misses.current = 0;
      return;
    }
    const spokeLang = detectSpokenLanguage(res.original || text);
    if (onLangHint && spokeLang && spokeLang !== (lang === 'en' ? 'en' : 'hi')) onLangHint(spokeLang);
    if (onText(text, res) === false) return unclear();
    misses.current = 0;
  }

  function onDown(e) {
    e.preventDefault();
    if (!sttReady || state === 'busy' || state === 'starting') return;
    if (state === 'rec') return end(); // second tap stops
    begin();
  }

  function onUp(e) {
    e?.preventDefault?.();
    const s = r.current;
    if (!s.pressedAt || s.released) return;
    s.released = true;
    const held = Date.now() - s.pressedAt;
    if (held >= HOLD_MS && s.rec?.state === 'recording') end(); // hold-to-talk: release ends it
    else setMode('tap'); // quick tap: keep listening
  }

  const label = !sttReady
    ? ui('keyNotSet', lang)
    : state === 'starting'
      ? '…'
      : state === 'rec'
        ? mode === 'tap'
          ? tt('tapToStop', lang)
          : ui('listening', lang)
        : state === 'busy'
          ? ui('transcribing', lang)
          : tt('holdOrTap', lang);

  return (
    <div className="micwrap">
      <button
        type="button"
        className={`mic ${state === 'rec' ? 'rec' : ''} ${!sttReady ? 'off' : ''}`}
        style={compact ? { width: 72, height: 72, fontSize: '1.6rem', boxShadow: state === 'rec' ? undefined : '0 0 0 8px var(--blue-soft)' } : undefined}
        aria-label={label}
        aria-pressed={state === 'rec'}
        disabled={state === 'busy'}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && onDown(e)}
        onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && onUp(e)}
      >
        {state === 'busy' ? '…' : <Icon name={state === 'rec' ? 'stop' : 'mic'} size={compact ? 30 : 52} stroke={state === 'rec' ? 2.6 : 2} />}
      </button>
      {state === 'rec' && (
        <div className="meter" aria-hidden="true">
          <span style={{ width: `${Math.round(level * 100)}%` }} />
        </div>
      )}
      <div className="small muted" style={{ textAlign: 'center' }}>{label}</div>
      {showHeard && heard && state === 'idle' && (
        <div className="small muted heard" data-heard>
          {ui('youSaid', lang)}: “{heard}”
        </div>
      )}
      {err && <div className="banner err small">{err}</div>}
    </div>
  );
}
