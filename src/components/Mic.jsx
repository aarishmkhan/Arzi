import { useEffect, useRef, useState } from 'react';
import { transcribe } from '../lib/api.js';
import { ui } from '../config/strings.js';
import { langInfo } from '../config/languages.js';

// Hold-to-talk microphone. Records with the browser's noise suppression and
// sends the audio to the server, which calls Whisper with the toggle's
// language as the hint. Without a key it shows "key not set".
export default function Mic({ lang, sttReady, onText, onUnclear, compact = false }) {
  const [state, setState] = useState('idle'); // idle | rec | busy
  const [err, setErr] = useState('');
  const rec = useRef(null);
  const chunks = useRef([]);
  const startedAt = useRef(0);
  const stream = useRef(null);

  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  async function start(e) {
    e.preventDefault();
    if (!sttReady || state !== 'idle') return;
    setErr('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot record audio here (needs https or localhost).');
      stream.current = await navigator.mediaDevices.getUserMedia({
        audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true, channelCount: 1 },
      });
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';
      const mr = new MediaRecorder(stream.current, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      mr.ondataavailable = (ev) => ev.data.size && chunks.current.push(ev.data);
      mr.onstop = finish;
      mr.start();
      rec.current = mr;
      startedAt.current = Date.now();
      setState('rec');
    } catch (ex) {
      setErr(ex?.name === 'NotAllowedError' ? 'Microphone permission denied.' : String(ex?.message || ex));
      setState('idle');
    }
  }

  function end(e) {
    e?.preventDefault?.();
    if (rec.current && rec.current.state === 'recording') rec.current.stop();
  }

  async function finish() {
    stream.current?.getTracks().forEach((t) => t.stop());
    const ms = Date.now() - startedAt.current;
    const blob = new Blob(chunks.current, { type: rec.current?.mimeType || 'audio/webm' });
    rec.current = null;
    if (ms < 700 || blob.size < 2000) {
      setState('idle');
      onUnclear?.();
      return;
    }
    setState('busy');
    const r = await transcribe(blob, langInfo(lang).sttHint);
    setState('idle');
    if (r.keyNotSet) return setErr(ui('keyNotSet', lang));
    if (r.error) return setErr(r.message || r.error);
    const text = (r.text || '').trim();
    if (!text || r.unclear) return onUnclear?.();
    onText(text, r);
  }

  const label = !sttReady ? ui('keyNotSet', lang) : state === 'rec' ? ui('listening', lang) : state === 'busy' ? ui('transcribing', lang) : ui('holdToTalk', lang);

  return (
    <div className="micwrap">
      <button
        type="button"
        className={`mic ${state === 'rec' ? 'rec' : ''} ${!sttReady ? 'off' : ''}`}
        style={compact ? { width: 72, height: 72, fontSize: '1.6rem' } : undefined}
        aria-label={label}
        disabled={state === 'busy'}
        onPointerDown={start}
        onPointerUp={end}
        onPointerLeave={end}
        onPointerCancel={end}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && start(e)}
        onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && end(e)}
      >
        {state === 'busy' ? '…' : '🎙'}
      </button>
      <div className="small muted" style={{ textAlign: 'center' }}>{label}</div>
      {err && <div className="banner err small">{err}</div>}
    </div>
  );
}
