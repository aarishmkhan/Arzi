import Mic from './Mic.jsx';
import { Spoken } from './bits.jsx';
import { ui } from '../config/strings.js';
import { yesNo } from '../lib/voiceCommands.js';

/** "Say: haan · dobara · peeche": the words this screen understands, as small chips. */
export function SayChips({ chips, lang }) {
  if (!chips?.length) return null;
  return (
    <div className="say-chips" data-say-chips>
      <span className="muted">{ui('sayLabel', lang)}</span>
      {chips.map((k) => (
        <span key={k} className="chip">
          {ui(k, lang)}
        </span>
      ))}
    </div>
  );
}

/**
 * The mic for a screen that is otherwise only buttons (verdict, rule check, today): Arzi has just said
 * what to reply ("Complaint aage badhaayein? 'Haan' boliye."), so "haan" / "nahi" do the screen's main and
 * second action. Commands ("aage", "dobara", "peeche", "letter padho", …) work here like on every mic.
 * Without a speech-to-text key there is no mic, and the screen's buttons are all there is, as before.
 */
export default function VoiceNav({ ctx, prompt, chips = ['cmdYes', 'cmdRepeat', 'cmdBack'], onYes, onNo }) {
  const { lang, sttReady, say, onLangHint, L } = ctx;
  if (!sttReady) return null;
  const onText = (tx) => {
    const yn = yesNo(tx);
    if (yn === true && onYes) return void onYes();
    if (yn === false && onNo) return void onNo();
    return false; // not a reply this screen can use: the mic re-asks
  };
  return (
    <div className="voice-nav" data-voice-nav>
      {prompt && <Spoken id="prompt" as="div" className="prompt" text={L(prompt)} />}
      <Mic lang={lang} sttReady compact say={say} onLangHint={onLangHint} onText={onText} />
      <SayChips chips={chips} lang={lang} />
    </div>
  );
}
