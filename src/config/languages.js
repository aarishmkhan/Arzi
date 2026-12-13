// Three display modes. Both Hindi modes use the same Hindi words; only the
// script on screen differs. Speech is always Devanagari for Hindi (see strings.js).
export const LANGUAGES = [
  { code: 'en', label: 'English', short: 'EN', name: 'English', ttsLang: 'en-IN', sttHint: 'en', dateStyle: 'en', dateLong: 'enLong' },
  { code: 'hi', label: 'Hindi', short: 'Hi', name: 'Hindi (Roman script)', ttsLang: 'hi-IN', sttHint: 'hi', dateStyle: 'hi', dateLong: 'hi' },
  { code: 'hd', label: 'हिन्दी', short: 'हि', name: 'Hindi (Devanagari)', ttsLang: 'hi-IN', sttHint: 'hi', dateStyle: 'deva', dateLong: 'deva' },
];
export const DEFAULT_LANG = 'hi';
export const langInfo = (code) => LANGUAGES.find((l) => l.code === code) || LANGUAGES[1];
export const isHindi = (code) => code === 'hi' || code === 'hd';
/** Key used by the letter templates for this mode. */
export const tplLang = (code) => (code === 'en' ? 'en' : code === 'hd' ? 'hd' : 'hi');
