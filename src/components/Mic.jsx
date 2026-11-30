import { useEffect, useRef, useState } from 'react';
import { transcribe } from '../lib/api.js';
import { ui } from '../config/strings.js';
import { langInfo } from '../config/languages.js';
import { stop as stopSpeaking } from '../lib/tts.js';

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

const T = {
  tapToStop: { en: 'Listening… tap to stop', hi: 'Sun rahi hoon… rokne ke liye dabaiye' },
  holdOrTap: { en: 'Hold to talk, or tap once', hi: 'Dabaa kar boliye, ya ek baar dabaiye' },
  noSound: {
    en: "No sound reached the microphone. Check Chrome's mic (lock icon in the address bar) and your system input device.",
    hi: 'Mic tak koi awaaz nahi pahunchi. Chrome ka mic (address bar mein lock icon) aur computer ka input device check kariye.',
  },
};
const tt = (k, lang) => T[k][lang] || T[k].en;

export default function Mic({ lang, sttReady, onText, onUnclear, compact = false }) {
  const [state, setState] = useState('idle'); // idle | starting | rec | busy
  const [mode, setMode] = useState('hold'); // hold | tap
  const [level, setLevel] = useState(0);
  const [err, setErr] = useState('');
  const r = useRef({}); // recorder, stream, audio context, timers, flags

  useEffect(() => () => cleanup(), []); // eslint-disable-line react-hooks/exhaustive-deps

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
    stopSpeaking(); // don't record Arzi's own voice
    setState('starting');
    const s = (r.current = { pressedAt: Date.now(), released: false, heard: false, maxLevel: 0, chunks: [] });
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot record audio here (it needs https or localhost).');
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
      setState('idle');
      setErr(ex?.name === 'NotAllowedError' ? (lang === 'hi' ? 'Mic ki permission nahi mili. Address bar ke lock icon se allow kariye.' : 'Microphone permission denied. Allow it from the lock icon in the address bar.') : ex?.name === 'NotFoundError' ? (lang === 'hi' ? 'Koi microphone nahi mila.' : 'No microphone found.') : String(ex?.message || ex));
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
      s.poll = setInterval(() => {
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        s.maxLevel = Math.max(s.maxLevel, rms);
        setLevel(Math.min(1, rms * 8));
        const now = Date.now();
        if (rms > SPEECH_LEVEL) {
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
    const silentMic = s.ctx && s.maxLevel < 0.004; // the meter saw essentially nothing
    cleanup();
    setMode('hold');
    if (silentMic) {
      setState('idle');
      setErr(tt('noSound', lang));
      return;
    }
    if (ms < 500 || blob.size < 1500 || (s.ctx && s.maxLevel < 0.012)) {
      setState('idle');
      onUnclear?.();
      return;
    }
    setState('busy');
    const res = await transcribe(blob, langInfo(lang).sttHint);
    setState('idle');
    if (res.keyNotSet) return setErr(ui('keyNotSet', lang));
    if (res.error) return setErr(res.message || res.error);
    const text = (res.text || '').trim();
    if (!text || res.unclear) return onUnclear?.();
    onText(text, res);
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
        style={compact ? { width: 72, height: 72, fontSize: '1.6rem' } : undefined}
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
        {state === 'busy' ? '…' : state === 'rec' ? '■' : '🎙'}
      </button>
      {state === 'rec' && (
        <div className="meter" aria-hidden="true">
          <span style={{ width: `${Math.round(level * 100)}%` }} />
        </div>
      )}
      <div className="small muted" style={{ textAlign: 'center' }}>{label}</div>
      {err && <div className="banner err small">{err}</div>}
    </div>
  );
}
