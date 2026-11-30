// Server-side configuration. Keys are read from the environment only and are
// never sent to the browser. Every value is optional: with no keys, the app
// runs in demo / typed mode and the AI routes answer "key not set".

const clean = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');

const openaiKey = clean(process.env.OPENAI_API_KEY);
const looksLikePlaceholder = (k) => !k || /your-key|placeholder|xxxx/i.test(k);

export const config = {
  port: Number(process.env.PORT) || 3000,
  stt: {
    apiKey: clean(process.env.STT_API_KEY) || openaiKey,
    baseUrl: (clean(process.env.STT_BASE_URL) || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: clean(process.env.STT_MODEL) || 'gpt-transcribe',
  },
  llm: {
    apiKey: clean(process.env.LLM_API_KEY) || openaiKey,
    baseUrl: (clean(process.env.LLM_BASE_URL) || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: clean(process.env.LLM_MODEL) || 'gpt-6-luna',
  },
};

export const hasSttKey = () => !looksLikePlaceholder(config.stt.apiKey);
export const hasLlmKey = () => !looksLikePlaceholder(config.llm.apiKey);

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
