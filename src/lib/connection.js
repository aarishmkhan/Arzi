// The start screen's connection check (/api/check), summarised for display.

const SLOW_MS = 3000;

/**
 * Result of the connection check, one line per provider (usually just OpenAI):
 * key rejected, can't reach it, slow, or connected. Problems show as a warning
 * near the top; "connected" stays small at the bottom.
 */
export function connLines(conn) {
  if (!conn || typeof conn !== 'object' || conn.error) return [];
  const byProvider = new Map();
  for (const svc of ['stt', 'sttBackup', 'llm', 'tts']) {
    const r = conn[svc];
    if (!r?.keySet) continue;
    const state = r.reason === 'key_rejected' ? 'key' : !r.ok ? 'down' : r.ms > SLOW_MS ? 'slow' : 'ok';
    const rank = { key: 3, down: 2, slow: 1, ok: 0 }[state];
    const prev = byProvider.get(r.provider);
    if (!prev || rank > prev.rank) byProvider.set(r.provider, { provider: r.provider, state, rank, ms: r.ms });
  }
  return [...byProvider.values()];
}

/**
 * The start screen's "Try a demo" button is the fallback for when live voice can't work: shown with no
 * speech key (fresh clone, Docker), or when the connection check found a problem (a key rejected, a service
 * down or slow, Arzi's own server unreachable). With a working key the start screen is just the mic.
 */
export function showDemoButton(health, conn) {
  if (!health?.stt?.keySet) return true;
  if (conn && typeof conn === 'object' && (conn.error || connLines(conn).some((l) => l.state !== 'ok'))) return true;
  return false;
}
