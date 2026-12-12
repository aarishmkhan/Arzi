// "How Arzi decided": what a mentor needs to see in ten seconds. The facts the user
// confirmed, the dated rule that applied, the arithmetic, and which steps were AI and
// which were Arzi's own code. Built from the engine's result only; plain code, no AI.

import { fmtDate } from '../../shared/dates.js';
import { money } from '../../shared/engine.js';
import { FACT_FIELDS, FT_FACT_FIELDS, QUESTIONS, pick } from '../config/strings.js';

const S = {
  yes: { en: 'Yes', hi: 'Haan', hd: 'हाँ' },
  no: { en: 'No', hi: 'Nahi', hd: 'नहीं' },
  ruleNone: {
    en: 'No specific RBI rule for this problem yet, so Arzi gives no verdict. Only the complaint process applies (RBI Ombudsman Scheme 2026).',
    hi: 'Is samasya ke liye abhi koi khaas RBI niyam nahi, isliye Arzi faisla nahi deti. Sirf complaint ki prakriya lagu hai (RBI Ombudsman Scheme 2026).',
    hd: 'इस समस्या के लिए अभी कोई ख़ास RBI नियम नहीं, इसलिए अर्ज़ी फ़ैसला नहीं देती। सिर्फ़ कंप्लेंट की प्रक्रिया लागू है (RBI ओम्बड्समैन स्कीम 2026)।',
  },
  inForce: { en: 'In force from {from}{to}; your case is dated {on}.', hi: '{from} se lagu{to}; aapke case ki tareekh {on}.', hd: '{from} से लागू{to}; आपके केस की तारीख़ {on}।' },
  until: { en: ' until {d}', hi: ', {d} tak', hd: ', {d} तक' },
  lfDays: { en: 'Paid {paid} − due {due} = {n} day(s) late', hi: 'Payment {paid} − due {due} = {n} din late', hd: 'पेमेंट {paid} − ड्यू {due} = {n} दिन लेट' },
  lfMin: { en: 'Paid less than the minimum due → the rule allows the fee', hi: 'Minimum due se kam bhara → niyam fee ki ijaazat deta hai', hd: 'मिनिमम ड्यू से कम भरा → नियम फ़ीस की इजाज़त देता है' },
  lfWrong: { en: '{n} is not more than 3 → a late fee is not allowed', hi: '{n}, 3 se zyada nahi → late fee nahi lag sakti', hd: '{n}, 3 से ज़्यादा नहीं → लेट फ़ीस नहीं लग सकती' },
  lfOk: { en: '{n} is more than 3 → a late fee is allowed', hi: '{n}, 3 se zyada → late fee lag sakti hai', hd: '{n}, 3 से ज़्यादा → लेट फ़ीस लग सकती है' },
  ftT: { en: 'T = {d}, the day the money left your account', hi: 'T = {d}, jis din paise account se kate', hd: 'T = {d}, जिस दिन पैसे अकाउंट से कटे' },
  ftDue: { en: 'T + {n} = {d}, the last day to return it', hi: 'T + {n} = {d}, paise lautane ka aakhri din', hd: 'T + {n} = {d}, पैसे लौटाने का आख़िरी दिन' },
  ftBack: { en: 'Came back on {d} → {n} day(s) late', hi: '{d} ko wapas aaye → {n} din late', hd: '{d} को वापस आए → {n} दिन लेट' },
  ftNotBack: { en: 'Not back on {d} (today) → {n} day(s) late', hi: '{d} (aaj) tak wapas nahi → {n} din late', hd: '{d} (आज) तक वापस नहीं → {n} दिन लेट' },
  ftComp: { en: '{n} × ₹100 = {comp} compensation', hi: '{n} × ₹100 = {comp} muavza', hd: '{n} × ₹100 = {comp} मुआवज़ा' },
  ftNone: { en: 'Not late → no compensation', hi: 'Late nahi → koi muavza nahi', hd: 'लेट नहीं → कोई मुआवज़ा नहीं' },
  tl: {
    en: 'Complaint {c} + 30 days = {d} for the bank; Ombudsman from {from}, last day {last} ({w} days)',
    hi: 'Complaint {c} + 30 din = {d} bank ke liye; Ombudsman {from} se, aakhri din {last} ({w} din)',
    hd: 'कंप्लेंट {c} + 30 दिन = {d} बैंक के लिए; ओम्बड्समैन {from} से, आख़िरी दिन {last} ({w} दिन)',
  },
  wVoice: { en: 'Your voice → text: {p}', hi: 'Aapki awaaz → text: {p}', hd: 'आपकी आवाज़ → टेक्स्ट: {p}' },
  wVoiceBackup: {
    en: 'Your voice → text: {p}, the backup, because {main} did not answer in time',
    hi: 'Aapki awaaz → text: {p}, backup, kyunki {main} ne samay par jawab nahi diya',
    hd: 'आपकी आवाज़ → टेक्स्ट: {p}, बैकअप, क्योंकि {main} ने समय पर जवाब नहीं दिया',
  },
  wTyped: { en: 'You typed your story: no AI needed', hi: 'Aapne kahani type ki: AI ki zaroorat nahi', hd: 'आपने कहानी टाइप की: AI की ज़रूरत नहीं' },
  wDemo: { en: 'Demo story: no AI needed', hi: 'Demo kahani: AI ki zaroorat nahi', hd: 'डेमो कहानी: AI की ज़रूरत नहीं' },
  fAi: { en: 'Facts pulled from your words: {p}, then checked by you', hi: 'Aapke shabdon se baatein nikaali: {p}, phir aapne pakki ki', hd: 'आपके शब्दों से बातें निकालीं: {p}, फिर आपने पक्की कीं' },
  fCode: { en: "Facts pulled by Arzi's own reader (no AI), then checked by you", hi: 'Baatein Arzi ke apne reader ne nikaali (bina AI), phir aapne pakki ki', hd: 'बातें अर्ज़ी के अपने रीडर ने निकालीं (बिना AI), फिर आपने पक्की कीं' },
  fDemo: { en: 'Demo facts, checked by you', hi: 'Demo ki baatein, aapne pakki ki', hd: 'डेमो की बातें, आपने पक्की कीं' },
  rule: { en: 'Rule check, dates and money: Arzi\'s code, no AI', hi: 'Niyam ki jaanch, tareekhein aur rakam: Arzi ka code, bina AI', hd: 'नियम की जाँच, तारीख़ें और रक़म: अर्ज़ी का कोड, बिना AI' },
  lTpl: { en: 'Letter: template filled from your confirmed facts', hi: 'Letter: aapki pakki baaton se bhara template', hd: 'लेटर: आपकी पक्की बातों से भरा टेम्पलेट' },
  lAi: {
    en: 'Letter redraft: {p}; code rejects any amount, date or reference you did not confirm',
    hi: 'Letter dobara likha: {p}; code har woh rakam, tareekh ya reference rok deta hai jo aapne pakka nahi kiya',
    hd: 'लेटर दोबारा लिखा: {p}; कोड हर वह रक़म, तारीख़ या रेफ़रेंस रोक देता है जो आपने पक्का नहीं किया',
  },
  vAi: { en: "Arzi's voice: {p} (browser voice if it fails)", hi: 'Arzi ki awaaz: {p} (fail ho to browser ki awaaz)', hd: 'अर्ज़ी की आवाज़: {p} (फ़ेल हो तो ब्राउज़र की आवाज़)' },
  vBrowser: { en: "Arzi's voice: your browser's voice", hi: 'Arzi ki awaaz: browser ki awaaz', hd: 'अर्ज़ी की आवाज़: ब्राउज़र की आवाज़' },
  tag: {
    ai: { en: 'AI', hi: 'AI', hd: 'एआई' },
    code: { en: "Arzi's code", hi: 'Arzi ka code', hd: 'अर्ज़ी का कोड' },
    you: { en: 'You', hi: 'Aap', hd: 'आप' },
    device: { en: 'Your device', hi: 'Aapka device', hd: 'आपका डिवाइस' },
  },
  mask: { en: 'OTP, PIN, CVV and card numbers masked before anything is sent', hi: 'OTP, PIN, CVV aur card number kuch bhi bhejne se pehle chhupaye jaate hain', hd: 'OTP, PIN, CVV और कार्ड नंबर कुछ भी भेजने से पहले छुपाए जाते हैं' },
};

export const TRACE_TEXT = S;

const fill = (o, lang, vars = {}) => pick(o, lang).replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null || vars[k] === '' || vars[k] === false ? '' : String(vars[k])));
const style = (lang) => (lang === 'en' ? 'enLong' : lang === 'hd' ? 'deva' : 'hi');
const who = (m) => (m && m.provider ? `${m.provider} ${m.model || ''}`.trim() : 'AI');

const LF_KEYS = ['dueDate', 'paymentDate', 'paidInFull', 'lateFee', 'gst'];
const FT_KEYS = ['txnChannel', 'paymentDate', 'txnAmount', 'moneyBack', 'reversalDate'];

/**
 * @param {object} c       the case (facts, extractedBy, storyVia, demo, ai)
 * @param {object} ev      engine.evaluate() result
 * @param {object} health  /api/health (providers and models), or null
 * @param {'en'|'hi'|'hd'} lang
 * @returns {{ facts: {label, value}[], rule: string, working: string[], parts: {text, kind: 'ai'|'code'|'you'|'device'}[] }}
 */
export function decisionTrace(c, ev, health, lang = 'en') {
  const f = c?.facts || {};
  const D = (iso) => fmtDate(iso, style(lang));
  const ftx = ev.complaintType === 'failed_txn';
  const lf = ev.complaintType === 'cc_late_fee';

  // 1. The facts that decided it, as the user confirmed them.
  const fields = ftx ? FT_FACT_FIELDS : FACT_FIELDS;
  const keys = ftx ? FT_KEYS : lf ? LF_KEYS : ['issuer', 'paymentDate'];
  const value = (fl, v) => {
    if (fl.type === 'money') return money(v);
    if (fl.type === 'date') return D(v);
    if (fl.type === 'bool') return pick(v ? S.yes : S.no, lang);
    if (fl.type === 'choice') return pick(QUESTIONS[fl.key].options.find((o) => o.value === v) || String(v), lang);
    return String(v);
  };
  const facts = keys
    .map((k) => fields.find((fl) => fl.key === k))
    .filter((fl) => fl && f[fl.key] != null && f[fl.key] !== '')
    .map((fl) => ({ label: pick(fl.label, lang), value: value(fl, f[fl.key]) }));

  // 2. The dated rule that applied.
  const r = ev.results.find((x) => x.check === 'lateFee' || x.check === 'failedTxn');
  const onDate = ftx ? f.paymentDate : f.dueDate;
  const rule = r
    ? `${r.id} · ${r.source.short || r.source.name}, ${r.para}. ${fill(S.inForce, lang, {
        from: D(r.effective_from),
        to: r.effective_to ? fill(S.until, lang, { d: D(r.effective_to) }) : '',
        on: D(onDate || ev.today),
      })}`
    : pick(S.ruleNone, lang);

  // 3. The working, step by step, exactly as the engine computed it.
  const working = [];
  if (lf && r && ev.daysLate != null && f.dueDate && f.paymentDate) {
    working.push(fill(S.lfDays, lang, { paid: D(f.paymentDate), due: D(f.dueDate), n: ev.daysLate }));
    if (ev.paidEnough === false) working.push(pick(S.lfMin, lang));
    else if (r.status === 'red') working.push(fill(S.lfWrong, lang, { n: ev.daysLate }));
    else if (r.status === 'green') working.push(fill(S.lfOk, lang, { n: ev.daysLate }));
  }
  const ft = ev.failedTxn;
  if (ftx && ft?.known) {
    working.push(fill(S.ftT, lang, { d: D(f.paymentDate) }));
    working.push(fill(S.ftDue, lang, { n: ft.tatDays, d: D(ft.due) }));
    working.push(ft.back ? fill(S.ftBack, lang, { d: D(ft.back), n: ft.late }) : fill(S.ftNotBack, lang, { d: D(ev.today), n: ft.late }));
    working.push(ft.late > 0 ? fill(S.ftComp, lang, { n: ft.late, comp: money(ft.compensation) }) : pick(S.ftNone, lang));
  }
  const tl = ev.timeline;
  working.push(fill(S.tl, lang, { c: D(tl.complaintDate), d: D(tl.deadline), from: D(tl.from), last: D(tl.lastDay), w: tl.windowDays }));

  // 4. What was AI and what was Arzi's own code.
  const parts = [];
  if (c?.demo) parts.push({ text: pick(S.wDemo, lang), kind: 'code' });
  else if (c?.storyVia === 'voice' && c?.sttUsed?.backup) parts.push({ text: fill(S.wVoiceBackup, lang, { p: who(c.sttUsed), main: health?.stt?.provider || 'OpenAI' }), kind: 'ai' });
  else if (c?.storyVia === 'voice') parts.push({ text: fill(S.wVoice, lang, { p: who(c?.sttUsed || health?.stt) }), kind: 'ai' });
  else parts.push({ text: pick(S.wTyped, lang), kind: 'you' });
  if (c?.demo) parts.push({ text: pick(S.fDemo, lang), kind: 'code' });
  else if (c?.extractedBy === 'ai') parts.push({ text: fill(S.fAi, lang, { p: who(health?.llm) }), kind: 'ai' });
  else parts.push({ text: pick(S.fCode, lang), kind: 'code' });
  parts.push({ text: pick(S.rule, lang), kind: 'code' });
  if (c?.ai?.bank || c?.ai?.omb) parts.push({ text: fill(S.lAi, lang, { p: who(health?.llm) }), kind: 'ai' });
  else parts.push({ text: pick(S.lTpl, lang), kind: 'code' });
  parts.push(health?.tts?.keySet ? { text: fill(S.vAi, lang, { p: who(health.tts) }), kind: 'ai' } : { text: pick(S.vBrowser, lang), kind: 'device' });
  parts.push({ text: pick(S.mask, lang), kind: 'code' });

  return { facts, rule, working, parts };
}
