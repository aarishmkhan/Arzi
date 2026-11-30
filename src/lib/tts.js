// Browser text-to-speech (free, no key). Hindi is spoken from Devanagari with a
// hi-IN voice, English with en-IN, one sentence at a time. If the browser has
// no voice for the language, we say so and the text stays on screen.
//
// Chrome quirks handled here:
//  - voices load asynchronously (getVoices() is empty at first);
//  - speak() straight after cancel() is sometimes dropped, so we wait a moment;
//  - utterances can be garbage-collected mid-speech, so we keep references;
//  - the queue can get stuck "paused", so we call resume().

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let voices = [];
const listeners = new Set();
let speaking = false;
let queue = []; // keep utterances referenced while they play
let pending = null;
let lastError = '';
let gen = 0; // bumps on every stop(); a speak() started earlier is then abandoned

function loadVoices() {
  if (synth) voices = synth.getVoices();
  return voices;
}
if (synth) {
  loadVoices();
  synth.addEventListener?.('voiceschanged', loadVoices);
}

/** Resolve once voices are available (or after a short wait). */
export function voicesReady(timeout = 1500) {
  if (!synth) return Promise.resolve([]);
  if (loadVoices().length) return Promise.resolve(voices);
  return new Promise((resolve) => {
    const done = () => resolve(loadVoices());
    synth.addEventListener?.('voiceschanged', done, { once: true });
    setTimeout(done, timeout);
  });
}

export function ttsSupported() {
  return !!synth;
}

export function pickVoice(bcp47) {
  if (!voices.length) loadVoices();
  const base = bcp47.split('-')[0];
  const norm = (v) => (v.lang || '').replace('_', '-');
  return (
    voices.find((v) => norm(v) === bcp47 && /google/i.test(v.name)) ||
    voices.find((v) => norm(v) === bcp47) ||
    voices.find((v) => norm(v).startsWith(base + '-')) ||
    voices.find((v) => norm(v).startsWith(base)) ||
    null
  );
}

export function hasVoiceFor(bcp47) {
  return !!pickVoice(bcp47);
}

export function splitSentences(text) {
  return String(text)
    .split(/(?<=[।.!?])\s+|\n+/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

function setSpeaking(v) {
  speaking = v;
  listeners.forEach((fn) => fn(v));
}

export function onSpeakingChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function isSpeaking() {
  return speaking;
}

export function lastTtsError() {
  return lastError;
}

export function stop() {
  gen++;
  clearTimeout(pending);
  if (synth) synth.cancel();
  queue = [];
  setSpeaking(false);
}

/**
 * Speak text. Resolves to:
 *   'ok'       speaking started
 *   'novoice'  voices are loaded but none matches the language
 *   'nosupport'
 * @param {string} text
 * @param {'hi-IN'|'en-IN'} bcp47
 */
export async function speak(text, bcp47 = 'hi-IN') {
  if (!synth) return 'nosupport';
  if (!text) return 'ok';
  stop();
  const mine = gen;
  await voicesReady();
  if (mine !== gen) return 'ok'; // something newer stopped or replaced this
  const voice = pickVoice(bcp47);
  if (!voice && voices.length) return 'novoice';
  const parts = splitSentences(text);
  setSpeaking(true);
  pending = setTimeout(() => {
    if (mine !== gen) return;
    try {
      synth.resume();
    } catch {
      /* ignore */
    }
    queue = parts.map((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = bcp47;
      try {
        if (voice) u.voice = voice;
      } catch {
        /* fall back to the browser's default voice for u.lang */
      }
      u.rate = bcp47.startsWith('hi') ? 0.95 : 1;
      u.onerror = (e) => {
        if (e.error && e.error !== 'interrupted' && e.error !== 'canceled') {
          lastError = e.error;
          console.warn('[arzi tts]', e.error);
        }
        if (i === parts.length - 1) setSpeaking(false);
      };
      if (i === parts.length - 1) u.onend = () => setSpeaking(false);
      return u;
    });
    queue.forEach((u) => synth.speak(u));
  }, 120);
  return 'ok';
}

/** Read digits back in groups of four: "633412987105" → "6334 1298 7105". */
export function digitGroups(s) {
  return String(s || '')
    .replace(/\s+/g, '')
    .replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** For the sound check on the start screen. */
export function voiceSummary() {
  loadVoices();
  const hi = pickVoice('hi-IN');
  const en = pickVoice('en-IN');
  return { count: voices.length, hi: hi ? `${hi.name} (${hi.lang})` : null, en: en ? `${en.name} (${en.lang})` : null };
}
