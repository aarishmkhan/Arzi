// Template letters used with no AI key (and as the safe fallback when an AI
// draft fails). They use only the user's confirmed facts and the rule that
// applies. English is the formal letter to send; the Hindi versions are for
// the user to read (Roman script) and hear (Devanagari, via browser speech).

import { fmtDate } from './dates.js';
import { money, complaintTypeOf } from './engine.js';

const CCD = 'RBI (Commercial Banks – Credit Cards and Debit Cards: Issuance and Conduct) Directions, 2025';
const TAT = "RBI's circular DPSS.CO.PD No.629/02.01.014/2019-20 dated 20 September 2019 (Turn Around Time and customer compensation for failed transactions)";
const TAT_HI = 'RBI circular DPSS.CO.PD No.629/02.01.014/2019-20, 20 September 2019 (failed transaction ki samay seema aur muavza)';
const TAT_HD = 'आरबीआई सर्कुलर DPSS.CO.PD No.629/02.01.014/2019-20, 20 सितंबर 2019 (फ़ेल ट्रांज़ैक्शन की समय सीमा और मुआवज़ा)';

// What happened, per Annex row, in the three modes: [what the user did, what went wrong].
const FTX_WHAT = {
  upi_transfer: {
    en: (a) => [`a UPI transfer of ${a}`, "the amount was debited from my account, but the beneficiary's account was not credited"],
    hi: (a) => [`UPI se ${a} ka transfer kiya`, 'paise mere account se kat gaye, par paane wale ke account mein nahi pahunche'],
    hd: (a) => [`UPI से ${a} का ट्रांसफ़र किया`, 'पैसे मेरे अकाउंट से कट गए, पर पाने वाले के अकाउंट में नहीं पहुँचे'],
  },
  upi_merchant: {
    en: (a) => [`a UPI payment of ${a} to a merchant`, 'the amount was debited from my account, but the merchant did not receive the payment confirmation'],
    hi: (a) => [`UPI se dukaan/merchant ko ${a} ka payment kiya`, 'paise mere account se kat gaye, par merchant ko payment ki pushti nahi mili'],
    hd: (a) => [`UPI से दुकान/मर्चेंट को ${a} का पेमेंट किया`, 'पैसे मेरे अकाउंट से कट गए, पर मर्चेंट को पेमेंट की पुष्टि नहीं मिली'],
  },
  atm: {
    en: (a) => [`a cash withdrawal of ${a} at an ATM`, 'the amount was debited from my account, but the ATM did not dispense the cash'],
    hi: (a) => [`ATM se ${a} nikalne ki koshish ki`, 'paise mere account se kat gaye, par ATM ne cash nahi diya'],
    hd: (a) => [`एटीएम से ${a} निकालने की कोशिश की`, 'पैसे मेरे अकाउंट से कट गए, पर एटीएम ने कैश नहीं दिया'],
  },
  card_pos: {
    en: (a) => [`a card payment of ${a} at a merchant's card machine (PoS)`, 'the amount was debited, but the transaction failed and no charge slip was generated'],
    hi: (a) => [`dukaan ki card machine (PoS) par ${a} ka card payment kiya`, 'paise kat gaye, par transaction fail hua aur charge slip nahi bani'],
    hd: (a) => [`दुकान की कार्ड मशीन (PoS) पर ${a} का कार्ड पेमेंट किया`, 'पैसे कट गए, पर ट्रांज़ैक्शन फ़ेल हुआ और चार्ज स्लिप नहीं बनी'],
  },
  card_online: {
    en: (a) => [`an online card payment of ${a}`, "the amount was debited, but the merchant's system did not receive the payment confirmation"],
    hi: (a) => [`${a} ka online card payment kiya`, 'paise kat gaye, par merchant ke system ko payment ki pushti nahi mili'],
    hd: (a) => [`${a} का ऑनलाइन कार्ड पेमेंट किया`, 'पैसे कट गए, पर मर्चेंट के सिस्टम को पेमेंट की पुष्टि नहीं मिली'],
  },
  imps: {
    en: (a) => [`an IMPS transfer of ${a}`, "the amount was debited from my account, but the beneficiary's account was not credited"],
    hi: (a) => [`IMPS se ${a} ka transfer kiya`, 'paise mere account se kat gaye, par paane wale ke account mein nahi pahunche'],
    hd: (a) => [`IMPS से ${a} का ट्रांसफ़र किया`, 'पैसे मेरे अकाउंट से कट गए, पर पाने वाले के अकाउंट में नहीं पहुँचे'],
  },
};

/**
 * The failed-transaction parts of a letter, in one mode, from the engine's result only:
 * the facts, the rule (with its Annex row), and what is asked for.
 * @returns {{ subject, facts, rule, row } | null}
 */
export function failedTxnText(f, ev, lang = 'en') {
  const ft = ev?.failedTxn;
  if (!ft || !FTX_WHAT[ft.channel]) return null;
  const r = ev.results.find((x) => x.check === 'failedTxn');
  const row = r ? String(r.para).replace(/^Annex, /, '') : '';
  const amt = money(f.txnAmount);
  const tatDays = ft.tatDays ?? (ft.channel === 'upi_transfer' || ft.channel === 'imps' ? 1 : 5);
  const style = lang === 'en' ? 'enLong' : lang === 'hd' ? 'deva' : 'hi';
  const D = (iso) => fmtDate(iso, style);
  const ref = f.paymentRef ? ` (${lang === 'hd' ? 'रेफ़रेंस' : 'reference'} ${f.paymentRef})` : '';
  const [what, wrong] = FTX_WHAT[ft.channel][lang === 'hd' ? 'hd' : lang === 'hi' ? 'hi' : 'en'](amt);
  const late = ft.known && ft.late > 0;
  if (lang === 'en') {
    const status = ft.back ? `The amount was returned to my account only on ${D(ft.back)}.` : `As of ${D(ev.today)}, the amount has not been returned to my account.`;
    return {
      row,
      subject: `Complaint: failed transaction of ${amt} on ${D(f.paymentDate)}${ft.back ? ', reversed late' : ', not reversed'}`,
      facts: `On ${D(f.paymentDate)}, I made ${what}${ref}, and ${wrong}. ${status}`,
      rule: `Under ${TAT}, Annex ${row}, such a failed transaction must be reversed within T + ${tatDays} day${tatDays === 1 ? '' : 's'}, and ₹100 is payable to the customer for every day of delay beyond that, without waiting for a claim (para 5). The reversal was due by ${D(ft.due)}.${late ? ` The delay is ${ft.late} day${ft.late === 1 ? '' : 's'}${ft.back ? '' : ` as of ${D(ev.today)}`}, so compensation of ${money(ft.compensation)} is due${ft.back ? '' : ', and it grows by ₹100 for each further day'}.` : ''}`,
    };
  }
  if (lang === 'hi') {
    const status = ft.back ? `Paise mere account mein ${D(ft.back)} ko hi wapas aaye.` : `${D(ev.today)} tak paise mere account mein wapas nahi aaye hain.`;
    return {
      row,
      subject: `Shikayat: ${D(f.paymentDate)} ka ${amt} ka failed transaction${ft.back ? ', der se wapas' : ', wapas nahi aaya'}`,
      facts: `${D(f.paymentDate)} ko maine ${what}${ref}, aur ${wrong}. ${status}`,
      rule: `${TAT_HI}, Annex ${row} ke anusaar, aise failed transaction ke paise T + ${tatDays} din mein wapas hone chahiye, aur uske baad har din ki deri ke liye grahak ko ₹100 milne chahiye, bina maange (para 5). Paise ${D(ft.due)} tak wapas aane the.${late ? ` Deri ${ft.late} din ki hai, isliye ${money(ft.compensation)} muavza banta hai${ft.back ? '' : ', aur har agle din ₹100 aur badhta hai'}.` : ''}`,
    };
  }
  const status = ft.back ? `पैसे मेरे अकाउंट में ${D(ft.back)} को ही वापस आए।` : `${D(ev.today)} तक पैसे मेरे अकाउंट में वापस नहीं आए हैं।`;
  return {
    row,
    subject: `शिकायत: ${D(f.paymentDate)} का ${amt} का फ़ेल ट्रांज़ैक्शन${ft.back ? ', देर से वापस' : ', वापस नहीं आया'}`,
    facts: `${D(f.paymentDate)} को मैंने ${what}${ref}, और ${wrong}। ${status}`,
    rule: `${TAT_HD}, एनेक्स ${row} के अनुसार, ऐसे फ़ेल ट्रांज़ैक्शन के पैसे T + ${tatDays} दिन में वापस होने चाहिए, और उसके बाद हर दिन की देरी के लिए ग्राहक को ₹100 मिलने चाहिए, बिना माँगे (पैरा 5)। पैसे ${D(ft.due)} तक वापस आने थे।${late ? ` देरी ${ft.late} दिन की है, इसलिए ${money(ft.compensation)} मुआवज़ा बनता है${ft.back ? '' : ', और हर अगले दिन ₹100 और बढ़ता है'}।` : ''}`,
  };
}
const or = (v, ph) => (v == null || v === '' ? ph : v);

function feeParts(f) {
  const fee = Number(f.lateFee) || 0;
  const gst = Number(f.gst) || 0;
  return { fee, gst, total: fee + gst };
}

/**
 * Documents that support THIS complaint, in all three modes. A late-fee case needs the
 * card statement and proof of payment; an account or UPI problem needs the account
 * statement and the transaction details; anything else, whatever proof the user has.
 * Used by the "How to send" card and the Ombudsman complaint.
 * @returns {{ kind: 'late_fee'|'failed_txn'|'card'|'account', en: string[], hi: string[], hd: string[], statement: {en,hi,hd} }}
 */
export function documentsFor(f) {
  const ref = f.paymentRef ? String(f.paymentRef) : '';
  const proof = { en: 'any SMS, email or screenshot about it', hi: 'is baare mein koi SMS, email ya screenshot', hd: 'इस बारे में कोई SMS, ईमेल या स्क्रीनशॉट' };
  if (complaintTypeOf(f).id === 'cc_late_fee')
    return {
      kind: 'late_fee',
      statement: { en: 'card statement', hi: 'card statement', hd: 'कार्ड स्टेटमेंट' },
      en: ['your card statement showing the due date and the late fee', `proof of payment${ref ? ` (UPI/UTR ${ref})` : ''}`],
      hi: ['card statement jismein due date aur late fee dikhe', `payment ka saboot${ref ? ` (UPI/UTR ${ref})` : ''}`],
      hd: ['कार्ड स्टेटमेंट जिसमें ड्यू डेट और लेट फ़ीस दिखे', `पेमेंट का सबूत${ref ? ` (UPI/UTR ${ref})` : ''}`],
    };
  if (complaintTypeOf(f).id === 'failed_txn') {
    const card = f.product === 'credit_card';
    const amt = f.txnAmount ? money(f.txnAmount) : '';
    return {
      kind: 'failed_txn',
      statement: card ? { en: 'card statement', hi: 'card statement', hd: 'कार्ड स्टेटमेंट' } : { en: 'account statement', hi: 'account statement', hd: 'अकाउंट स्टेटमेंट' },
      en: [`the bank SMS or ${card ? 'card' : 'account'} statement showing the debit${amt ? ` of ${amt}` : ''}`, 'a screenshot of the failed transaction (UPI app, payment page or ATM slip)', ...(ref ? [`the transaction reference (${ref})`] : [])],
      hi: [`bank SMS ya ${card ? 'card' : 'account'} statement jismein${amt ? ` ${amt}` : ''} katne ki entry ho`, 'failed transaction ka screenshot (UPI app, payment page ya ATM slip)', ...(ref ? [`transaction reference (${ref})`] : [])],
      hd: [`बैंक SMS या ${card ? 'कार्ड' : 'अकाउंट'} स्टेटमेंट जिसमें${amt ? ` ${amt}` : ''} कटने की एंट्री हो`, 'फ़ेल ट्रांज़ैक्शन का स्क्रीनशॉट (UPI ऐप, पेमेंट पेज या एटीएम स्लिप)', ...(ref ? [`ट्रांज़ैक्शन रेफ़रेंस (${ref})`] : [])],
    };
  }
  if (f.product === 'credit_card')
    return {
      kind: 'card',
      statement: { en: 'card statement', hi: 'card statement', hd: 'कार्ड स्टेटमेंट' },
      en: ['your card statement showing the charge or transaction', ...(ref ? [`the transaction reference (${ref})`] : []), proof.en],
      hi: ['card statement jismein yeh charge ya transaction dikhe', ...(ref ? [`transaction reference (${ref})`] : []), proof.hi],
      hd: ['कार्ड स्टेटमेंट जिसमें यह चार्ज या ट्रांज़ैक्शन दिखे', ...(ref ? [`ट्रांज़ैक्शन रेफ़रेंस (${ref})`] : []), proof.hd],
    };
  return {
    kind: 'account',
    statement: { en: 'account statement', hi: 'account statement', hd: 'अकाउंट स्टेटमेंट' },
    en: ['your account statement or passbook page showing the transaction', ...(ref ? [`the transaction reference (UPI/UTR ${ref})`] : []), proof.en],
    hi: ['account statement ya passbook ka page jismein transaction dikhe', ...(ref ? [`transaction reference (UPI/UTR ${ref})`] : []), proof.hi],
    hd: ['अकाउंट स्टेटमेंट या पासबुक का पेज जिसमें ट्रांज़ैक्शन दिखे', ...(ref ? [`ट्रांज़ैक्शन रेफ़रेंस (UPI/UTR ${ref})`] : []), proof.hd],
  };
}

/** The failed-transaction request in Hindi (Roman or Devanagari); English is defaultRelief(). Built live, so "so far" is today's figure. */
export function failedTxnRelief(f, ev, lang) {
  const ft = ev?.failedTxn;
  if (!ft?.known) return '';
  if (lang !== 'hi' && lang !== 'hd') return defaultRelief(f, ev);
  const D = (iso) => fmtDate(iso, lang === 'hd' ? 'deva' : 'hi');
  const amt = money(f.txnAmount);
  const comp = money(ft.compensation);
  if (lang === 'hi') {
    if (ft.late > 0 && ft.back) return `${comp} muavza diya jaaye (paise lautane mein ${ft.late} din ki deri, ₹100 prati din).`;
    if (ft.late > 0) return `${D(f.paymentDate)} ko kate ${amt} wapas kiye jaayein, aur ${D(ft.due)} ke baad deri ke har din ka ₹100 muavza diya jaaye (${D(ev.today)} tak ${comp}, aur paise wapas aane tak har din ₹100 aur).`;
    if (!ft.back) return `${D(f.paymentDate)} ko kate ${amt} ${D(ft.due)} tak wapas kiye jaayein, jaisa RBI ka niyam kehta hai.`;
    return '';
  }
  if (ft.late > 0 && ft.back) return `${comp} मुआवज़ा दिया जाए (पैसे लौटाने में ${ft.late} दिन की देरी, ₹100 प्रति दिन)।`;
  if (ft.late > 0) return `${D(f.paymentDate)} को कटे ${amt} वापस किए जाएँ, और ${D(ft.due)} के बाद देरी के हर दिन का ₹100 मुआवज़ा दिया जाए (${D(ev.today)} तक ${comp}, और पैसे वापस आने तक हर दिन ₹100 और)।`;
  if (!ft.back) return `${D(f.paymentDate)} को कटे ${amt} ${D(ft.due)} तक वापस किए जाएँ, जैसा आरबीआई का नियम कहता है।`;
  return '';
}

const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function defaultRelief(f, ev) {
  const ft = ev?.failedTxn;
  if (ft?.known) {
    const amt = money(f.txnAmount);
    const due = fmtDate(ft.due, 'enLong');
    if (ft.late > 0 && ft.back) return `Pay compensation of ${money(ft.compensation)} (₹100 per day for ${ft.late} day${ft.late === 1 ? '' : 's'} of delay in returning my ${amt}).`;
    if (ft.late > 0) return `Return the ${amt} debited on ${fmtDate(f.paymentDate, 'enLong')}, and pay compensation of ₹100 per day of delay beyond ${due} (${money(ft.compensation)} as of ${fmtDate(ev.today, 'enLong')}, plus ₹100 for each further day until the money is returned).`;
    if (!ft.back) return `Return the ${amt} debited on ${fmtDate(f.paymentDate, 'enLong')} by ${due}, as RBI's rules for failed transactions require.`;
    return '';
  }
  const { fee, gst, total } = feeParts(f);
  if (ev?.lateFeeWrong && fee) {
    return gst
      ? `Reverse the late fee of ${money(fee)} and the GST of ${money(gst)} on it (total ${money(total)}).`
      : `Reverse the late fee of ${money(fee)}.`;
  }
  return '';
}

/** Complaint to the bank / card issuer. */
export function bankComplaint(f, ev, lang = 'en') {
  const today = ev.today;
  const last4 = or(f.cardLast4, 'XXXX');
  const issuer = or(f.issuer, '[Bank / card company]');
  const name = or(f.name, '[Your name]');
  const mobile = or(f.mobile, '[Mobile number]');
  const ref = f.paymentRef ? ` (reference ${f.paymentRef})` : '';
  const refHi = f.paymentRef ? ` (reference ${f.paymentRef})` : '';
  const { fee, gst, total } = feeParts(f);
  const late = ev.lateFeeWrong;
  // The rules allow the fee, but the user still wants to write: a polite waiver request, not a complaint.
  const goodwill = ev.verdict === 'allowed' && fee > 0;
  const dl = Math.max(0, Math.round((Date.parse(f.paymentDate) - Date.parse(f.dueDate)) / 86400000));
  const relief = or(f.reliefSought, defaultRelief(f, ev) || '[What you want the bank to do]');
  const mode = or(f.paymentMode, 'online transfer');
  const paidWhat = f.paidInFull ? 'the full amount' : f.paidAmount ? money(f.paidAmount) : 'the amount due';

  const fxEn = failedTxnText(f, ev, 'en');
  const holder = f.product === 'credit_card' ? `the ${issuer} credit card ending ${last4}` : `an account with ${issuer}`;

  if (lang === 'en') {
    const subject = fxEn
      ? fxEn.subject
      : late
      ? `Complaint: late fee wrongly charged on credit card ending ${last4}`
      : goodwill
        ? `Request to waive the late fee on credit card ending ${last4}`
        : `Complaint regarding my ${f.product === 'credit_card' ? `credit card ending ${last4}` : 'account'}`;
    const facts = fxEn
      ? `I hold ${holder}. ${fxEn.facts}

${fxEn.rule}`
      : late
      ? `I hold the ${issuer} credit card ending ${last4}. My statement${f.billAmount ? ` amount of ${money(f.billAmount)}` : ''} was due on ${fmtDate(f.dueDate, 'enLong')}. I paid ${paidWhat} by ${mode} on ${fmtDate(f.paymentDate, 'enLong')}${ref}, ${dl} day${dl === 1 ? '' : 's'} after the due date.

A late fee of ${money(fee)}${gst ? ` plus GST of ${money(gst)}` : ''} has been charged to my card. Under para 23(5) of the ${CCD}, a late fee may be charged only when the account has been past due for more than three days, and only on the amount outstanding after the due date. My account was past due for only ${dl} day${dl === 1 ? '' : 's'}, so this charge is not permitted.`
      : `I hold ${f.product === 'credit_card' ? `the ${issuer} credit card ending ${last4}` : `an account with ${issuer}`}. ${or(f.storySummary, '[Describe what happened, with dates and amounts]')}`;
    const body = `To,
The Grievance Redressal Officer
${issuer}${f.product === 'credit_card' ? ' – Credit Cards' : ''}

Date: ${fmtDate(today, 'enLong')}

Subject: ${subject}

Dear Sir/Madam,

${facts}

I request you to:
1. ${relief}
2. Confirm the resolution in writing and give me the complaint reference number.

${
  goodwill
    ? 'I request this waiver as a one-time goodwill gesture. Please reply within 30 days.'
    : `Please resolve this within 30 days${f.product === 'credit_card' ? `, as required by para 85 of the ${CCD}` : ''}. If it is not resolved, I will approach the RBI Ombudsman under the Integrated Ombudsman Scheme, 2026.`
}

Yours faithfully,
${name}
Mobile: ${mobile}${f.product === 'credit_card' ? `\nCredit card ending: XXXX XXXX XXXX ${last4}` : ''}`;
    return { subject, body };
  }

  if (lang === 'hi') {
    const fx = failedTxnText(f, ev, 'hi');
    if (fx)
      return {
        subject: fx.subject,
        body: `Seva mein,
Grievance Redressal Officer, ${issuer}

Tareekh: ${fmtDate(today, 'hi')}

Vishay: ${fx.subject}

Mahoday/Mahodaya,

${fx.facts}

${fx.rule}

Meri maang:
1. ${f.reliefSought || failedTxnRelief(f, ev, 'hi') || relief}
2. Iski likhit pushti aur complaint number diya jaaye.

Kripya 30 din mein samadhan karein. Aisa na hone par main RBI Ombudsman ke paas jaaunga/jaaungi.

Bhavdiya,
${name}
Mobile: ${mobile}`,
      };
    const subject = late ? `Shikayat: card (aakhri ank ${last4}) par galat late fee` : goodwill ? `Request: card (aakhri ank ${last4}) par late fee maaf karne ke liye` : `Shikayat: ${issuer}`;
    const body = late
      ? `Seva mein,
Grievance Redressal Officer, ${issuer}

Tareekh: ${fmtDate(today, 'hi')}

Vishay: ${subject}

Mahoday/Mahodaya,

Mere paas ${issuer} ka credit card hai, jiske aakhri chaar ank ${last4} hain. Mera bill${f.billAmount ? ` ${money(f.billAmount)} ka` : ''} ${fmtDate(f.dueDate, 'hi')} ko due tha. Maine ${fmtDate(f.paymentDate, 'hi')} ko ${mode} se ${f.paidInFull ? 'poora' : ''} payment kiya${refHi}, yaani due date ke ${dl} din baad.

Mere card par ${money(fee)} late fee${gst ? ` aur ${money(gst)} GST` : ''} lagaya gaya hai. RBI Card Directions 2025 ke para 23(5) ke anusaar, late fee tabhi lag sakti hai jab payment teen din se zyada late ho. Mera payment sirf ${dl} din late tha, isliye yeh fee niyam ke khilaaf hai.

Meri maang:
1. ${gst ? `${money(fee)} late fee aur ${money(gst)} GST, kul ${money(total)}, wapas kiya jaaye.` : `${money(fee)} late fee wapas ki jaaye.`}
2. Iski likhit pushti aur complaint number diya jaaye.

Kripya 30 din mein samadhan karein. Aisa na hone par main RBI Ombudsman ke paas jaaunga/jaaungi.

Bhavdiya,
${name}
Mobile: ${mobile}`
      : `Seva mein,
Grievance Redressal Officer, ${issuer}

Tareekh: ${fmtDate(today, 'hi')}

Vishay: ${subject}

${or(f.storySummary, '[Kya hua, tareekh aur rakam ke saath]')}

Meri maang: ${goodwill ? `${money(fee)} late fee ek baar ki suvidha ke roop mein maaf ki jaaye.` : relief}

${goodwill ? 'Kripya 30 din mein jawab dijiye.' : 'Kripya 30 din mein samadhan karein. Aisa na hone par main RBI Ombudsman ke paas jaaunga/jaaungi.'}

Bhavdiya,
${name}
Mobile: ${mobile}`;
    return { subject, body };
  }

  if (lang === 'hd') {
    const D = (iso) => fmtDate(iso, 'deva');
    const subject = late ? `शिकायत: कार्ड (आख़िरी अंक ${last4}) पर ग़लत लेट फ़ीस` : goodwill ? `रिक्वेस्ट: कार्ड (आख़िरी अंक ${last4}) पर लेट फ़ीस माफ़ करने के लिए` : `शिकायत: ${issuer}`;
    const nameD = or(f.name, '[आपका नाम]');
    const mobileD = or(f.mobile, '[मोबाइल नंबर]');
    const refD = f.paymentRef ? ` (रेफ़रेंस ${f.paymentRef})` : '';
    const head = `सेवा में,
ग्रीवेंस रिड्रेसल ऑफ़िसर, ${issuer}

तारीख़: ${D(today)}

विषय: ${subject}

महोदय/महोदया,

`;
    const tail = `

${goodwill ? 'कृपया 30 दिन में जवाब दीजिए।' : 'कृपया 30 दिन में समाधान करें। ऐसा न होने पर मैं आरबीआई ओम्बड्समैन के पास जाऊँगा/जाऊँगी।'}

भवदीय,
${nameD}
मोबाइल: ${mobileD}${f.product === 'credit_card' ? `\nक्रेडिट कार्ड, आख़िरी अंक: XXXX XXXX XXXX ${last4}` : ''}`;
    const fx = failedTxnText(f, ev, 'hd');
    if (fx)
      return {
        subject: fx.subject,
        body: `${head.replace(`विषय: ${subject}`, `विषय: ${fx.subject}`)}${fx.facts}

${fx.rule}

मेरी माँग:
1. ${f.reliefSought || failedTxnRelief(f, ev, 'hd') || relief}
2. इसकी लिखित पुष्टि और कंप्लेंट नंबर दिया जाए।${tail}`,
      };
    const body = late
      ? `${head}मेरे पास ${issuer} का क्रेडिट कार्ड है, जिसके आख़िरी चार अंक ${last4} हैं। मेरा बिल${f.billAmount ? ` ${money(f.billAmount)} का` : ''} ${D(f.dueDate)} को ड्यू था। मैंने ${D(f.paymentDate)} को ${mode} से ${f.paidInFull ? 'पूरा ' : ''}पेमेंट किया${refD}, यानी ड्यू डेट के ${dl} दिन बाद।

मेरे कार्ड पर ${money(fee)} लेट फ़ीस${gst ? ` और ${money(gst)} जीएसटी` : ''} लगाई गई है। आरबीआई कार्ड डायरेक्शंस 2025 के पैरा 23(5) के अनुसार, लेट फ़ीस तभी लग सकती है जब पेमेंट तीन दिन से ज़्यादा लेट हो। मेरा पेमेंट सिर्फ़ ${dl} दिन लेट था, इसलिए यह फ़ीस नियम के ख़िलाफ़ है।

मेरी माँग:
1. ${gst ? `${money(fee)} लेट फ़ीस और ${money(gst)} जीएसटी, कुल ${money(total)}, वापस किए जाएँ।` : `${money(fee)} लेट फ़ीस वापस की जाए।`}
2. इसकी लिखित पुष्टि और कंप्लेंट नंबर दिया जाए।${tail}`
      : `${head}${or(f.storySummary, '[क्या हुआ, तारीख़ और रक़म के साथ]')}

मेरी माँग: ${goodwill ? `${money(fee)} लेट फ़ीस एक बार की सुविधा के रूप में माफ़ की जाए।` : relief}${tail}`;
    return { subject, body };
  }

  // hi_deva: spoken summary of the letter (what the user is sending)
  const ft = ev.failedTxn;
  if (ft?.known && FTX_WHAT[ft.channel]) {
    const amt = Math.round(Number(f.txnAmount) || 0);
    const D = (iso) => fmtDate(iso, 'deva');
    const ask = ft.late > 0 ? (ft.back ? `आप ${ft.compensation} रुपये मुआवज़ा माँग रहे हैं, देरी के हर दिन के सौ रुपये।` : `आप अपने ${amt} रुपये वापस माँग रहे हैं, और देरी के हर दिन के सौ रुपये मुआवज़ा, अभी तक ${ft.compensation} रुपये।`) : `आप माँग रहे हैं कि ${amt} रुपये ${D(ft.due)} तक वापस किए जाएँ।`;
    return {
      subject: '',
      body: `यह आपकी शिकायत है, ${issuer} के लिए। ${D(f.paymentDate)} को आपके ${amt} रुपये कटे पर ट्रांज़ैक्शन फ़ेल हुआ। आरबीआई के नियम के अनुसार पैसे ${D(ft.due)} तक वापस आने चाहिए थे। ${ask} अगर तीस दिन में हल नहीं हुआ, तो आप आरबीआई ओम्बड्समैन के पास जाएँगे।`,
    };
  }
  const body = late
    ? `यह आपकी शिकायत है, ${issuer} के लिए। आपका कार्ड बिल ${fmtDate(f.dueDate, 'deva')} को ड्यू था। आपने ${fmtDate(f.paymentDate, 'deva')} को ${f.paidInFull ? 'पूरा ' : ''}पेमेंट किया, यानी ${dl} दिन बाद। आप पर ${fee} रुपये लेट फ़ीस${gst ? ` और ${gst} रुपये जीएसटी` : ''} लगाया गया। आरबीआई के नियम के अनुसार लेट फ़ीस तभी लगती है जब पेमेंट तीन दिन से ज़्यादा लेट हो। आप माँग रहे हैं कि ${gst ? `कुल ${total} रुपये` : 'यह फ़ीस'} वापस किए जाएँ, और लिखित में जवाब दिया जाए। अगर तीस दिन में हल नहीं हुआ, तो आप आरबीआई ओम्बड्समैन के पास जाएँगे।`
    : `यह आपकी शिकायत है, ${issuer} के लिए। इसमें आपकी समस्या, आपकी माँग, और तीस दिन में जवाब देने की बात लिखी है। अगर हल नहीं हुआ, तो आप आरबीआई ओम्बड्समैन के पास जाएँगे।`;
  return { subject: '', body };
}

/** Ombudsman complaint, laid out in the order of the CMS form (cms.rbi.org.in). */
export function ombudsmanComplaint(f, ev, lang = 'en') {
  const t = ev.timeline;
  const issuer = or(f.issuer, '[Bank / card company]');
  const last4 = or(f.cardLast4, 'XXXX');
  const { fee, gst, total } = feeParts(f);
  const dl = Math.max(0, Math.round((Date.parse(f.paymentDate) - Date.parse(f.dueDate)) / 86400000));
  const relief = or(f.reliefSought, defaultRelief(f, ev) || '[Relief sought]');
  const docs = documentsFor(f);
  const replyLine =
    f.bankReply === 'unsatisfactory'
      ? `The bank replied on ${fmtDate(f.bankReplyDate, 'enLong')}, but the reply did not resolve the complaint.`
      : `No reply or resolution was received within 30 days (the bank's deadline was ${fmtDate(t.deadline, 'enLong')}).`;

  const fx = failedTxnText(f, ev, lang === 'hi' || lang === 'hd' ? lang : 'en');

  if (lang === 'en') {
    const body = `COMPLAINT TO THE RBI OMBUDSMAN
Under the Reserve Bank – Integrated Ombudsman Scheme, 2026
File online at https://cms.rbi.org.in

1. Complainant
   Name: ${or(f.name, '[Your name]')}
   Mobile: ${or(f.mobile, '[Mobile]')}
   Address: ${or(f.address, '[Full postal address with PIN code]')}${f.email ? `\n   Email: ${f.email}` : ''}

2. Complaint against
   ${issuer}${f.product === 'credit_card' ? ` – credit card ending ${last4}` : ''}

3. Complaint first made to the bank
   Complaint number: ${or(f.bankComplaintNumber, '[Bank complaint number]')}
   Date: ${fmtDate(t.complaintDate, 'enLong')}
   ${replyLine}

4. Facts
${fx ? `   ${fx.facts}` : ev.lateFeeWrong
  ? `   My credit card${f.billAmount ? ` bill of ${money(f.billAmount)}` : ' bill'} was due on ${fmtDate(f.dueDate, 'enLong')}. I paid ${f.paidInFull ? 'the full amount' : 'the amount due'} by ${or(f.paymentMode, 'online transfer')} on ${fmtDate(f.paymentDate, 'enLong')}${f.paymentRef ? ` (reference ${f.paymentRef})` : ''}, ${dl} day${dl === 1 ? '' : 's'} after the due date. The bank charged a late fee of ${money(fee)}${gst ? ` plus GST of ${money(gst)}` : ''}.`
  : `   ${or(f.storySummary, '[What happened, with dates and amounts]')}`}

5. Why this is a deficiency in service
${fx ? `   ${fx.rule} The bank did not resolve my complaint within 30 days.` : ev.lateFeeWrong
  ? `   Para 23(5) of the ${CCD} allows a late fee only when the account is past due for more than three days. My account was past due for ${dl} day${dl === 1 ? '' : 's'}. Para 85 requires the issuer to respond within 30 days; it did not resolve the complaint.`
  : `   The bank did not resolve my complaint within 30 days.`}

6. Relief sought
   ${relief}

7. Documents to attach
${docs.en.map((d) => `   - ${capFirst(d.replace(/^your /, ''))}`).join('\n')}
   - Copy of my complaint to the bank, with its complaint number
   - The bank's reply, if any

8. Declaration
   The matter is not pending before any court, tribunal, arbitrator or other forum, and has not been decided by the Ombudsman before.

Last date to file: ${fmtDate(t.lastDay, 'enLong')}`;
    return { subject: 'Complaint to the RBI Ombudsman', body };
  }

  if (lang === 'hi') {
    const body = `RBI OMBUDSMAN KO SHIKAYAT
Integrated Ombudsman Scheme 2026 ke tahat
Online bhariye: https://cms.rbi.org.in

1. Shikayatkarta: ${or(f.name, '[Naam]')}, Mobile ${or(f.mobile, '[Mobile]')}, Pata: ${or(f.address, '[Poora pata, PIN code ke saath]')}
2. Kiske khilaaf: ${issuer}${f.product === 'credit_card' ? `, card ke aakhri ank ${last4}` : ''}
3. Bank ko complaint: number ${or(f.bankComplaintNumber, '[Complaint number]')}, tareekh ${fmtDate(t.complaintDate, 'hi')}. ${f.bankReply === 'unsatisfactory' ? 'Bank ka jawab theek nahi tha.' : `30 din mein (${fmtDate(t.deadline, 'hi')} tak) koi samadhan nahi mila.`}
4. Kya hua: ${fx ? fx.facts : ev.lateFeeWrong ? `Bill ${fmtDate(f.dueDate, 'hi')} ko due tha, payment ${fmtDate(f.paymentDate, 'hi')} ko kiya (${dl} din baad). ${money(fee)} late fee${gst ? ` aur ${money(gst)} GST` : ''} lagaya gaya.` : or(f.storySummary, '[Kya hua]')}
5. Niyam: ${fx ? fx.rule : ev.lateFeeWrong ? 'RBI Card Directions 2025, para 23(5): late fee sirf teen din se zyada late hone par. Para 85: 30 din mein jawab.' : 'Bank ne 30 din mein samadhan nahi kiya.'}
6. Maang: ${fx && !f.reliefSought ? failedTxnRelief(f, ev, 'hi') || relief : ev.lateFeeWrong && gst ? `${money(total)} wapas kiya jaaye.` : relief}
7. Saath mein lagaiye: ${docs.hi.join(', ')}, bank ko ki gayi complaint, bank ka jawab (agar aaya).
8. Ghoshna: yeh maamla kisi court ya forum mein nahi hai.

Aakhri tareekh: ${fmtDate(t.lastDay, 'hi')}`;
    return { subject: 'RBI Ombudsman ko shikayat', body };
  }

  if (lang === 'hd') {
    const D = (iso) => fmtDate(iso, 'deva');
    const body = `आरबीआई ओम्बड्समैन को शिकायत
इंटीग्रेटेड ओम्बड्समैन स्कीम 2026 के तहत
ऑनलाइन भरिए: https://cms.rbi.org.in

1. शिकायतकर्ता: ${or(f.name, '[नाम]')}, मोबाइल ${or(f.mobile, '[मोबाइल]')}, पता: ${or(f.address, '[पूरा पता, पिन कोड के साथ]')}
2. किसके ख़िलाफ़: ${issuer}${f.product === 'credit_card' ? `, कार्ड के आख़िरी अंक ${last4}` : ''}
3. बैंक को कंप्लेंट: नंबर ${or(f.bankComplaintNumber, '[कंप्लेंट नंबर]')}, तारीख़ ${D(t.complaintDate)}। ${f.bankReply === 'unsatisfactory' ? 'बैंक का जवाब ठीक नहीं था।' : `30 दिन में (${D(t.deadline)} तक) कोई समाधान नहीं मिला।`}
4. क्या हुआ: ${fx ? fx.facts : ev.lateFeeWrong ? `बिल ${D(f.dueDate)} को ड्यू था, पेमेंट ${D(f.paymentDate)} को किया (${dl} दिन बाद)। ${money(fee)} लेट फ़ीस${gst ? ` और ${money(gst)} जीएसटी` : ''} लगाई गई।` : or(f.storySummary, '[क्या हुआ]')}
5. नियम: ${fx ? fx.rule : ev.lateFeeWrong ? 'आरबीआई कार्ड डायरेक्शंस 2025, पैरा 23(5): लेट फ़ीस सिर्फ़ तीन दिन से ज़्यादा लेट होने पर। पैरा 85: 30 दिन में जवाब।' : 'बैंक ने 30 दिन में समाधान नहीं किया।'}
6. माँग: ${fx && !f.reliefSought ? failedTxnRelief(f, ev, 'hd') || relief : ev.lateFeeWrong && gst ? `${money(total)} वापस किए जाएँ।` : relief}
7. साथ में लगाइए: ${docs.hd.join(', ')}, बैंक को की गई कंप्लेंट, बैंक का जवाब (अगर आया)।
8. घोषणा: यह मामला किसी कोर्ट या फ़ोरम में नहीं है।

आख़िरी तारीख़: ${D(t.lastDay)}`;
    return { subject: 'आरबीआई ओम्बड्समैन को शिकायत', body };
  }

  const ftS = ev.failedTxn;
  const ftLine = ftS?.known && ftS.late > 0 ? `इसमें लिखा है कि फ़ेल ट्रांज़ैक्शन के पैसे ${fmtDate(ftS.due, 'deva')} तक वापस आने थे, और आप देरी के हर दिन के सौ रुपये मुआवज़ा माँग रहे हैं, अभी तक ${ftS.compensation} रुपये।` : '';
  const body = `यह आपकी आरबीआई ओम्बड्समैन शिकायत है, ${issuer} के ख़िलाफ़। इसमें बैंक को की गई आपकी शिकायत का नंबर और तारीख़ है, और लिखा है कि तीस दिन में हल नहीं हुआ। ${ftLine}${ev.lateFeeWrong ? `इसमें लिखा है कि पेमेंट सिर्फ़ ${dl} दिन लेट था, इसलिए लेट फ़ीस नियम के ख़िलाफ़ है, और आप ${gst ? `कुल ${total} रुपये` : 'फ़ीस'} वापस माँग रहे हैं।` : ''} इसे सी एम एस पोर्टल पर भरिए। आख़िरी तारीख़ ${fmtDate(t.lastDay, 'deva')} है।`;
  return { subject: '', body };
}
