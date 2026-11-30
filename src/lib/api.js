// Calls to the Arzi server. Every call degrades gracefully: a "key not set"
// answer is returned as { keyNotSet: true } so the screen can say so.

async function call(path, opts) {
  try {
    const res = await fetch(path, opts);
    const data = await res.json().catch(() => ({}));
    if (res.status === 503 && data.error === 'key_not_set') return { keyNotSet: true, ...data };
    if (!res.ok) return { error: data.error || `http_${res.status}`, message: data.message };
    return data;
  } catch (e) {
    return { error: 'network', message: String(e?.message || e) };
  }
}

export const getHealth = () => call('/api/health');

export const transcribe = (blob, lang, script = 'roman') =>
  call(`/api/transcribe?lang=${encodeURIComponent(lang)}&script=${encodeURIComponent(script)}`, {
    method: 'POST',
    headers: { 'Content-Type': blob.type || 'audio/webm' },
    body: blob,
  });

const json = (path, body) =>
  call(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const extractFacts = (body) => json('/api/extract', body);
export const draftLetter = (body) => json('/api/draft', body);
