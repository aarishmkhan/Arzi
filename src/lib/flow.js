// Small decisions about the path to the verdict, kept as plain functions so they can be tested.

/** Story screen: one short nudge (not the greeting again) after this long with no answer and no tap. */
export const STORY_NUDGE_MS = 10000;

/** A spoken story is sent on its own after this many seconds, unless the user types, taps the mic or cancels. */
export const AUTO_SEND_SECONDS = 3;

/** Send a spoken story automatically only when it is long enough to be a story, not "haan" or a stray word. */
export function shouldAutoSend(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length >= 4;
}

/**
 * Show the verdict card before any identity question: the complaint type has a rule
 * that judges it, its deciding facts are all known, and the user hasn't seen it yet.
 */
export function verdictFirst(c, ev) {
  return !!(c && ev && !c.verdictSeen && ev.decisiveMissing.length === 0 && (ev.verdict === 'wrong' || ev.verdict === 'allowed'));
}

/**
 * How the verdict card looks: the same status, pill and colour as the late-fee row
 * on the rule check, so the judge sees one signal ("In your favour", red) throughout.
 */
export function verdictLook(ev) {
  const rule = ev?.results?.find((r) => r.check === 'lateFee') || null;
  const status = rule?.status || (ev?.verdict === 'wrong' ? 'red' : ev?.verdict === 'allowed' ? 'green' : 'amber');
  return { status, rule };
}
