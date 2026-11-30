// Spoken commands from the build spec, recognised on any mic:
//   "speak in English" / "Hindi mein boliye"  → switch the language toggle
//   "Koi jawab nahi aaya" / "no reply came"   → the bank didn't reply (step 8)
// App registers the handler; Mic asks it first and skips onText if it acted.

const TO_EN = /(speak|talk|reply|answer)\b.{0,15}\benglish\b|\benglish\s+(mein|me|main)\s+(bolo|boliye|baat|bataiye)|(अंग्रेज़ी|अंग्रेजी|इंग्लिश)\s+में\s+(बोलो|बोलिए|बात|बताइए)/iu;
const TO_HI = /(speak|talk|reply|answer)\b.{0,15}\bhindi\b|\bhindi\s+(mein|me|main)\s+(bolo|boliye|baat|bataiye)|(हिंदी|हिन्दी)\s+में\s+(बोलो|बोलिए|बात|बताइए)/iu;
const NO_REPLY = /(koi\s+)?jawab\s+(nahi|nahin|nai)\s+(aaya|aya)|\bno\s+(reply|response)\b|didn'?t\s+(reply|respond)|(कोई\s+)?जवाब\s+नहीं\s+आया/iu;

export function matchCommand(text) {
  const t = String(text || '').trim();
  // Only a short phrase is a command. A story that merely mentions "Hindi" or
  // "no response" ("customer care Hindi mein baat nahi karte…") is kept as the story.
  if (t.split(/\s+/).filter(Boolean).length > 6) return null;
  if (TO_EN.test(t)) return 'toEnglish';
  if (TO_HI.test(t)) return 'toHindi';
  if (NO_REPLY.test(t)) return 'noReply';
  return null;
}

let handler = null;
export function setCommandHandler(fn) {
  handler = fn;
}
/** Returns true if the text was a command and was acted on. */
export function runCommand(text) {
  const cmd = matchCommand(text);
  return !!(cmd && handler && handler(cmd));
}
