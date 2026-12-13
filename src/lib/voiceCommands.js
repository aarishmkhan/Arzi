// Spoken commands, recognised on any mic before the screen sees the words. Plain code, no AI.
//
// Two kinds:
//   phrases anywhere in a short utterance (6 words or fewer):
//     "speak in English" / "Hindi mein boliye"   → switch the language toggle
//     "Koi jawab nahi aaya" / "no reply came"    → the bank didn't reply (simulates the 30 days)
//   whole-utterance commands, so an answer that merely contains the word is never taken as one
//   ("paise wapas nahi aaye" is an answer; "wapas jao" is a command):
//     next      "aage", "next", "continue"
//     back      "peeche", "go back", "wapas jao"
//     repeat    "dobara boliye", "repeat", "phir se"
//     stop      "ruko", "stop", "bas"
//     help      "samjhaiye", "matlab?", "explain"
//     skip      "pata nahi", "chhod do", "skip", "I don't know"
//     readLetter, showLetter, gmail, copy, sent  (the letter screens)
//
// App handles the commands that work everywhere (language, back, stop, repeat, no reply). The rest go to
// whatever the current screen registered with useVoiceActions(); a command the screen has no use for is
// passed on to the screen as ordinary words.

import { useEffect, useRef } from 'react';

const YES = /^\s*(haan|ha|haa|haanji|han|hān|yes|yeah|yep|sahi|theek|thik|bilkul|ji haan|ji|हाँ|हां|हा|सही|ठीक|बिल्कुल|जी)(?![\p{L}\p{M}])/iu;
const NO = /(?<![\p{L}\p{M}])(nahi|nahin|nai|no|nope|नहीं|नही|ना)(?![\p{L}\p{M}])/iu;

/** "haan" / "nahi" (any script) → true / false, or null if unclear. */
export function yesNo(text) {
  if (NO.test(text)) return false;
  if (YES.test(text)) return true;
  return null;
}


const TO_EN = /(speak|talk|reply|answer)\b.{0,15}\benglish\b|\benglish\s+(mein|me|main)\s+(bolo|boliye|baat|bataiye)|(अंग्रेज़ी|अंग्रेजी|इंग्लिश)\s+में\s+(बोलो|बोलिए|बात|बताइए)/iu;
const TO_HI = /(speak|talk|reply|answer)\b.{0,15}\bhindi\b|\bhindi\s+(mein|me|main)\s+(bolo|boliye|baat|bataiye)|(हिंदी|हिन्दी)\s+में\s+(बोलो|बोलिए|बात|बताइए)/iu;
const NO_REPLY = /(koi\s+)?jawab\s+(nahi|nahin|nai)\s+(aaya|aya)|\bno\s+(reply|response)\b|didn'?t\s+(reply|respond)|(कोई\s+)?जवाब\s+नहीं\s+आया/iu;

// Politeness and filler around a command: "Arzi, aage chaliye please" → "aage chaliye".
const FILLER = /^(?:(?:arzi|arjee|arji|अर्ज़ी|अर्जी|please|plz|ok|okay|ओके|ji|जी|zara|jara|ज़रा|जरा|kripya|कृपया|ab|अब|achha|acha|अच्छा|hello|हेलो|hey)\s+)+|(?:\s+(?:please|plz|ji|जी|na|ना|zara|ज़रा|now|abhi|अभी))+$/giu;

const V = '(?:o|iye|ie|ye|e|en|na|ho|dijiye|do|de)'; // verb endings: kholo / kholiye / kholye / kholen …
const WHOLE = [
  ['next', new RegExp(`^(?:aage|age|aagey|आगे)(?:\\s+(?:chal${V}|chalte hain|badh${V}|ja${V}|jaiye|बढ़ो|बढ़िए|चलो|चलिए|जाओ|जाइए))?$|^(?:next|continue|go on|go ahead|move on|carry on|go next|नेक्स्ट)$`, 'iu')],
  ['back', new RegExp(`^(?:peeche|piche|peechhe|pichhe|पीछे)(?:\\s+(?:ja${V}|jaiye|chal${V}|जाओ|जाइए|चलो|चलिए))?$|^(?:wapas|vapas|वापस)\\s+(?:ja${V}|jaiye|chal${V}|जाओ|जाइए|चलो|चलिए)$|^(?:go back|back|previous|पिछला)$`, 'iu')],
  ['repeat', new RegExp(`^(?:dobara|dubara|doobara|दोबारा|दुबारा|phir se|fir se|फिर से|ek baar aur|ek baar phir|एक बार और|एक बार फिर)(?:\\s+(?:bol${V}|boliye|sun${V}|sunaiye|bataiye|बोलो|बोलिए|सुनाओ|सुनाइए|बताइए))?$|^(?:repeat|repeat (?:that|it|please)|say (?:it|that) again|again|pardon|come again|what did you say)$`, 'iu')],
  ['stop', /^(?:ruko|ruk jao|rukiye|ruk jaiye|bas|bas karo|chup|stop|stop talking|be quiet|quiet|रुको|रुक जाओ|रुकिए|बस|बस करो|चुप)$/iu],
  ['help', /^(?:samjhaiye|samjhao|samjha(?:iye|o)? ?na|matlab|matlab kya(?: hai)?|iska matlab|kya matlab|explain|explain (?:it|that|please)|what does (?:that|it|this) mean|what do you mean|i don'?t understand|samajh nahi aaya|समझाइए|समझाओ|मतलब|मतलब क्या है|क्या मतलब|समझ नहीं आया)$/iu],
  ['skip', /^(?:skip|skip it|skip this|chhod do|chhodo|chhodiye|chod do|chodo|pata nahi|pata nahin|nahi pata|nahin pata|maloom nahi|malum nahi|nahi maloom|yaad nahi|yaad nahin|i don'?t know|don'?t know|not sure|i don'?t remember|छोड़ दो|छोड़ो|छोड़िए|पता नहीं|नहीं पता|मालूम नहीं|याद नहीं)$/iu],
  ['readLetter', new RegExp(`^(?:(?:letter|chitthi|chithi|लेटर|चिट्ठी)\\s+(?:padh${V}|padhiye|sun${V}|sunao|sunaiye|padh ke sunao|पढ़ो|पढ़िए|सुनाओ|सुनाइए|पढ़कर सुनाओ)|read (?:the |my |me the )?letter|read (?:it|it out|it aloud)|read the letter aloud)$`, 'iu')],
  ['showLetter', new RegExp(`^(?:(?:letter|chitthi|लेटर|चिट्ठी)\\s+(?:dikha${V}|dikhaiye|dekhna hai|dekhni hai|dekh${V}|khol${V}|kholiye|दिखाओ|दिखाइए|देखना है|खोलो|खोलिए)|show (?:me )?(?:the |my )?letter|open (?:the |my )?letter|see (?:the )?letter)$`, 'iu')],
  ['gmail', new RegExp(`^(?:(?:g ?mail|email|e mail|mail|जीमेल|ईमेल|मेल)\\s+(?:khol${V}|kholiye|kar${V}|kariye|bhej${V}|bhejiye|bhej do|खोलो|खोलिए|करो|करिए|भेजो|भेजिए|भेज दो)|open (?:g ?mail|email|e mail|mail)|send (?:it )?(?:by|on|via|through) (?:g ?mail|email|e mail|mail)|email it|mail it|g ?mail)$`, 'iu')],
  ['copy', /^(?:copy|copy it|copy (?:the )?letter|copy kar(?:o|iye|do|dijiye| do| dijiye)|letter copy kar(?:o|iye|do| do)|कॉपी|कॉपी करो|कॉपी करिए|कॉपी कर दो|कापी करो)$/iu],
  ['sent', /^(?:(?:maine |mainey |main ne )?(?:bhej diya|bhej di|bhej diya hai|bhej dee|bhej chuka|bhej chuki|bhej diya maine)|(?:i have |i'?ve |i )?sent (?:it|the letter|the email)|(?:it'?s|it is|letter) sent|done sending|sent|(?:मैंने )?(?:भेज दिया|भेज दी|भेज दिया है|भेज चुका|भेज चुकी))$/iu],
];

/** The utterance as a command would be said: lower case, no punctuation or filler. */
export function normalizeCommand(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[-–]/g, ' ')
    .replace(/[^\p{L}\p{M}\p{N}'\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(FILLER, '')
    .replace(FILLER, '')
    .trim();
}

export function matchCommand(text) {
  const t = String(text || '').trim();
  // Only a short phrase is a command. A story that merely mentions "Hindi" or
  // "no response" ("customer care Hindi mein baat nahi karte…") is kept as the story.
  if (!t || t.split(/\s+/).filter(Boolean).length > 6) return null;
  if (TO_EN.test(t)) return 'toEnglish';
  if (TO_HI.test(t)) return 'toHindi';
  if (NO_REPLY.test(t)) return 'noReply';
  const n = normalizeCommand(t);
  for (const [cmd, re] of WHOLE) if (re.test(n)) return cmd;
  return null;
}

// ---- who acts on a command ----

let handler = null; // App: global commands, then the screen's
export function setCommandHandler(fn) {
  handler = fn;
}

const screenActions = new Map(); // registration id → { next, readLetter, … }
let nextId = 1;

/** Run a command on the current screen. Returns true if a screen acted on it. */
export function runScreenAction(cmd) {
  for (const actions of [...screenActions.values()].reverse()) {
    const fn = actions[cmd];
    if (typeof fn === 'function' && fn() !== false) return true;
  }
  return false;
}

/**
 * A screen's spoken commands, e.g. useVoiceActions({ next: confirm, readLetter: read }).
 * Several parts of one screen may register; the most recent registration is asked first.
 */
export function useVoiceActions(actions) {
  const ref = useRef(actions);
  ref.current = actions;
  useEffect(() => {
    const id = nextId++;
    const proxy = new Proxy({}, { get: (_, k) => ref.current?.[k] });
    screenActions.set(id, proxy);
    return () => screenActions.delete(id);
  }, []);
}

/** Returns true if the text was a command and was acted on. */
export function runCommand(text) {
  const cmd = matchCommand(text);
  return !!(cmd && handler && handler(cmd));
}
