// Browser text-to-speech (free, no key). Hindi is spoken from Devanagari with a
// hi-IN voice, English with en-IN, one sentence at a time. If the browser has
// no voice for the language, we say so and the text stays on screen.

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let voices = [];
let listeners = new Set();
let speaking = false;

function loadVoices() {
  if (!synth) return;
  voices = synth.getVoices();
}
if (synth) {
  loadVoices();
  synth.onvoiceschanged = loadVoices;
}

export function ttsSupported() {
  return !!synth;
}

export function pickVoice(bcp47) {
  if (!voices.length) loadVoices();
  const base = bcp47.split('-')[0];
  return (
    voices.find((v) => v.lang === bcp47 && /google/i.test(v.name)) ||
    voices.find((v) => v.lang === bcp47) ||
    voices.find((v) => v.lang?.replace('_', '-').startsWith(base + '-')) ||
    voices.find((v) => v.lang?.startsWith(base)) ||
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

export function stop() {
  if (synth) synth.cancel();
  setSpeaking(false);
}

/**
 * Speak text. Returns false if no voice is available for the language.
 * @param {string} text
 * @param {'hi-IN'|'en-IN'} bcp47
 */
export function speak(text, bcp47 = 'hi-IN') {
  if (!synth || !text) return false;
  const voice = pickVoice(bcp47);
  if (!voice && voices.length) return false;
  synth.cancel();
  const parts = splitSentences(text);
  setSpeaking(true);
  parts.forEach((part, i) => {
    const u = new SpeechSynthesisUtterance(part);
    u.lang = bcp47;
    if (voice) u.voice = voice;
    u.rate = bcp47.startsWith('hi') ? 0.95 : 1;
    if (i === parts.length - 1) {
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
    }
    synth.speak(u);
  });
  return true;
}

/** Read digits back in groups of four: "633412987105" → "6334 1298 7105". */
export function digitGroups(s) {
  return String(s || '')
    .replace(/\s+/g, '')
    .replace(/(\d{4})(?=\d)/g, '$1 ');
}
