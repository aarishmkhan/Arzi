// Sensitive-data masking. Runs on the server (every transcript) and in the
// browser (typed text and edits). Arzi never stores an OTP, PIN, CVV,
// password or full card number.

// "pin" / "पिन" never counts when it is a postal "PIN code" (an address, not a secret).
const KEYWORDS = [
  'otp', 'o\\.t\\.p', 'one time password', 'upi pin', 'atm pin', 'm-?pin', 'pin(?!\\s*-?\\s*code)', 'cvv', 'cvc', 'password', 'passcode',
  'ओटीपी', 'पिन(?!\\s*कोड)', 'पासवर्ड', 'सीवीवी',
];
// Whole words only: "shopping" must not match "pin".
const KW = `(?<![\\p{L}\\p{M}])(?:${KEYWORDS.join('|')})(?![\\p{L}\\p{M}])`;

// keyword … up to ~25 non-digit chars … 3–8 digits (allowing spaces between digits)
const KEYWORD_THEN_DIGITS = new RegExp(`(${KW})([^\\d\\n]{0,25}?)((?:\\d[\\s-]?){3,8})(?!\\d)`, 'giu');
// 3–8 digits … then keyword shortly after ("1234 mera pin hai")
const DIGITS_THEN_KEYWORD = new RegExp(`(?<!\\d)((?:\\d[\\s-]?){3,8})(\\s*(?:hai|is|tha|wala|वाला|है)?\\s*(?:mera|my|मेरा)?\\s*)(${KW})`, 'giu');
// Password-like: "password is abc123"
const PASSWORD_WORD = /((?:password|passcode|पासवर्ड)\s*(?:is|hai|है|:)?\s*)(\S{4,})/giu;
// 13–19 digit runs with optional spaces/dashes: candidate card numbers
const LONG_DIGITS = /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g;

export function luhnOk(digits) {
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

const dots = (s) => s.replace(/\d/g, '•');

/**
 * Mask sensitive data in free text.
 * @returns {{ text: string, found: string[] }} found: e.g. ['otp_or_pin', 'card_number']
 */
export function maskSensitive(input) {
  if (!input) return { text: input || '', found: [] };
  const found = new Set();
  let text = String(input);

  text = text.replace(LONG_DIGITS, (m) => {
    const digits = m.replace(/\D/g, '');
    if (digits.length >= 13 && digits.length <= 19 && luhnOk(digits)) {
      found.add('card_number');
      return '•••• •••• •••• ' + digits.slice(-4);
    }
    return m;
  });

  text = text.replace(KEYWORD_THEN_DIGITS, (_m, kw, mid, num) => {
    found.add('otp_or_pin');
    return kw + mid + dots(num);
  });
  text = text.replace(DIGITS_THEN_KEYWORD, (_m, num, mid, kw) => {
    found.add('otp_or_pin');
    return dots(num) + mid + kw;
  });
  text = text.replace(PASSWORD_WORD, (_m, lead) => {
    found.add('password');
    return lead + '••••••';
  });

  return { text, found: [...found] };
}

/** Keep only the last 4 digits of anything that looks like a card number. */
export function last4(value) {
  const d = String(value || '').replace(/\D/g, '');
  return d.length >= 4 ? d.slice(-4) : d;
}
