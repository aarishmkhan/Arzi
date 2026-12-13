// Server-side configuration. Keys are read from the environment only and are
// never sent to the browser. Every value is optional: with no keys, the app
// runs in demo / typed mode and the AI routes answer "key not set".

const clean = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');

const openaiKey = clean(process.env.OPENAI_API_KEY);
const groqKey = clean(process.env.GROQ_API_KEY);
const looksLikePlaceholder = (k) => !k || /your-key|placeholder|xxxx/i.test(k);

export const config = {
  port: Number(process.env.PORT) || 3000,
  stt: {
    apiKey: clean(process.env.STT_API_KEY) || openaiKey,
    baseUrl: (clean(process.env.STT_BASE_URL) || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: clean(process.env.STT_MODEL) || 'gpt-transcribe',
  },
  // Backup speech-to-text, used when the main one fails or is too slow. Setting GROQ_API_KEY is enough.
  sttBackup: {
    apiKey: clean(process.env.STT_BACKUP_API_KEY) || groqKey,
    baseUrl: (clean(process.env.STT_BACKUP_BASE_URL) || 'https://api.groq.com/openai/v1').replace(/\/$/, ''),
    model: clean(process.env.STT_BACKUP_MODEL) || 'whisper-large-v3',
  },
  tts: {
    apiKey: clean(process.env.TTS_API_KEY) || openaiKey,
    baseUrl: (clean(process.env.TTS_BASE_URL) || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: clean(process.env.TTS_MODEL) || 'gpt-4o-mini-tts',
    voice: clean(process.env.TTS_VOICE) || 'marin',
    // Set TTS_ENABLED=false to always use the free browser voice.
    enabled: clean(process.env.TTS_ENABLED).toLowerCase() !== 'false',
  },
  llm: {
    apiKey: clean(process.env.LLM_API_KEY) || openaiKey,
    baseUrl: (clean(process.env.LLM_BASE_URL) || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: clean(process.env.LLM_MODEL) || 'gpt-6-luna',
  },
};

// How long to wait for each AI call before giving up (milliseconds). Kept short:
// on slow hall Wi-Fi a clear "network is slow, type instead" beats a minute of "…".
// The browser waits a little longer than these (src/lib/api.js), so the server's
// own clean error arrives first.
export const TIMEOUTS = {
  stt: 15000, // speech-to-text, when there is no backup
  sttFirst: 9000, // the main speech-to-text, when a backup is set: give up sooner and let the backup try
  sttBackup: 10000, // the backup speech-to-text
  sttBudget: 22000, // all of /api/transcribe (both tries + transliteration), inside the browser's 25 s
  translit: 6000, // Devanagari → Roman after speech-to-text (optional; skipped on timeout)
  extract: 15000, // facts from the story
  draft: 30000, // AI letter redraft (the template letter stays if this fails)
  tts: 12000, // one chunk of Arzi's voice
  check: 5000, // the start screen's connection check
};

export const hasSttPrimary = () => !looksLikePlaceholder(config.stt.apiKey);
/** A backup that is really different from the main one (not the same provider with the same key). */
export const hasSttBackup = () =>
  !looksLikePlaceholder(config.sttBackup.apiKey) && !(config.sttBackup.baseUrl === config.stt.baseUrl && config.sttBackup.apiKey === config.stt.apiKey);
/** The mic works if either speech-to-text has a key. */
export const hasSttKey = () => hasSttPrimary() || hasSttBackup();
export const hasLlmKey = () => !looksLikePlaceholder(config.llm.apiKey);
export const hasTtsKey = () => config.tts.enabled && !looksLikePlaceholder(config.tts.apiKey);

export function providerName(baseUrl) {
  try {
    const host = new URL(baseUrl).hostname;
    if (host.includes('groq')) return 'Groq';
    if (host.includes('openai')) return 'OpenAI';
    return host;
  } catch {
    return 'custom';
  }
}

/**
 * Speech-to-text for /api/health: the provider that answers first (the main one, or the
 * backup if only it has a key), and the backup when both are set.
 */
export function sttHealth() {
  const first = hasSttPrimary() ? config.stt : hasSttBackup() ? config.sttBackup : config.stt;
  return {
    keySet: hasSttKey(),
    provider: providerName(first.baseUrl),
    model: first.model,
    backup: hasSttPrimary() && hasSttBackup() ? { provider: providerName(config.sttBackup.baseUrl), model: config.sttBackup.model } : null,
  };
}
