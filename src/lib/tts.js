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
let cloud = false; // server voice (OpenAI TTS) available
let audioEl = null;
let aborter = null;
// While the mic records AND until its transcript comes back, Arzi must not talk
// (R2-3: a line was heard while speech was still being processed). Each mic takes
// its own hold, so one mic finishing can't release another's.
const holds = new Set();
// Server voice health: after a slow or failed line, use the browser voice for a while.
const FIRST_AUDIO_MS = 8000; // a line whose first audio isn't ready by then is spoken by the browser voice
const AUDIO_FETCH_MS = 13000; // give up on one chunk of server audio after this
const CLOUD_PAUSE_MS = 120000; // after a failure, skip the server voice for 2 minutes
let cloudPausedUntil = 0;
const audioCache = new Map(); // lang|text -> Promise<Blob>, so prefetched lines play instantly
// Which line (id) and which sentence of it Arzi is saying right now, so the screen can highlight it.
let current = null; // { id, i, n } or null
const spokenListeners = new Set();
function setCurrent(v) {
  current = v;
  spokenListeners.forEach((fn) => fn(v));
}
export function onSpokenChange(fn) {
  spokenListeners.add(fn);
  return () => spokenListeners.delete(fn);
}
export function currentSpoken() {
  return current;
}

/**
 * Called by the mic when it starts. Stops any speech, and new speech is dropped
 * until the returned release() is called (after the transcript is back).
 */
export function holdSpeech() {
  const token = {};
  holds.add(token);
  stop();
  return () => holds.delete(token);
}
export function speechHeld() {
  return holds.size > 0;
}

/** Use the server's voice (set when /api/health reports a TTS key and the connection check passes). */
export function setCloudVoice(on) {
  cloud = !!on;
  if (cloud) cloudPausedUntil = 0;
}
/** Server voice in use right now (configured, and not paused after a failure). */
export function usingCloudVoice() {
  return cloud && Date.now() >= cloudPausedUntil;
}
function pauseCloudVoice(why) {
  cloudPausedUntil = Date.now() + CLOUD_PAUSE_MS;
  console.warn('[arzi tts] server voice paused for 2 minutes; using the browser voice:', why);
}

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
  // Prefer voices built into the device (e.g. Lekha on Mac): Chrome's online
  // "Google" voices stream over the network and are the ones that get stuck.
  return (
    voices.find((v) => norm(v) === bcp47 && v.localService) ||
    voices.find((v) => norm(v) === bcp47) ||
    voices.find((v) => norm(v).startsWith(base + '-') && v.localService) ||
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
  if (audioEl) {
    audioEl.pause();
    audioEl = null;
  }
  aborter?.abort();
  aborter = null;
  queue = [];
  setSpeaking(false);
  setCurrent(null);
}

/**
 * Speak text. Resolves to:
 *   'ok'       speaking started
 *   'novoice'  voices are loaded but none matches the language
 *   'nosupport'
 * @param {string} text
 * @param {'hi-IN'|'en-IN'} bcp47
 */
/**
 * Make numbers safe to read aloud: "₹1,300" → "1300 रुपये" / "1300 rupees", and
 * no grouping commas ("18,400" → "18400"). Grouped digits inside Hindi were
 * misread (heard "1013" for 1,300).
 */
export function speechText(text, bcp47 = 'hi-IN') {
  const hi = bcp47.startsWith('hi');
  return String(text)
    .replace(/₹\s?(\d[\d,]*(?:\.\d+)?)/g, (_, n) => `${n.replace(/,/g, '')} ${hi ? 'रुपये' : 'rupees'}`)
    .replace(/(\d),(?=\d{2,3}\b)/g, '$1')
    .replace(/(\d),(?=\d)/g, '$1');
}

/**
 * lead: a short line said first ("7 नवंबर, ठीक है।"). With the server voice it is its own audio, so the
 * line after it still plays from the prefetched cache instead of waiting for a new, longer request.
 */
export async function speak(rawText, bcp47 = 'hi-IN', { id = null, lead = '' } = {}) {
  if (!rawText || speechHeld()) return 'ok';
  const leadText = lead ? speechText(lead, bcp47) : '';
  const main = speechText(rawText, bcp47);
  const text = leadText ? `${leadText} ${main}` : main;
  stop();
  const mine = gen;
  if (usingCloudVoice()) {
    const r = await speakCloud(main, bcp47, mine, id, leadText);
    if (r === 'ok' || mine !== gen) return 'ok';
    // server voice failed: fall back to the browser's voice below
  }
  if (!synth) return 'nosupport';
  await voicesReady();
  if (mine !== gen) return 'ok'; // something newer stopped or replaced this
  const voice = pickVoice(bcp47);
  if (!voice && voices.length) return 'novoice';
  const parts = splitSentences(text);
  const n = parts.length;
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
      u.onstart = () => mine === gen && id && setCurrent({ id, i, n });
      if (i === parts.length - 1) u.onend = () => (setSpeaking(false), mine === gen && setCurrent(null));
      return u;
    });
    queue.forEach((u) => synth.speak(u));
  }, 120);
  return 'ok';
}

/**
 * Group whole sentences into chunks of at most ~max characters. Each chunk is ONE
 * request to the server voice, so a line is spoken in one breath at one steady pace
 * (voicing every sentence separately made short phrases like "सही है?" come out
 * faster or slower than the sentence before them).
 * @returns {{ text: string, sentences: string[], first: number }[]}  first = index of its first sentence in the line
 */
export function chunkSentences(text, max = 600) {
  const out = [];
  let cur = null;
  splitSentences(text).forEach((sentence, i) => {
    if (cur && (cur.text + ' ' + sentence).length > max) {
      out.push(cur);
      cur = null;
    }
    if (!cur) cur = { text: sentence, sentences: [sentence], first: i };
    else {
      cur.text += ' ' + sentence;
      cur.sentences.push(sentence);
    }
  });
  if (cur) out.push(cur);
  return out;
}

export function chunkText(text, max = 600) {
  return chunkSentences(text, max).map((c) => c.text);
}

/**
 * Which sentence of a chunk is being heard, from how far the audio has played.
 * One audio file holds several sentences, so this estimates by their length.
 */
export function sentenceAt(chunk, fraction) {
  const lens = chunk.sentences.map((x) => x.length);
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  for (let k = 0; k < lens.length; k++) {
    acc += lens[k];
    if (fraction < acc / total) return chunk.first + k;
  }
  return chunk.first + lens.length - 1;
}

function getBlob(text, lang) {
  const key = lang + '|' + text;
  if (audioCache.has(key)) return audioCache.get(key);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), AUDIO_FETCH_MS);
  const p = fetch('/api/speak', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, lang }),
    signal: ctrl.signal,
  })
    .then((res) => {
      if (!res.ok) throw new Error('tts ' + res.status);
      return res.blob();
    })
    .finally(() => clearTimeout(timer));
  p.catch(() => audioCache.delete(key)); // only keep successes
  audioCache.set(key, p);
  if (audioCache.size > 120) audioCache.delete(audioCache.keys().next().value);
  return p;
}

function abortable(p, signal) {
  if (!signal) return p;
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException('Aborted', 'AbortError'));
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    p.then(resolve, reject);
  });
}

async function fetchAudio(text, lang, signal) {
  const blob = await abortable(getBlob(text, lang), signal);
  return URL.createObjectURL(blob);
}

/** Start generating the server voice for a line now, so it plays without delay later (same chunks as speak()). */
export function prefetch(rawText, bcp47 = 'hi-IN', { id = null } = {}) {
  if (!usingCloudVoice() || !rawText) return;
  const lang = bcp47.startsWith('hi') ? 'hi' : 'en';
  for (const c of chunkText(speechText(rawText, bcp47))) getBlob(c, lang).catch(() => {});
}

function withLimit(p, ms) {
  let timer;
  return Promise.race([p, new Promise((_, reject) => (timer = setTimeout(() => reject(new Error('server voice too slow')), ms)))]).finally(() =>
    clearTimeout(timer),
  );
}

/** Play text with the server voice, chunk by chunk (next chunk fetched while one plays). */
async function speakCloud(text, bcp47, mine, id, leadText = '') {
  const lang = bcp47.startsWith('hi') ? 'hi' : 'en';
  const chunks = chunkSentences(text);
  if (leadText) chunks.unshift({ text: leadText, sentences: [], first: 0, lead: true }); // not highlighted
  const n = chunks.reduce((k, c) => k + c.sentences.length, 0);
  aborter = new AbortController();
  const signal = aborter.signal;
  setSpeaking(true);
  let next = fetchAudio(chunks[0].text, lang, signal);
  for (let i = 0; i < chunks.length; i++) {
    let url;
    try {
      // The first audio must be ready soon, or the line is said by the browser voice
      // instead (talking 10 s late, over whatever the user is doing, is worse).
      url = i === 0 ? await withLimit(next, FIRST_AUDIO_MS) : await next;
    } catch (e) {
      if (mine !== gen) return 'ok';
      lastError = String(e?.message || e);
      console.warn('[arzi tts] server voice failed:', lastError);
      pauseCloudVoice(lastError);
      if (i === 0) {
        setSpeaking(false);
        return 'fail';
      }
      break;
    }
    if (mine !== gen) return 'ok';
    next = i + 1 < chunks.length ? fetchAudio(chunks[i + 1].text, lang, signal) : null;
    next?.catch(() => {});
    const a = new Audio(url);
    audioEl = a;
    if (id && !chunks[i].lead) {
      // Highlight follows the audio: the sentence whose share of the text has been played.
      const chunk = chunks[i];
      let shown = chunk.first;
      setCurrent({ id, i: shown, n });
      a.ontimeupdate = () => {
        if (mine !== gen || !(a.duration > 0)) return;
        const k = sentenceAt(chunk, a.currentTime / a.duration);
        if (k !== shown) setCurrent({ id, i: (shown = k), n });
      };
    }
    try {
      await a.play();
    } catch (e) {
      URL.revokeObjectURL(url);
      lastError = String(e?.name || e);
      console.warn('[arzi tts] audio play blocked:', lastError);
      if (i === 0) {
        setSpeaking(false);
        return 'fail';
      }
      break;
    }
    await new Promise((resolve) => {
      a.onended = resolve;
      a.onerror = resolve;
      a.onpause = resolve;
    });
    URL.revokeObjectURL(url);
    if (mine !== gen) return 'ok';
  }
  if (mine === gen) {
    setSpeaking(false);
    setCurrent(null);
  }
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
  if (usingCloudVoice()) return { count: voices.length, cloud: true, hi: 'OpenAI', en: 'OpenAI' };
  const hi = pickVoice('hi-IN');
  const en = pickVoice('en-IN');
  return { count: voices.length, hi: hi ? `${hi.name} (${hi.lang})` : null, en: en ? `${en.name} (${en.lang})` : null };
}
