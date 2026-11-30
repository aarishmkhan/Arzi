// All languages live here. Adding one means adding its strings in strings.js
// (ui + say) and, for speech, a browser voice code.
export const LANGUAGES = [
  { code: 'hi', label: 'हिन्दी', name: 'Hindi', ttsLang: 'hi-IN', sttHint: 'hi', script: 'Roman on screen, Devanagari for speech' },
  { code: 'en', label: 'English', name: 'English', ttsLang: 'en-IN', sttHint: 'en', script: 'Latin' },
];
export const DEFAULT_LANG = 'hi';
export const langInfo = (code) => LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
