// Template letters used with no AI key (and as the safe fallback when an AI
// draft fails). They use only the user's confirmed facts and the rule that
// applies. English is the formal letter to send; the Hindi versions are for
// the user to read (Roman script) and hear (Devanagari, via browser speech).

import { fmtDate } from './dates.js';
import { money } from './engine.js';

const CCD = 'RBI (Commercial Banks – Credit Cards and Debit Cards: Issuance and Conduct) Directions, 2025';
const or = (v, ph) => (v == null || v === '' ? ph : v);

function feeParts(f) {
  const fee = Number(f.lateFee) || 0;
  const gst = Number(f.gst) || 0;
  return { fee, gst, total: fee + gst };
}

export function defaultRelief(f, ev) {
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
  const dl = Math.max(0, Math.round((Date.parse(f.paymentDate) - Date.parse(f.dueDate)) / 86400000));
  const relief = or(f.reliefSought, defaultRelief(f, ev) || '[What you want the bank to do]');
  const mode = or(f.paymentMode, 'online transfer');
  const paidWhat = f.paidInFull ? 'the full amount' : f.paidAmount ? money(f.paidAmount) : 'the amount due';

  if (lang === 'en') {
    const subject = late
      ? `Complaint: late fee wrongly charged on credit card ending ${last4}`
      : `Complaint regarding my ${f.product === 'credit_card' ? `credit card ending ${last4}` : 'account'}`;
    const facts = late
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

Please resolve this within 30 days${f.product === 'credit_card' ? ', as required by para 85 of the same Directions' : ''}. If it is not resolved, I will approach the RBI Ombudsman under the Integrated Ombudsman Scheme, 2026.

Yours faithfully,
${name}
Mobile: ${mobile}${f.product === 'credit_card' ? `\nCard: XXXX XXXX XXXX ${last4}` : ''}`;
    return { subject, body };
  }

  if (lang === 'hi') {
    const subject = late ? `Shikayat: card (aakhri ank ${last4}) par galat late fee` : `Shikayat: ${issuer}`;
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

Meri maang: ${relief}

Kripya 30 din mein samadhan karein. Aisa na hone par main RBI Ombudsman ke paas jaaunga/jaaungi.

Bhavdiya,
${name}
Mobile: ${mobile}`;
    return { subject, body };
  }

  // hi_deva: spoken summary of the letter (what the user is sending)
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
  const replyLine =
    f.bankReply === 'unsatisfactory'
      ? `The bank replied on ${fmtDate(f.bankReplyDate, 'enLong')}, but the reply did not resolve the complaint.`
      : `No reply or resolution was received within 30 days (the bank's deadline was ${fmtDate(t.deadline, 'enLong')}).`;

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
${ev.lateFeeWrong
  ? `   My credit card${f.billAmount ? ` bill of ${money(f.billAmount)}` : ' bill'} was due on ${fmtDate(f.dueDate, 'enLong')}. I paid ${f.paidInFull ? 'the full amount' : 'the amount due'} by ${or(f.paymentMode, 'online transfer')} on ${fmtDate(f.paymentDate, 'enLong')}${f.paymentRef ? ` (reference ${f.paymentRef})` : ''}, ${dl} day${dl === 1 ? '' : 's'} after the due date. The bank charged a late fee of ${money(fee)}${gst ? ` plus GST of ${money(gst)}` : ''}.`
  : `   ${or(f.storySummary, '[What happened, with dates and amounts]')}`}

5. Why this is a deficiency in service
${ev.lateFeeWrong
  ? `   Para 23(5) of the ${CCD} allows a late fee only when the account is past due for more than three days. My account was past due for ${dl} day${dl === 1 ? '' : 's'}. Para 85 requires the issuer to respond within 30 days; it did not resolve the complaint.`
  : `   The bank did not resolve my complaint within 30 days.`}

6. Relief sought
   ${relief}

7. Documents to attach
   - Card statement showing the due date and the charge
   - Proof of payment${f.paymentRef ? ` (UPI/UTR ${f.paymentRef})` : ''}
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
4. Kya hua: ${ev.lateFeeWrong ? `Bill ${fmtDate(f.dueDate, 'hi')} ko due tha, payment ${fmtDate(f.paymentDate, 'hi')} ko kiya (${dl} din baad). ${money(fee)} late fee${gst ? ` aur ${money(gst)} GST` : ''} lagaya gaya.` : or(f.storySummary, '[Kya hua]')}
5. Niyam: ${ev.lateFeeWrong ? 'RBI Card Directions 2025, para 23(5): late fee sirf teen din se zyada late hone par. Para 85: 30 din mein jawab.' : 'Bank ne 30 din mein samadhan nahi kiya.'}
6. Maang: ${ev.lateFeeWrong && gst ? `${money(total)} wapas kiya jaaye.` : relief}
7. Saath mein lagaiye: card statement, payment ka saboot, bank ko ki gayi complaint, bank ka jawab (agar aaya).
8. Ghoshna: yeh maamla kisi court ya forum mein nahi hai.

Aakhri tareekh: ${fmtDate(t.lastDay, 'hi')}`;
    return { subject: 'RBI Ombudsman ko shikayat', body };
  }

  const body = `यह आपकी आरबीआई ओम्बड्समैन शिकायत है, ${issuer} के ख़िलाफ़। इसमें बैंक को की गई आपकी शिकायत का नंबर और तारीख़ है, और लिखा है कि तीस दिन में हल नहीं हुआ। ${ev.lateFeeWrong ? `इसमें लिखा है कि पेमेंट सिर्फ़ ${dl} दिन लेट था, इसलिए लेट फ़ीस नियम के ख़िलाफ़ है, और आप ${gst ? `कुल ${total} रुपये` : 'फ़ीस'} वापस माँग रहे हैं।` : ''} इसे सी एम एस पोर्टल पर भरिए। आख़िरी तारीख़ ${fmtDate(t.lastDay, 'deva')} है।`;
  return { subject: '', body };
}
