// Date maths in plain code. All dates are ISO strings "YYYY-MM-DD" and all
// arithmetic happens in UTC so the result never depends on the device's time
// zone. Day counts follow the convention used throughout Arzi:
//   deadline = start + N days; "from" = deadline + 1 day.

const DAY = 86400000;

export function isISODate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUTC(s));
}

export function toUTC(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = Date.UTC(y, m - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return NaN;
  return t;
}

export function fromUTC(t) {
  return new Date(t).toISOString().slice(0, 10);
}

export function addDays(iso, n) {
  return fromUTC(toUTC(iso) + n * DAY);
}

/** Whole days from a to b (b - a). Positive if b is later. */
export function diffDays(a, b) {
  return Math.round((toUTC(b) - toUTC(a)) / DAY);
}

export function maxDate(...dates) {
  return dates.filter(Boolean).sort().at(-1) || null;
}

export function todayISO(now = new Date()) {
  // Local calendar date of the user's device (India users: IST).
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Is `iso` within [from, to] (either bound may be null = open)? */
export function inEffect(iso, from, to) {
  if (from && iso < from) return false;
  if (to && iso > to) return false;
  return true;
}

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_DEVA = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];

/**
 * Format a date for display or speech.
 * style: 'en' → "30 Dec 2026"; 'enLong'/'hi' → "30 December 2026"; 'deva' → "30 दिसंबर 2026"
 */
export function fmtDate(iso, style = 'en', { year = true } = {}) {
  if (!isISODate(iso)) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const yr = year ? ` ${y}` : '';
  if (style === 'deva') return `${d} ${MONTHS_DEVA[m - 1]}${yr}`;
  if (style === 'enLong' || style === 'hi') return `${d} ${MONTHS_EN[m - 1]}${yr}`;
  return `${d} ${MONTHS_EN[m - 1].slice(0, 3)}${yr}`;
}

export const MONTH_NAMES_EN = MONTHS_EN;
export const MONTH_NAMES_DEVA = MONTHS_DEVA;
