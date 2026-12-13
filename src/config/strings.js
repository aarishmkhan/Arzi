// Every line of text in three versions:
//   en: English
//   hi: Hindi in Roman script (as people type on phones)
//   hd: the SAME Hindi words in Devanagari
// Rule: hi and hd are the same sentence in two scripts, never two translations.
// The screen shows the version for the chosen mode; Arzi always SPEAKS the hd
// version in both Hindi modes (Hindi voices mispronounce Roman Hindi), so what
// you hear is exactly what you read. tests/strings.test.js checks every entry
// has all three.

/** Pick the text for a mode. Accepts {en, hi, hd} (or legacy hi_deva) or a plain string. */
export function pick(o, lang) {
  if (o == null) return '';
  if (typeof o === 'string') return o;
  if (lang === 'en') return o.en ?? o.hi ?? '';
  if (lang === 'hd') return o.hd ?? o.hi_deva ?? o.hi ?? o.en ?? '';
  return o.hi ?? o.en ?? '';
}

/** The text Arzi says aloud for a mode: English, or Devanagari for both Hindi modes. */
export function spoken(o, lang) {
  if (o == null) return '';
  if (typeof o === 'string') return o;
  return lang === 'en' ? o.en ?? '' : o.hd ?? o.hi_deva ?? o.hi ?? '';
}

/** Replace {placeholders}. */
export function fillText(tpl, vars = {}) {
  return String(tpl ?? '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null || vars[k] === '' || vars[k] === false ? '—' : String(vars[k])));
}

export const UI = {
  // ---- talking to Arzi (voice-first) ----
  sayLabel: { en: 'Say:', hi: 'Boliye:', hd: 'बोलिए:' },
  youSaid: { en: 'You said', hi: 'Aapne kaha', hd: 'आपने कहा' },
  cmdYes: { en: 'yes', hi: 'haan', hd: 'हाँ' },
  cmdNo: { en: 'no', hi: 'nahi', hd: 'नहीं' },
  cmdNext: { en: 'next', hi: 'aage', hd: 'आगे' },
  cmdBack: { en: 'back', hi: 'peeche', hd: 'पीछे' },
  cmdRepeat: { en: 'repeat', hi: 'dobara', hd: 'दोबारा' },
  cmdHelp: { en: 'explain', hi: 'samjhaiye', hd: 'समझाइए' },
  cmdSkip: { en: "I don't know", hi: 'pata nahi', hd: 'पता नहीं' },
  cmdRead: { en: 'read the letter', hi: 'letter padho', hd: 'लेटर पढ़ो' },
  cmdGmail: { en: 'open Gmail', hi: 'Gmail kholo', hd: 'जीमेल खोलो' },
  cmdSent: { en: 'I have sent it', hi: 'maine bhej diya', hd: 'मैंने भेज दिया' },
  cmdNoReply: { en: 'no reply came', hi: 'koi jawab nahi aaya', hd: 'कोई जवाब नहीं आया' },
  pVerdictGo: { en: "Shall I write the letter to the bank? Say 'yes'.", hi: "Bank ko letter likhein? 'Haan' boliye.", hd: "बैंक को लेटर लिखें? 'हाँ' बोलिए।" },
  pVerdictChoice: { en: "Write to the bank anyway? Say 'yes' or 'no'.", hi: "Phir bhi bank ko likhna hai? 'Haan' ya 'nahi' boliye.", hd: "फिर भी बैंक को लिखना है? 'हाँ' या 'नहीं' बोलिए।" },
  pVerdictEarly: { en: "Write to the bank now? Say 'yes' or 'no'.", hi: "Abhi bank ko likhna hai? 'Haan' ya 'nahi' boliye.", hd: "अभी बैंक को लिखना है? 'हाँ' या 'नहीं' बोलिए।" },
  pCheck: { en: "To hear what to do today, say 'yes'.", hi: "Aaj kya karna hai, sunne ke liye 'haan' boliye.", hd: "आज क्या करना है, सुनने के लिए 'हाँ' बोलिए।" },
  pTodayLetter: { en: "To see your letter, say 'yes'.", hi: "Apna letter dekhne ke liye 'haan' boliye.", hd: "अपना लेटर देखने के लिए 'हाँ' बोलिए।" },
  pTodayOmb: { en: "To prepare the Ombudsman complaint, say 'yes'.", hi: "Ombudsman complaint taiyaar karne ke liye 'haan' boliye.", hd: "ओम्बड्समैन कंप्लेंट तैयार करने के लिए 'हाँ' बोलिए।" },
  pLetter: {
    en: "Say 'read the letter' to hear it, or 'open Gmail' to send it. Once it is sent, say 'I have sent it'.",
    hi: "Sunne ke liye 'letter padho' boliye, bhejne ke liye 'Gmail kholo'. Bhej dein to 'maine bhej diya' boliye.",
    hd: "सुनने के लिए 'लेटर पढ़ो' बोलिए, भेजने के लिए 'जीमेल खोलो'। भेज दें तो 'मैंने भेज दिया' बोलिए।",
  },
  pOmb: { en: "Say 'read the letter' to hear it, or 'open Gmail' to keep a copy.", hi: "Sunne ke liye 'letter padho' boliye, copy rakhne ke liye 'Gmail kholo'.", hd: "सुनने के लिए 'लेटर पढ़ो' बोलिए, कॉपी रखने के लिए 'जीमेल खोलो'।" },
  letterIntroShort: { en: 'This is your complaint letter.', hi: 'Yeh aapka complaint letter hai.', hd: 'यह आपका कंप्लेंट लेटर है।' },
  echo: { en: '{value}, noted.', hi: '{value}, theek hai.', hd: '{value}, ठीक है।' },
  rupeesSpoken: { en: '{n} rupees', hi: '{n} rupaye', hd: '{n} रुपये' },
  micUnclear1: { en: "Sorry, I didn't catch that. Please say it again, a little shorter.", hi: 'Maaf kijiye, samajh nahi aaya. Ek baar aur boliye, thoda chhota.', hd: 'माफ़ कीजिए, समझ नहीं आया। एक बार और बोलिए, थोड़ा छोटा।' },
  micUnclear2: { en: 'Still not clear. Tap a button below, or type it instead.', hi: 'Abhi bhi samajh nahi aaya. Neeche button dabaiye, ya likh dijiye.', hd: 'अभी भी समझ नहीं आया। नीचे बटन दबाइए, या लिख दीजिए।' },
  micSilence: { en: "I didn't hear anything. Tap the mic and speak.", hi: 'Kuch sunaai nahi diya. Mic dabaakar boliye.', hd: 'कुछ सुनाई नहीं दिया। माइक दबाकर बोलिए।' },
  tapGmail: { en: 'Tap the Gmail button to open it.', hi: 'Gmail kholne ke liye Gmail button dabaiye.', hd: 'जीमेल खोलने के लिए जीमेल बटन दबाइए।' },
  tapCopy: { en: 'Tap the Copy button to copy it.', hi: 'Copy karne ke liye Copy button dabaiye.', hd: 'कॉपी करने के लिए कॉपी बटन दबाइए।' },
  whatToFix: {
    en: 'What should I change? Say it, like "the payment was on 8 November", or tap that line below.',
    hi: 'Kya badalna hai? Boliye, jaise "payment 8 November ko kiya tha", ya neeche us line ko dabaiye.',
    hd: 'क्या बदलना है? बोलिए, जैसे "पेमेंट 8 नवंबर को किया था", या नीचे उस लाइन को दबाइए।',
  },
  tagline: { en: 'Say your banking complaint. Arzi gets the process right.', hi: 'Apni bank ki shikayat boliye. Arzi sahi tareeka batayegi.', hd: 'अपनी बैंक की शिकायत बोलिए। अर्ज़ी सही तरीक़ा बताएगी।' },
  greet: {
    en: "Namaste, I'm Arzi. Tell me your bank or card problem in your own words.",
    hi: 'Namaste, main Arzi hoon. Bank ya card ki samasya apne shabdon mein bataiye.',
    hd: 'नमस्ते, मैं अर्ज़ी हूँ। बैंक या कार्ड की समस्या अपने शब्दों में बताइए।',
  },
  start: { en: 'Start', hi: 'Shuru karein', hd: 'शुरू करें' },
  demo: { en: 'Try a demo (no keys needed)', hi: 'Demo dekhiye (bina key ke)', hd: 'डेमो देखिए (बिना की के)' },
  myCases: { en: 'My complaints', hi: 'Meri shikayatein', hd: 'मेरी शिकायतें' },
  safety: { en: 'Arzi never asks for your OTP, PIN or password.', hi: 'Arzi kabhi OTP, PIN ya password nahi maangti.', hd: 'अर्ज़ी कभी OTP, PIN या पासवर्ड नहीं माँगती।' },
  disclaimer: { en: 'Procedural information, not legal advice.', hi: 'Prakriya ki jaankari, kanooni salah nahi.', hd: 'प्रक्रिया की जानकारी, क़ानूनी सलाह नहीं।' },
  listening: { en: 'Listening… release to stop', hi: 'Sun rahi hoon… chhodiye', hd: 'सुन रही हूँ… छोड़िए' },
  transcribing: { en: 'Understanding…', hi: 'Samajh rahi hoon…', hd: 'समझ रही हूँ…' },
  keyNotSet: { en: 'Voice key not set. Use the demo or type instead.', hi: 'Voice key set nahi hai. Demo dekhiye ya type kariye.', hd: 'वॉइस की सेट नहीं है। डेमो देखिए या टाइप करिए।' },
  typeInstead: { en: 'Or type your story', hi: 'Ya apni baat type kariye', hd: 'या अपनी बात टाइप करिए' },
  storyPlaceholder: {
    en: 'e.g. My credit card bill was due on 5 Nov, I paid in full by UPI on 7 Nov, still they charged ₹1,300 late fee.',
    hi: 'Jaise: Mera credit card bill 5 November ko due tha, maine 7 November ko UPI se poora pay kiya, phir bhi 1,300 late fee laga di.',
    hd: 'जैसे: मेरा क्रेडिट कार्ड बिल 5 नवंबर को ड्यू था, मैंने 7 नवंबर को UPI से पूरा पे किया, फिर भी 1,300 लेट फ़ीस लगा दी।',
  },
  fillExample: { en: 'Fill in an example story', hi: 'Ek udaharan bhar dijiye', hd: 'एक उदाहरण भर दीजिए' },
  back: { en: 'Back', hi: 'Peeche', hd: 'पीछे' },
  understand: { en: 'Check my story', hi: 'Meri baat samjhiye', hd: 'मेरी बात समझिए' },
  waitMore: { en: 'Wait, I want to add more', hi: 'Rukiye, aur bolna hai', hd: 'रुकिए, और बोलना है' },
  yourStory: { en: 'Your story', hi: 'Aapki baat', hd: 'आपकी बात' },
  confirmTitle: { en: 'Is this right?', hi: 'Kya yeh sahi hai?', hd: 'क्या यह सही है?' },
  confirmHint: {
    en: 'Tap a card to fix it. Numbers and dates are used only after you say yes.',
    hi: 'Galat ho toh card par tap karke theek kariye. Rakam aur tareekh aapki "haan" ke baad hi use hongi.',
    hd: 'ग़लत हो तो कार्ड पर टैप करके ठीक करिए। रक़म और तारीख़ आपकी "हाँ" के बाद ही यूज़ होंगी।',
  },
  confirmVoiceHint: {
    en: 'Say "yes", or the correction ("no, 8 November")',
    hi: '"Haan" boliye, ya galti bataiye ("nahi, 8 November ko")',
    hd: '"हाँ" बोलिए, या ग़लती बताइए ("नहीं, 8 नवंबर को")',
  },
  allCorrect: { en: 'Yes, all correct', hi: 'Haan, sab sahi hai', hd: 'हाँ, सब सही है' },
  save: { en: 'Save', hi: 'Save kariye', hd: 'सेव करिए' },
  yes: { en: 'Yes', hi: 'Haan', hd: 'हाँ' },
  no: { en: 'No', hi: 'Nahi', hd: 'नहीं' },
  skip: { en: 'Skip for now', hi: 'Abhi chhodiye', hd: 'अभी छोड़िए' },
  prevQuestion: { en: 'Previous question', hi: 'Pichhla sawaal', hd: 'पिछला सवाल' },
  yourAnswers: { en: 'Your answers', hi: 'Aapke jawab', hd: 'आपके जवाब' },
  skippedAns: { en: 'Skipped', hi: 'Chhod diya', hd: 'छोड़ दिया' },
  changingAnswer: { en: 'Changing an earlier answer', hi: 'Pichhla jawab badal rahe hain', hd: 'पिछला जवाब बदल रहे हैं' },
  useDemo: { en: 'Demo answer', hi: 'Demo jawab', hd: 'डेमो जवाब' },
  whichBank: { en: 'Which one?', hi: 'Kaunsa?', hd: 'कौन सा?' },
  missingTitle: { en: 'A few details', hi: 'Thodi jaankari', hd: 'थोड़ी जानकारी' },
  question: { en: 'Question', hi: 'Sawaal', hd: 'सवाल' },
  dontUnderstand: { en: "I don't understand", hi: 'Samajh nahi aaya', hd: 'समझ नहीं आया' },
  checkTitle: { en: 'Rule check', hi: 'Niyam ki jaanch', hd: 'नियम की जाँच' },
  checkIntro: {
    en: "Every rule comes from RBI's own text, with its dates. Plain code checks them, not AI.",
    hi: 'Har niyam RBI ke text se hai, tareekh ke saath. Jaanch code karta hai, AI nahi.',
    hd: 'हर नियम RBI के टेक्स्ट से है, तारीख़ के साथ। जाँच कोड करता है, AI नहीं।',
  },
  ruleAndSource: { en: 'Rule and source', hi: 'Niyam aur srot', hd: 'नियम और स्रोत' },
  notApplied: { en: 'Dated rules not applied to this case', hi: 'Is case par lagu nahi hone wale niyam', hd: 'इस केस पर लागू नहीं होने वाले नियम' },
  caseDated: { en: 'this case is dated', hi: 'is case ki tareekh', hd: 'इस केस की तारीख़' },
  onwards: { en: 'onwards', hi: 'se aage', hd: 'से आगे' },
  inForce: { en: 'In force', hi: 'Lagu', hd: 'लागू' },
  from: { en: 'from', hi: 'se', hd: 'से' },
  to: { en: 'to', hi: 'tak', hd: 'तक' },
  source: { en: 'Source', hi: 'Srot', hd: 'स्रोत' },
  todayTitle: { en: "Today's step", hi: 'Aaj ka kadam', hd: 'आज का क़दम' },
  timeline: { en: 'Your timeline', hi: 'Aapki timeline', hd: 'आपकी टाइमलाइन' },
  seeLetter: { en: 'See the letter', hi: 'Letter dekhiye', hd: 'लेटर देखिए' },
  letterTitle: { en: 'Your complaint letter', hi: 'Aapka complaint letter', hd: 'आपका कंप्लेंट लेटर' },
  letterIntro: {
    en: 'Here is your complaint letter. Tap read aloud to hear it.',
    hi: 'Yeh aapka complaint letter hai. Sunne ke liye "Suniye" dabaiye.',
    hd: 'यह आपका कंप्लेंट लेटर है। सुनने के लिए "सुनिए" दबाइए।',
  },
  english: { en: 'English (to send)', hi: 'English (bhejne ke liye)', hd: 'इंग्लिश (भेजने के लिए)' },
  hindi: { en: 'Hindi', hi: 'Hindi (samajhne ke liye)', hd: 'हिन्दी (समझने के लिए)' },
  readAloud: { en: 'Read aloud', hi: 'Suniye', hd: 'सुनिए' },
  stop: { en: 'Stop', hi: 'Rokiye', hd: 'रोकिए' },
  copy: { en: 'Copy', hi: 'Copy kariye', hd: 'कॉपी करिए' },
  copied: { en: 'Copied', hi: 'Copy ho gaya', hd: 'कॉपी हो गया' },
  share: { en: 'Share', hi: 'Share kariye', hd: 'शेयर करिए' },
  email: { en: 'Gmail', hi: 'Gmail', hd: 'जीमेल' },
  emailNote: {
    en: 'Opening Gmail with the letter. Check who it goes to, then send it yourself. The letter is copied too, in case it does not fill in.',
    hi: 'Gmail letter ke saath khul raha hai. Kisko ja raha hai dekh lijiye, phir khud bhejiye. Letter copy bhi ho gaya hai, agar na bhare to paste kar dijiye.',
    hd: 'Gmail लेटर के साथ खुल रहा है। किसको जा रहा है देख लीजिए, फिर ख़ुद भेजिए। लेटर कॉपी भी हो गया है, अगर न भरे तो पेस्ट कर दीजिए।',
  },
  sendTo: { en: 'Send to', hi: 'Kisko bhejna hai', hd: 'किसको भेजना है' },
  sendToFrom: {
    en: "{issuer}'s complaint email, from its own website (checked {date}).",
    hi: '{issuer} ka complaint email, unki apni website se ({date} ko dekha).',
    hd: '{issuer} का कंप्लेंट ईमेल, उनकी अपनी वेबसाइट से ({date} को देखा)।',
  },
  sendToNone: {
    en: "Type the bank's complaint email here. You will find it on your {statement} or the bank's website.",
    hi: 'Bank ka complaint email yahan likhiye. Yeh aapke {statement} ya bank ki website par milega.',
    hd: 'बैंक का कंप्लेंट ईमेल यहाँ लिखिए। यह आपके {statement} या बैंक की वेबसाइट पर मिलेगा।',
  },
  sendToForm: {
    en: '{issuer} takes complaints through its online form, not by email. Copy the letter and paste it into the form.',
    hi: '{issuer} complaint email se nahi, apne online form se leta hai. Letter copy karke form mein paste kariye.',
    hd: '{issuer} कंप्लेंट ईमेल से नहीं, अपने ऑनलाइन फ़ॉर्म से लेता है। लेटर कॉपी करके फ़ॉर्म में पेस्ट करिए।',
  },
  openForm: { en: 'Open the complaint form', hi: 'Complaint form kholiye', hd: 'कंप्लेंट फ़ॉर्म खोलिए' },
  sendToEscalate: {
    en: 'Not solved after their reply? Write to the Nodal Officer: {email}',
    hi: 'Jawab ke baad bhi hal nahi hua? Nodal Officer ko likhiye: {email}',
    hd: 'जवाब के बाद भी हल नहीं हुआ? नोडल ऑफ़िसर को लिखिए: {email}',
  },
  sendToOmb: {
    en: 'Optional: your own email, to keep a copy. The RBI takes the complaint on its portal below, or by post.',
    hi: 'Chahein to apna email, copy rakhne ke liye. RBI complaint neeche diye portal par leta hai, ya daak se.',
    hd: 'चाहें तो अपना ईमेल, कॉपी रखने के लिए। RBI कंप्लेंट नीचे दिए पोर्टल पर लेता है, या डाक से।',
  },
  sendToBad: { en: 'This does not look like an email address yet.', hi: 'Yeh abhi email address jaisa nahi lagta.', hd: 'यह अभी ईमेल पते जैसा नहीं लगता।' },
  source: { en: 'Source', hi: 'Source', hd: 'स्रोत' },
  crpcTitle: { en: 'By post, to the RBI:', hi: 'Daak se, RBI ko:', hd: 'डाक से, RBI को:' },
  sendHowTitle: { en: 'How to send this letter', hi: 'Yeh letter kaise bhejein', hd: 'यह लेटर कैसे भेजें' },
  sendHowBody: {
    // {statement} and {docs} depend on the complaint (shared/templates.js documentsFor): a late fee needs the
    // card statement and proof of payment; an account or UPI problem needs the account statement instead.
    en: "1. Send it to {issuer}'s grievance officer: by email to the grievance address on the bank's website or your {statement}, through the bank's online complaint form, or on paper at a branch.\n2. Attach what you have: {docs}.\n3. Ask for the complaint number and save it below.\nArzi never sends anything for you.",
    hi: '1. Ise {issuer} ke grievance officer ko bhejiye: bank ki website ya {statement} par diye grievance email par, bank ke online complaint form se, ya branch mein kaagaz par.\n2. Jo hai woh saath mein lagaiye: {docs}.\n3. Complaint number maangiye aur neeche save kariye.\nArzi aapki taraf se kuch nahi bhejti.',
    hd: '1. इसे {issuer} के ग्रीवेंस ऑफ़िसर को भेजिए: बैंक की वेबसाइट या {statement} पर दिए ग्रीवेंस ईमेल पर, बैंक के ऑनलाइन कंप्लेंट फ़ॉर्म से, या ब्रांच में काग़ज़ पर।\n2. जो है वह साथ में लगाइए: {docs}।\n3. कंप्लेंट नंबर माँगिए और नीचे सेव करिए।\nअर्ज़ी आपकी तरफ़ से कुछ नहीं भेजती।',
  },
  sentTitle: { en: 'After you send it', hi: 'Bhejne ke baad', hd: 'भेजने के बाद' },
  sentOn: { en: 'Sent', hi: 'Bheja gaya', hd: 'भेजा गया' },
  complaintNo: { en: "Bank's complaint number", hi: 'Bank ka complaint number', hd: 'बैंक का कंप्लेंट नंबर' },
  complaintDate: { en: 'Date you complained', hi: 'Complaint ki tareekh', hd: 'कंप्लेंट की तारीख़' },
  markSent: { en: 'I have sent it', hi: 'Maine bhej diya', hd: 'मैंने भेज दिया' },
  simulate: { en: 'Simulate 31 days (no reply from bank)', hi: '31 din aage (bank ka jawab nahi aaya)', hd: '31 दिन आगे (बैंक का जवाब नहीं आया)' },
  ombTitle: { en: 'RBI Ombudsman complaint', hi: 'RBI Ombudsman shikayat', hd: 'RBI ओम्बड्समैन शिकायत' },
  daysLeft: { en: 'days left to file', hi: 'din baaki', hd: 'दिन बाक़ी' },
  lastDay: { en: 'Last day', hi: 'Aakhri din', hd: 'आख़िरी दिन' },
  openCms: { en: 'Open cms.rbi.org.in', hi: 'cms.rbi.org.in kholiye', hd: 'cms.rbi.org.in खोलिए' },
  stillNeeded: { en: 'Fill these before filing', hi: 'File karne se pehle yeh bhariye', hd: 'फ़ाइल करने से पहले यह भरिए' },
  demoDate: { en: 'Demo date', hi: 'Demo tareekh', hd: 'डेमो तारीख़' },
  simulatedDate: { en: 'Simulated date', hi: 'Simulated tareekh', hd: 'सिम्युलेटेड तारीख़' },
  newCase: { en: 'New complaint', hi: 'Nayi shikayat', hd: 'नई शिकायत' },
  noCases: { en: 'No saved complaints yet.', hi: 'Abhi koi shikayat save nahi hai.', hd: 'अभी कोई शिकायत सेव नहीं है।' },
  casesNote: {
    en: 'Saved only in this browser on this device. Each "Start" makes a new complaint.',
    hi: 'Sirf is device ke is browser mein save hai. Har "Shuru karein" se nayi shikayat banti hai.',
    hd: 'सिर्फ़ इस डिवाइस के इस ब्राउज़र में सेव है। हर "शुरू करें" से नई शिकायत बनती है।',
  },
  open: { en: 'Continue', hi: 'Jaari rakhiye', hd: 'जारी रखिए' },
  delete: { en: 'Delete', hi: 'Hataiye', hd: 'हटाइए' },
  maskedWarn: {
    en: 'You said something that looked like an OTP, PIN, password or card number. Arzi hid it and will not store it. Never share these with anyone.',
    hi: 'Aapne OTP, PIN, password ya card number jaisa kuch bola. Arzi ne use chhupa diya aur save nahi karegi. Yeh kabhi kisi ko mat bataiye.',
    hd: 'आपने OTP, PIN, पासवर्ड या कार्ड नंबर जैसा कुछ बोला। अर्ज़ी ने उसे छुपा दिया और सेव नहीं करेगी। यह कभी किसी को मत बताइए।',
  },
  noVoice: { en: 'No voice for this language in this browser; please read the text on screen.', hi: 'Is browser mein Hindi awaaz nahi hai; screen par padhiye.', hd: 'इस ब्राउज़र में हिन्दी आवाज़ नहीं है; स्क्रीन पर पढ़िए।' },
  aiDraft: { en: 'Redraft with AI', hi: 'AI se dobara likhiye', hd: 'AI से दोबारा लिखिए' },
  aiDrafting: { en: 'Drafting…', hi: 'Likh rahi hoon…', hd: 'लिख रही हूँ…' },
  templateNote: { en: 'Template letter built from your confirmed facts and the rule.', hi: 'Aapki pakki jaankari aur niyam se bana template letter.', hd: 'आपकी पक्की जानकारी और नियम से बना टेम्पलेट लेटर।' },
  aiNote: { en: 'AI-drafted from your confirmed facts only. Read it before sending.', hi: 'Sirf aapki pakki jaankari se AI ne likha. Bhejne se pehle padhiye.', hd: 'सिर्फ़ आपकी पक्की जानकारी से AI ने लिखा। भेजने से पहले पढ़िए।' },
  editedNote: { en: 'You edited this letter. Arzi will not change it unless you reset it.', hi: 'Yeh letter aapne badla hai. Jab tak aap reset nahi karte, Arzi ise nahi badlegi.', hd: 'यह लेटर आपने बदला है। जब तक आप रीसेट नहीं करते, अर्ज़ी इसे नहीं बदलेगी।' },
  editLetter: { en: 'Edit the letter', hi: 'Letter khud badliye', hd: 'लेटर ख़ुद बदलिए' },
  doneEditing: { en: 'Done', hi: 'Ho gaya', hd: 'हो गया' },
  resetLetter: { en: "Reset to Arzi's letter", hi: 'Arzi wala letter wapas laiye', hd: 'अर्ज़ी वाला लेटर वापस लाइए' },
  changeAsk: { en: 'What should change? (say or type)', hi: 'Kya badalna hai? (boliye ya likhiye)', hd: 'क्या बदलना है? (बोलिए या लिखिए)' },
  changePlaceholder: {
    en: 'e.g. make it shorter; add that I have been a customer for 10 years',
    hi: 'Jaise: chhota kariye; likhiye ki main 10 saal se customer hoon',
    hd: 'जैसे: छोटा करिए; लिखिए कि मैं 10 साल से कस्टमर हूँ',
  },
  applyChange: { en: 'Rewrite with this change', hi: 'Is badlav ke saath dobara likhiye', hd: 'इस बदलाव के साथ दोबारा लिखिए' },
  needKeyForChange: {
    en: 'Rewriting needs the AI key. You can still edit the letter yourself.',
    hi: 'Dobara likhne ke liye AI key chahiye. Aap letter khud badal sakte hain.',
    hd: 'दोबारा लिखने के लिए AI की चाहिए। आप लेटर ख़ुद बदल सकते हैं।',
  },
  notUnderstood: { en: "Couldn't hear clearly. Say it again, or type below.", hi: 'Awaaz saaf nahi aayi. Dobara boliye, ya neeche type kariye.', hd: 'आवाज़ साफ़ नहीं आई। दोबारा बोलिए, या नीचे टाइप करिए।' },
  blockedTitle: { en: 'The Ombudsman cannot take this case', hi: 'Ombudsman yeh case nahi le sakta', hd: 'ओम्बड्समैन यह केस नहीं ले सकता' },
  blockedBody: {
    en: 'The Ombudsman cannot take this case: {reason}. Arzi will not draft an Ombudsman complaint for it. You can keep pursuing the bank, or take advice from a lawyer.',
    hi: 'Ombudsman yeh case nahi le sakta: {reason}. Arzi iske liye Ombudsman complaint nahi banayegi. Aap bank se baat jaari rakh sakte hain, ya kisi vakil se salah le sakte hain.',
    hd: 'ओम्बड्समैन यह केस नहीं ले सकता: {reason}। अर्ज़ी इसके लिए ओम्बड्समैन कंप्लेंट नहीं बनाएगी। आप बैंक से बात जारी रख सकते हैं, या किसी वकील से सलाह ले सकते हैं।',
  },
  bankFirstBody: {
    en: 'Complain to the bank first. The Ombudsman comes 30 days after that.',
    hi: 'Pehle bank ko complaint kariye. Ombudsman uske 30 din baad.',
    hd: 'पहले बैंक को कंप्लेंट करिए। ओम्बड्समैन उसके 30 दिन बाद।',
  },
  waitTitle: { en: 'Wait for the bank', hi: 'Bank ka intezaar kariye', hd: 'बैंक का इंतज़ार करिए' },
  waitBig: { en: "days until the bank's deadline, {date}.", hi: 'din, {date} tak bank ka jawab aana chahiye.', hd: 'दिन, {date} तक बैंक का जवाब आना चाहिए।' },
  closedTitle: { en: 'The window has closed', hi: 'Samay seema khatam', hd: 'समय सीमा ख़त्म' },
  resolvedTitle: { en: 'Resolved', hi: 'Hal ho gaya', hd: 'हल हो गया' },
  ombLine: {
    en: 'Your Ombudsman complaint is ready. You have {days} days left. The last day is {last}.',
    hi: 'Aapki Ombudsman shikayat taiyaar hai. Aapke paas {days} din baaki hain. Aakhri tareekh {last} hai.',
    hd: 'आपकी ओम्बड्समैन शिकायत तैयार है। आपके पास {days} दिन बाक़ी हैं। आख़िरी तारीख़ {last} है।',
  },
  ombSummary: {
    en: "Complained to the bank on {complaint}; its 30 days ended {deadline} with no reply.",
    hi: 'Bank ko complaint {complaint} ko ki, 30 din {deadline} ko poore hue, koi jawab nahi aaya.',
    hd: 'बैंक को कंप्लेंट {complaint} को की, 30 दिन {deadline} को पूरे हुए, कोई जवाब नहीं आया।',
  },
  reliefHelp: {
    en: 'What should the bank do for you? For example: "Refund the ₹1,300 late fee and the GST on it."',
    hi: 'Bank aapke liye kya kare? Jaise: "₹1,300 late fee aur uska GST wapas kiya jaaye."',
    hd: 'बैंक आपके लिए क्या करे? जैसे: "₹1,300 लेट फ़ीस और उसका GST वापस किया जाए।"',
  },
  addressHelp: {
    en: 'Your postal address, with the 6-digit PIN code. The Ombudsman needs it to contact you.',
    hi: 'Aapka poora pata, 6 ank ke PIN code ke saath. Ombudsman ko aapse sampark ke liye chahiye.',
    hd: 'आपका पूरा पता, 6 अंक के पिन कोड के साथ। ओम्बड्समैन को आपसे संपर्क के लिए चाहिए।',
  },
  exactDate: { en: '"{phrase}": please give the exact date.', hi: '"{phrase}": kripya sahi tareekh bataiye.', hd: '"{phrase}": कृपया सही तारीख़ बताइए।' },
  // early verdict
  verdictWrongTitle: { en: 'This late fee looks wrong', hi: 'Yeh late fee galat lagti hai', hd: 'यह लेट फ़ीस ग़लत लगती है' },
  verdictWrongBody: {
    en: "Your payment was {days} day(s) late. Under RBI's rule, a late fee can be charged only when a payment is more than 3 days late. Next, a few details for your complaint.",
    hi: 'Aapka payment {days} din late tha. RBI ke niyam mein late fee tabhi lag sakti hai jab payment 3 din se zyada late ho. Ab complaint ke liye thodi jaankari.',
    hd: 'आपका पेमेंट {days} दिन लेट था। RBI के नियम में लेट फ़ीस तभी लग सकती है जब पेमेंट 3 दिन से ज़्यादा लेट हो। अब कंप्लेंट के लिए थोड़ी जानकारी।',
  },
  verdictAllowedTitle: { en: "This late fee looks allowed under RBI's rules", hi: 'RBI ke niyam ke hisaab se yeh late fee sahi lagti hai', hd: 'RBI के नियम के हिसाब से यह लेट फ़ीस सही लगती है' },
  verdictAllowedLate: {
    en: 'Your payment was {days} days late, more than the 3 days the rule gives, so the bank may charge a late fee.',
    hi: 'Aapka payment {days} din late tha, jo niyam ke 3 din se zyada hai, isliye bank late fee le sakta hai.',
    hd: 'आपका पेमेंट {days} दिन लेट था, जो नियम के 3 दिन से ज़्यादा है, इसलिए बैंक लेट फ़ीस ले सकता है।',
  },
  verdictAllowedMin: {
    en: 'You paid less than the minimum amount due, so the bank may charge a late fee.',
    hi: 'Aapne minimum amount due se kam bhara, isliye bank late fee le sakta hai.',
    hd: 'आपने मिनिमम अमाउंट ड्यू से कम भरा, इसलिए बैंक लेट फ़ीस ले सकता है।',
  },
  verdictAllowedNext: {
    en: 'You can still ask the bank to waive it as a request, but it will not be a rule-based complaint, and the Ombudsman is unlikely to order a refund.',
    hi: 'Aap phir bhi bank se fee maaf karne ki request kar sakte hain, par yeh niyam wali complaint nahi hogi, aur Ombudsman se refund milna mushkil hai.',
    hd: 'आप फिर भी बैंक से फ़ीस माफ़ करने की रिक्वेस्ट कर सकते हैं, पर यह नियम वाली कंप्लेंट नहीं होगी, और ओम्बड्समैन से रिफ़ंड मिलना मुश्किल है।',
  },
  rbiRule: { en: "RBI's rule", hi: 'RBI ka niyam', hd: 'RBI का नियम' },
  // "How Arzi decided" panel
  traceTitle: { en: 'How Arzi decided', hi: 'Arzi ne kaise tay kiya', hd: 'अर्ज़ी ने कैसे तय किया' },
  traceFacts: { en: 'Facts you confirmed', hi: 'Aapki pakki ki hui baatein', hd: 'आपकी पक्की की हुई बातें' },
  traceRule: { en: 'Rule that applied', hi: 'Lagu niyam', hd: 'लागू नियम' },
  traceWorking: { en: 'The working', hi: 'Hisaab', hd: 'हिसाब' },
  traceWho: { en: "What was AI, what was Arzi's code", hi: 'Kya AI ne kiya, kya Arzi ke code ne', hd: 'क्या AI ने किया, क्या अर्ज़ी के कोड ने' },
  // early verdict, failed transaction (the rule's own message is the body)
  ftWrongTitle: { en: 'The bank is late in returning your money', hi: 'Bank aapke paise lautane mein late hai', hd: 'बैंक आपके पैसे लौटाने में लेट है' },
  ftWrongBackTitle: { en: 'Your money came back late', hi: 'Aapke paise der se wapas aaye', hd: 'आपके पैसे देर से वापस आए' },
  ftEarlyTitle: { en: 'The bank still has time', hi: 'Bank ke paas abhi samay hai', hd: 'बैंक के पास अभी समय है' },
  ftOkTitle: { en: 'Your money came back in time', hi: 'Aapke paise samay par wapas aa gaye', hd: 'आपके पैसे समय पर वापस आ गए' },
  ftSuoMoto: {
    en: "RBI says the bank must pay this on its own, without you asking. If it hasn't, your complaint asks for it. Next, a few details for your complaint.",
    hi: 'RBI ke hisaab se bank ko yeh khud dena hota hai, aapke maange bina. Nahi diya, to aapki complaint mein yeh maanga jaayega. Ab complaint ke liye thodi jaankari.',
    hd: 'RBI के हिसाब से बैंक को यह ख़ुद देना होता है, आपके माँगे बिना। नहीं दिया, तो आपकी कंप्लेंट में यह माँगा जाएगा। अब कंप्लेंट के लिए थोड़ी जानकारी।',
  },
  ftEarlyNext: {
    en: 'You can wait until then, or write to the bank now.',
    hi: 'Aap tab tak intezaar kar sakte hain, ya abhi bank ko likh sakte hain.',
    hd: 'आप तब तक इंतज़ार कर सकते हैं, या अभी बैंक को लिख सकते हैं।',
  },
  ftOkNext: {
    en: "The bank followed RBI's time limit, so there is nothing to claim under this rule.",
    hi: 'Bank ne RBI ki samay seema maani, isliye is niyam ke tahat kuch maangne ko nahi hai.',
    hd: 'बैंक ने RBI की समय सीमा मानी, इसलिए इस नियम के तहत कुछ माँगने को नहीं है।',
  },
  ftWriteNow: { en: 'Write to the bank now', hi: 'Abhi bank ko likhiye', hd: 'अभी बैंक को लिखिए' },
  verdictContinue: { en: 'Continue with the complaint', hi: 'Complaint aage badhaiye', hd: 'कंप्लेंट आगे बढ़ाइए' },
  verdictStill: { en: 'Still write to the bank', hi: 'Phir bhi bank ko likhna hai', hd: 'फिर भी बैंक को लिखना है' },
  verdictStop: { en: 'Stop here', hi: 'Yahin rukiye', hd: 'यहीं रुकिए' },
  stoppedTitle: { en: 'Okay, stopped here', hi: 'Theek hai, yahin ruk gaye', hd: 'ठीक है, यहीं रुक गए' },
  stoppedBody: {
    en: 'Your answers are saved in "My complaints" in case you need them later.',
    hi: 'Aapke jawab "Meri shikayatein" mein save hain, agar baad mein zaroorat pade.',
    hd: 'आपके जवाब "मेरी शिकायतें" में सेव हैं, अगर बाद में ज़रूरत पड़े।',
  },
  home: { en: 'Home', hi: 'Shuruaat par jaiye', hd: 'शुरुआत पर जाइए' },
  // language hint after speech
  speakingEnglish: { en: 'You seem to be speaking English. Switch to English?', hi: 'Aap English mein bol rahe hain. English mein chalein?', hd: 'आप इंग्लिश में बोल रहे हैं। इंग्लिश में चलें?' },
  speakingHindi: { en: 'You seem to be speaking Hindi. Switch to Hindi?', hi: 'Aap Hindi mein bol rahe hain. Hindi mein chalein?', hd: 'आप हिन्दी में बोल रहे हैं। हिन्दी में चलें?' },
  switchYes: { en: 'Yes, switch', hi: 'Haan, badliye', hd: 'हाँ, बदलिए' },
  switchNo: { en: 'No', hi: 'Nahi', hd: 'नहीं' },
  resumeAsk: { en: 'Continue your last complaint?', hi: 'Pichhli shikayat jaari rakhein?', hd: 'पिछली शिकायत जारी रखें?' },
  // countdown on case cards
  cdComplain: { en: 'Letter to the bank not sent yet', hi: 'Bank ko letter abhi nahi bheja', hd: 'बैंक को लेटर अभी नहीं भेजा' },
  cdWait: { en: 'Days left for the bank to reply: {n} (by {date})', hi: 'Bank ke jawab ke liye {n} din baaki ({date} tak)', hd: 'बैंक के जवाब के लिए {n} दिन बाक़ी ({date} तक)' },
  cdOmb: { en: 'Days left to complain to RBI: {n} (last day {date})', hi: 'RBI shikayat ke liye {n} din baaki (aakhri din {date})', hd: 'RBI शिकायत के लिए {n} दिन बाक़ी (आख़िरी दिन {date})' },
  cdClosed: { en: 'The last day to complain to RBI was {date}', hi: 'RBI shikayat ka aakhri din {date} tha', hd: 'RBI शिकायत का आख़िरी दिन {date} था' },
  // calendar reminders
  remindBtn: { en: 'Add reminders to my calendar', hi: 'Calendar mein reminder daaliye', hd: 'कैलेंडर में रिमाइंडर डालिए' },
  remindOn: { en: 'Reminders on: {dates}. The file is saved on your phone; Arzi keeps nothing.', hi: 'Reminder: {dates}. File aapke phone par save hogi; Arzi kuch nahi rakhti.', hd: 'रिमाइंडर: {dates}। फ़ाइल आपके फ़ोन पर सेव होगी; अर्ज़ी कुछ नहीं रखती।' },
  remindSaved: { en: 'Reminder file saved. Open it to add the dates to your calendar.', hi: 'Reminder file save ho gayi. Calendar mein tareekhein daalne ke liye ise kholiye.', hd: 'रिमाइंडर फ़ाइल सेव हो गई। कैलेंडर में तारीख़ें डालने के लिए इसे खोलिए।' },
  // progress stages
  stageStory: { en: 'Your story', hi: 'Aapki baat', hd: 'आपकी बात' },
  stageCheck: { en: 'Rule check', hi: 'Niyam ki jaanch', hd: 'नियम की जाँच' },
  stageAct: { en: 'What to do', hi: 'Kya karna hai', hd: 'क्या करना है' },
  // case status (My complaints)
  stNotFinished: { en: 'Not finished', hi: 'Adhoori', hd: 'अधूरी' },
  stComplain: { en: 'Letter to send', hi: 'Letter bhejna hai', hd: 'लेटर भेजना है' },
  stWait: { en: 'Waiting for the bank', hi: 'Bank ka intezaar', hd: 'बैंक का इंतज़ार' },
  stOmb: { en: 'Ombudsman complaint ready', hi: 'Ombudsman shikayat taiyaar', hd: 'ओम्बड्समैन शिकायत तैयार' },
  stClosed: { en: 'Window closed', hi: 'Samay seema khatam', hd: 'समय सीमा ख़त्म' },
  stResolved: { en: 'Resolved', hi: 'Hal ho gaya', hd: 'हल हो गया' },
  stBlocked: { en: 'Ombudsman cannot take it', hi: 'Ombudsman nahi le sakta', hd: 'ओम्बड्समैन नहीं ले सकता' },
  stStopped: { en: 'Stopped (fee looked allowed)', hi: 'Roka gaya (fee sahi lagi)', hd: 'रोका गया (फ़ीस सही लगी)' },
  demoTag: { en: 'demo', hi: 'demo', hd: 'डेमो' },
  // start screen
  howTitle: { en: 'How it works', hi: 'Kaise kaam karti hai', hd: 'कैसे काम करती है' },
  howBody: {
    en: "1. Say or type what happened. 2. Arzi checks RBI's rules. 3. It tells you what to do today and by when. 4. It writes the letter to the bank, and has the Ombudsman complaint ready if needed.",
    hi: '1. Apni baat boliye ya likhiye. 2. Arzi RBI ke niyam check karti hai. 3. Aaj kya karna hai aur kab tak, yeh batati hai. 4. Bank ko letter likhti hai, aur zaroorat pade toh Ombudsman ki shikayat taiyaar rakhti hai.',
    hd: '1. अपनी बात बोलिए या लिखिए। 2. अर्ज़ी RBI के नियम चेक करती है। 3. आज क्या करना है और कब तक, यह बताती है। 4. बैंक को लेटर लिखती है, और ज़रूरत पड़े तो ओम्बड्समैन की शिकायत तैयार रखती है।',
  },
  soundCheck: { en: 'Sound check', hi: 'Awaaz check kariye', hd: 'आवाज़ चेक करिए' },
  soundCloud: {
    en: "Voice: OpenAI (via your key). Heard nothing? Check your computer's volume and that the Chrome tab isn't muted.",
    hi: 'Awaaz: OpenAI (key se). Kuch sunai nahi diya? Computer ki volume aur Chrome tab ka mute check kariye.',
    hd: 'आवाज़: OpenAI (की से)। कुछ सुनाई नहीं दिया? कंप्यूटर की वॉल्यूम और Chrome टैब का म्यूट चेक करिए।',
  },
  soundNone: { en: 'This browser has no speech voices. Please use Chrome.', hi: 'Is browser mein koi awaaz nahi mili. Chrome use kariye.', hd: 'इस ब्राउज़र में कोई आवाज़ नहीं मिली। Chrome यूज़ करिए।' },
  soundBrowser: {
    en: "Hindi voice: {hi} · English: {en}. Heard nothing? Check your computer's volume and that the Chrome tab isn't muted.",
    hi: 'Hindi awaaz: {hi} · English: {en}. Kuch sunai nahi diya? Computer ki volume aur Chrome tab ka mute check kariye.',
    hd: 'हिन्दी आवाज़: {hi} · इंग्लिश: {en}। कुछ सुनाई नहीं दिया? कंप्यूटर की वॉल्यूम और Chrome टैब का म्यूट चेक करिए।',
  },
  notFound: { en: 'not found', hi: 'nahi mili', hd: 'नहीं मिली' },
  keysVoice: { en: 'Voice', hi: 'Awaaz', hd: 'आवाज़' },
  keysBackup: { en: 'backup', hi: 'backup', hd: 'बैकअप' },
  keysSpeech: { en: 'Speech', hi: 'Bolne ki awaaz', hd: 'बोलने की आवाज़' },
  keysNotSetDemo: { en: 'key not set (demo/typing)', hi: 'key set nahi (demo/typing)', hd: 'की सेट नहीं (डेमो/टाइपिंग)' },
  keysNotSetTpl: { en: 'key not set (template letters)', hi: 'key set nahi (template letters)', hd: 'की सेट नहीं (टेम्पलेट लेटर)' },
  keysBrowser: { en: 'browser', hi: 'browser', hd: 'ब्राउज़र' },
  // timeline
  tlToday: { en: 'Today: complain to the bank/card company', hi: 'Aaj: bank/card company ko complaint', hd: 'आज: बैंक/कार्ड कंपनी को कंप्लेंट' },
  tlComplained: { en: 'Complained to the bank', hi: 'Bank ko complaint ki', hd: 'बैंक को कंप्लेंट की' },
  tlDeadline: { en: "Bank's deadline to reply (30 days)", hi: 'Bank ke jawab ki aakhri tareekh (30 din)', hd: 'बैंक के जवाब की आख़िरी तारीख़ (30 दिन)' },
  tlFrom: { en: 'You can go to the Ombudsman from', hi: 'Ombudsman ke paas ja sakte hain', hd: 'ओम्बड्समैन के पास जा सकते हैं' },
  tlLast: { en: 'Last day for the Ombudsman ({n} days)', hi: 'Ombudsman ki aakhri tareekh ({n} din)', hd: 'ओम्बड्समैन की आख़िरी तारीख़ ({n} दिन)' },
  // today's step
  todayComplainHead: { en: 'Today, send this complaint to {issuer} and save the complaint number.', hi: 'Aaj yeh complaint {issuer} ko bhejiye aur complaint number save kariye.', hd: 'आज यह कंप्लेंट {issuer} को भेजिए और कंप्लेंट नंबर सेव करिए।' },
  todayComplainSub: { en: 'Not to RBI yet. Bank first, or RBI will close the complaint.', hi: 'RBI ko abhi nahi. Pehle bank, warna RBI complaint band kar dega.', hd: 'RBI को अभी नहीं। पहले बैंक, वरना RBI कंप्लेंट बंद कर देगा।' },
  todayWaitHead: { en: "Wait for the bank's reply until {date}.", hi: '{date} tak bank ke jawab ka intezaar kariye.', hd: '{date} तक बैंक के जवाब का इंतज़ार करिए।' },
  todayWaitSub: { en: '{n} days left. If no reply, the Ombudsman complaint is ready.', hi: '{n} din baaki. Jawab na aaye toh Ombudsman complaint taiyaar hai.', hd: '{n} दिन बाक़ी। जवाब न आए तो ओम्बड्समैन कंप्लेंट तैयार है।' },
  todayGoodwill: {
    en: 'Note: the late fee looked allowed under the rules, so this is a request to waive it, not a rule-based complaint.',
    hi: 'Dhyan dijiye: niyam ke hisaab se late fee sahi lagi thi, isliye yeh fee maaf karne ki request hai, niyam wali complaint nahi.',
    hd: 'ध्यान दीजिए: नियम के हिसाब से लेट फ़ीस सही लगी थी, इसलिए यह फ़ीस माफ़ करने की रिक्वेस्ट है, नियम वाली कंप्लेंट नहीं।',
  },
  detailsVoiceHint: {
    en: 'Say it all at once, e.g. "My address is 14 Gandhi Nagar, Lucknow 226001, and I want the late fee refunded." Or type below.',
    hi: 'Sab ek saath boliye, jaise "Mera pata 14 Gandhi Nagar, Lucknow 226001 hai, aur late fee wapas chahiye." Ya neeche type kariye.',
    hd: 'सब एक साथ बोलिए, जैसे "मेरा पता 14 गांधी नगर, लखनऊ 226001 है, और लेट फ़ीस वापस चाहिए।" या नीचे टाइप करिए।',
  },
  noReplyHint: {
    en: 'No reply from the bank? Say "No reply came", or tap below.',
    hi: 'Bank ka jawab nahi aaya? Boliye "Koi jawab nahi aaya", ya neeche dabaiye.',
    hd: 'बैंक का जवाब नहीं आया? बोलिए "कोई जवाब नहीं आया", या नीचे दबाइए।',
  },
  sendFirst: {
    en: 'First send the letter to the bank and tap "I have sent it". Arzi counts the 30 days from that date.',
    hi: 'Pehle letter bank ko bhejiye aur "Maine bhej diya" dabaiye. Arzi 30 din usi tareekh se ginegi.',
    hd: 'पहले लेटर बैंक को भेजिए और "मैंने भेज दिया" दबाइए। अर्ज़ी 30 दिन उसी तारीख़ से गिनेगी।',
  },
  switched: { en: 'Okay, I will speak in English.', hi: 'Theek hai, ab main Hindi mein bolungi.', hd: 'ठीक है, अब मैं हिन्दी में बोलूँगी।' },
  bankFirstSay: { en: 'Before going to RBI, you must complain to the card company first.', hi: 'RBI se pehle, card company ko complaint karni hogi.', hd: 'RBI से पहले, कार्ड कंपनी को कंप्लेंट करनी होगी।' },
  bankFirstSayAccount: { en: 'Before going to RBI, you must complain to the bank first.', hi: 'RBI se pehle, bank ko complaint karni hogi.', hd: 'RBI से पहले, बैंक को कंप्लेंट करनी होगी।' },
  // When an AI call fails or is slow: what went wrong, then what to do instead (see errorText in lib/api.js).
  errSlow: { en: "The network is slow, so the AI didn't answer in time.", hi: 'Network slow hai, isliye AI ne time par jawab nahi diya.', hd: 'नेटवर्क स्लो है, इसलिए AI ने टाइम पर जवाब नहीं दिया।' },
  errNetwork: { en: "Arzi can't reach the internet right now.", hi: 'Arzi abhi internet tak nahi pahunch pa rahi.', hd: 'अर्ज़ी अभी इंटरनेट तक नहीं पहुँच पा रही।' },
  errKey: { en: 'The AI key was rejected (check the key in .env).', hi: 'AI key nahi maani gayi (.env mein key check kariye).', hd: 'AI की नहीं मानी गई (.env में की चेक करिए)।' },
  errBusy: { en: 'The AI service is busy or out of credit.', hi: 'AI service abhi busy hai ya credit khatam hai.', hd: 'AI सर्विस अभी बिज़ी है या क्रेडिट ख़त्म है।' },
  errFailed: { en: "The AI service didn't answer properly.", hi: 'AI service ne theek se jawab nahi diya.', hd: 'AI सर्विस ने ठीक से जवाब नहीं दिया।' },
  fbMic: { en: 'Try again, or type below.', hi: 'Dobara boliye, ya neeche type kariye.', hd: 'दोबारा बोलिए, या नीचे टाइप करिए।' },
  fbStory: { en: 'Arzi read your story with simple rules instead. Please check each card.', hi: 'Arzi ne aapki baat seedhe niyamon se padhi. Har card check kariye.', hd: 'अर्ज़ी ने आपकी बात सीधे नियमों से पढ़ी। हर कार्ड चेक करिए।' },
  fbDraft: { en: 'The standard letter is shown, and you can still edit it.', hi: 'Standard letter dikh raha hai, aap use edit kar sakte hain.', hd: 'स्टैंडर्ड लेटर दिख रहा है, आप उसे एडिट कर सकते हैं।' },
  // An AI redraft that added a detail the user never confirmed is thrown away; this says what it was.
  draftUnverified: {
    en: "The AI's letter had {items} you didn't confirm, so Arzi kept your letter as it was.",
    hi: 'AI ke letter mein {items} tha jo aapne confirm nahi kiya, isliye Arzi ne aapka letter waisa hi rakha.',
    hd: 'AI के लेटर में {items} था जो आपने कंफ़र्म नहीं किया, इसलिए अर्ज़ी ने आपका लेटर वैसा ही रखा।',
  },
  draftKindAmount: { en: 'an amount', hi: 'ek rakam', hd: 'एक रक़म' },
  draftKindDate: { en: 'a date', hi: 'ek tareekh', hd: 'एक तारीख़' },
  draftKindReference: { en: 'a reference number', hi: 'ek reference number', hd: 'एक रेफ़रेंस नंबर' },
  draftKindCard: { en: 'different card digits', hi: 'card ke alag ank', hd: 'कार्ड के अलग अंक' },
  fbFix: { en: 'Tap a card to fix it instead.', hi: 'Card par tap karke theek kariye.', hd: 'कार्ड पर टैप करके ठीक करिए।' },
  // Start screen: can Arzi reach its AI services right now?
  connChecking: { en: 'Checking the connection…', hi: 'Connection check ho raha hai…', hd: 'कनेक्शन चेक हो रहा है…' },
  connOk: { en: '{provider}: connected ({ms} ms)', hi: '{provider}: connect ho gaya ({ms} ms)', hd: '{provider}: कनेक्ट हो गया ({ms} ms)' },
  connSlow: {
    en: '{provider} is slow ({ms} ms). Expect delays; typing and the demo work without it.',
    hi: '{provider} slow hai ({ms} ms). Der ho sakti hai; typing aur demo iske bina bhi chalte hain.',
    hd: '{provider} स्लो है ({ms} ms)। देर हो सकती है; टाइपिंग और डेमो इसके बिना भी चलते हैं।',
  },
  connDown: {
    en: "Can't reach {provider}. Use typing or the demo; Arzi will speak with the browser voice.",
    hi: '{provider} tak nahi pahunch pa rahe. Typing ya demo use kariye; Arzi browser ki awaaz mein bolegi.',
    hd: '{provider} तक नहीं पहुँच पा रहे। टाइपिंग या डेमो यूज़ करिए; अर्ज़ी ब्राउज़र की आवाज़ में बोलेगी।',
  },
  connKey: { en: '{provider} rejected the key. Check OPENAI_API_KEY in .env.', hi: '{provider} ne key nahi maani. .env mein OPENAI_API_KEY check kariye.', hd: '{provider} ने की नहीं मानी। .env में OPENAI_API_KEY चेक करिए।' },
  connRecheck: { en: 'Check again', hi: 'Phir check kariye', hd: 'फिर चेक करिए' },
  recordingNote: {
    en: "Your recording is used only to turn your words into text. Arzi doesn't save it.",
    hi: 'Aapki recording sirf aapki baat ko text banane ke liye use hoti hai. Arzi use save nahi karti.',
    hd: 'आपकी रिकॉर्डिंग सिर्फ़ आपकी बात को टेक्स्ट बनाने के लिए यूज़ होती है। अर्ज़ी उसे सेव नहीं करती।',
  },
};

export const ui = (key, lang) => (UI[key] ? pick(UI[key], lang) : key);

// Fact cards shown on the confirm screen.
export const FACT_FIELDS = [
  { key: 'issuer', type: 'text', label: { en: 'Bank / card company', hi: 'Bank / card company', hd: 'बैंक / कार्ड कंपनी' } },
  { key: 'cardLast4', type: 'last4', label: { en: 'Card (last 4 digits only)', hi: 'Card (sirf aakhri 4 ank)', hd: 'कार्ड (सिर्फ़ आख़िरी 4 अंक)' } },
  { key: 'billAmount', type: 'money', label: { en: 'Bill amount', hi: 'Bill ki rakam', hd: 'बिल की रक़म' } },
  { key: 'dueDate', type: 'date', label: { en: 'Due date', hi: 'Due date', hd: 'ड्यू डेट' } },
  { key: 'paymentDate', type: 'date', label: { en: 'Paid on', hi: 'Payment ki tareekh', hd: 'पेमेंट की तारीख़' } },
  { key: 'paymentMode', type: 'text', label: { en: 'Paid by', hi: 'Kaise pay kiya', hd: 'कैसे पे किया' } },
  { key: 'paidInFull', type: 'bool', label: { en: 'Paid in full (or at least minimum due)?', hi: 'Poora (ya kam se kam minimum due) bhara?', hd: 'पूरा (या कम से कम मिनिमम ड्यू) भरा?' } },
  { key: 'lateFee', type: 'money', label: { en: 'Late fee charged', hi: 'Late fee lagi', hd: 'लेट फ़ीस लगी' } },
  { key: 'gst', type: 'money', label: { en: 'GST on the fee', hi: 'Fee par GST', hd: 'फ़ीस पर GST' } },
];

// Fact cards for a failed UPI, card or ATM transaction.
export const FT_FACT_FIELDS = [
  { key: 'issuer', type: 'text', label: { en: 'Your bank', hi: 'Aapka bank', hd: 'आपका बैंक' } },
  { key: 'txnChannel', type: 'choice', label: { en: 'Type of payment', hi: 'Payment ka prakaar', hd: 'पेमेंट का प्रकार' } },
  { key: 'txnAmount', type: 'money', label: { en: 'Amount debited', hi: 'Kati hui rakam', hd: 'कटी हुई रक़म' } },
  { key: 'paymentDate', type: 'date', label: { en: 'Date of the transaction', hi: 'Transaction ki tareekh', hd: 'ट्रांज़ैक्शन की तारीख़' } },
  { key: 'moneyBack', type: 'bool', label: { en: 'Money came back?', hi: 'Paise wapas aaye?', hd: 'पैसे वापस आए?' } },
  { key: 'reversalDate', type: 'date', label: { en: 'Came back on', hi: 'Wapas aane ki tareekh', hd: 'वापस आने की तारीख़' } },
];

// Questions for missing details, asked one at a time. `help` is what Arzi says
// when the user taps "I don't understand".
export const QUESTIONS = {
  lateFee: {
    type: 'money',
    en: 'How much late fee was charged (in rupees, without GST)?',
    hi: 'Kitni late fee lagi (rupaye mein, GST ke bina)?',
    hd: 'कितनी लेट फ़ीस लगी (रुपये में, GST के बिना)?',
    help: {
      en: 'The late fee amount shown on your card statement, for example 1300. GST is shown separately.',
      hi: 'Card statement par likhi late fee ki rakam, jaise 1300. GST alag likha hota hai.',
      hd: 'कार्ड स्टेटमेंट पर लिखी लेट फ़ीस की रक़म, जैसे 1300। GST अलग लिखा होता है।',
    },
  },
  dueDate: {
    type: 'date',
    en: 'What was the due date on your card bill?',
    hi: 'Card bill ki due date kya thi?',
    hd: 'कार्ड बिल की ड्यू डेट क्या थी?',
    help: {
      en: 'The due date is printed on your card statement: the last day to pay the bill without a late fee.',
      hi: 'Due date aapke card statement par likhi hoti hai: bill bharne ki aakhri tareekh, bina late fee ke.',
      hd: 'ड्यू डेट आपके कार्ड स्टेटमेंट पर लिखी होती है: बिल भरने की आख़िरी तारीख़, बिना लेट फ़ीस के।',
    },
  },
  paymentDate: {
    type: 'date',
    en: 'On what date did you pay?',
    hi: 'Payment kis tareekh ko kiya?',
    hd: 'पेमेंट किस तारीख़ को किया?',
    help: {
      en: 'The date the money left your account. Check your UPI app or bank SMS.',
      hi: 'Jis tareekh ko paisa aapke account se gaya. UPI app ya bank SMS mein dekhiye.',
      hd: 'जिस तारीख़ को पैसा आपके अकाउंट से गया। UPI ऐप या बैंक SMS में देखिए।',
    },
  },
  paidInFull: {
    type: 'bool',
    en: 'Did you pay at least the minimum amount due?',
    hi: 'Kya aapne kam se kam minimum amount due bhara?',
    hd: 'क्या आपने कम से कम मिनिमम अमाउंट ड्यू भरा?',
    help: {
      en: 'Your statement shows a "minimum amount due", a small part of the bill. If you paid at least that much (or the full bill), say yes.',
      hi: 'Statement par "minimum amount due" likha hota hai, bill ka chhota hissa. Agar aapne itna (ya poora bill) bhara, toh haan boliye.',
      hd: 'स्टेटमेंट पर "मिनिमम अमाउंट ड्यू" लिखा होता है, बिल का छोटा हिस्सा। अगर आपने इतना (या पूरा बिल) भरा, तो हाँ बोलिए।',
    },
  },
  complainedToBank: {
    type: 'bool',
    en: 'Have you already complained to the card company?',
    hi: 'Kya aapne card company ko complaint ki hai?',
    hd: 'क्या आपने कार्ड कंपनी को कंप्लेंट की है?',
    help: {
      en: 'A written complaint: an email, the bank app or website, or at a branch, where you got a complaint number. A phone call without a number does not count.',
      hi: 'Likhit complaint: email, bank app ya website, ya branch mein, jisme complaint number mila ho. Bina number ki phone call nahi ginti.',
      hd: 'लिखित कंप्लेंट: ईमेल, बैंक ऐप या वेबसाइट, या ब्रांच में, जिसमें कंप्लेंट नंबर मिला हो। बिना नंबर की फ़ोन कॉल नहीं गिनती।',
    },
  },
  // Same question for a bank-account complaint (no card involved).
  complainedToBankAccount: {
    type: 'bool',
    en: 'Have you already complained to the bank?',
    hi: 'Kya aapne bank ko complaint ki hai?',
    hd: 'क्या आपने बैंक को कंप्लेंट की है?',
    help: {
      en: 'A written complaint: an email, the bank app or website, or at a branch, where you got a complaint number. A phone call without a number does not count.',
      hi: 'Likhit complaint: email, bank app ya website, ya branch mein, jisme complaint number mila ho. Bina number ki phone call nahi ginti.',
      hd: 'लिखित कंप्लेंट: ईमेल, बैंक ऐप या वेबसाइट, या ब्रांच में, जिसमें कंप्लेंट नंबर मिला हो। बिना नंबर की फ़ोन कॉल नहीं गिनती।',
    },
  },
  bankComplaintDate: {
    type: 'date',
    en: 'On what date did you complain?',
    hi: 'Complaint kis tareekh ko ki?',
    hd: 'कंप्लेंट किस तारीख़ को की?',
    help: { en: 'The date you sent the complaint to the bank.', hi: 'Jis tareekh ko aapne bank ko complaint bheji.', hd: 'जिस तारीख़ को आपने बैंक को कंप्लेंट भेजी।' },
  },
  bankComplaintNumber: {
    type: 'text',
    en: "What is the bank's complaint number?",
    hi: 'Bank ka complaint number bataiye.',
    hd: 'बैंक का कंप्लेंट नंबर बताइए।',
    help: {
      en: 'The reference number the bank gave you when you complained, often in the email or SMS reply.',
      hi: 'Complaint karne par bank ne jo reference number diya, aksar email ya SMS jawab mein hota hai.',
      hd: 'कंप्लेंट करने पर बैंक ने जो रेफ़रेंस नंबर दिया, अक्सर ईमेल या SMS जवाब में होता है।',
    },
  },
  bankReply: {
    type: 'choice',
    options: [
      { value: 'none', en: 'No reply', hi: 'Koi jawab nahi', hd: 'कोई जवाब नहीं' },
      { value: 'unsatisfactory', en: 'Replied, not resolved', hi: 'Jawab aaya, hal nahi hua', hd: 'जवाब आया, हल नहीं हुआ' },
      { value: 'resolved', en: 'Resolved', hi: 'Hal ho gaya', hd: 'हल हो गया' },
    ],
    en: 'Did the bank reply?',
    hi: 'Kya bank ne jawab diya?',
    hd: 'क्या बैंक ने जवाब दिया?',
    help: { en: 'Choose what happened after you complained.', hi: 'Complaint ke baad kya hua, woh chuniye.', hd: 'कंप्लेंट के बाद क्या हुआ, वह चुनिए।' },
  },
  issuer: {
    type: 'text',
    en: 'Which bank or card company?',
    hi: 'Kaunsa bank ya card company?',
    hd: 'कौन सा बैंक या कार्ड कंपनी?',
    help: { en: 'The name on your card, for example HDFC Bank or SBI Card.', hi: 'Card par jo naam likha hai, jaise HDFC Bank ya SBI Card.', hd: 'कार्ड पर जो नाम लिखा है, जैसे HDFC Bank या SBI Card।' },
  },
  cardLast4: {
    type: 'last4',
    en: 'Last 4 digits of the card (only 4).',
    hi: 'Card ke aakhri chaar ank bataiye, sirf chaar.',
    hd: 'कार्ड के आख़िरी चार अंक बताइए, सिर्फ़ चार।',
    help: {
      en: 'Only the last 4 digits printed on your card, like 3457. Never share the full card number.',
      hi: 'Card par chhape sirf aakhri 4 ank, jaise 3457. Poora card number kabhi mat bataiye.',
      hd: 'कार्ड पर छपे सिर्फ़ आख़िरी 4 अंक, जैसे 3457। पूरा कार्ड नंबर कभी मत बताइए।',
    },
  },
  paymentRef: {
    type: 'text',
    optional: true,
    en: 'What is the UPI reference number of the payment?',
    hi: 'Payment ka UPI reference number bataiye.',
    hd: 'पेमेंट का UPI रेफ़रेंस नंबर बताइए।',
    help: {
      en: 'A 12-digit number in your UPI app under the payment details (called UTR or reference). You can skip this.',
      hi: 'UPI app mein payment details mein 12 ank ka number (UTR ya reference). Ise chhod bhi sakte hain.',
      hd: 'UPI ऐप में पेमेंट डिटेल्स में 12 अंक का नंबर (UTR या रेफ़रेंस)। इसे छोड़ भी सकते हैं।',
    },
  },
  reliefSought: {
    type: 'text',
    en: 'What do you want the bank to do?',
    hi: 'Aap bank se kya chahte hain?',
    hd: 'आप बैंक से क्या चाहते हैं?',
    help: {
      en: 'Say what would fix it, for example "Return my 5,000 rupees" or "Remove the wrong charge".',
      hi: 'Bataiye kis cheez se hal hoga, jaise "Mere 5,000 rupaye wapas kijiye" ya "Galat charge hataiye".',
      hd: 'बताइए किस चीज़ से हल होगा, जैसे "मेरे 5,000 रुपये वापस कीजिए" या "ग़लत चार्ज हटाइए"।',
    },
  },
  // Failed UPI, card or ATM transaction. `match` lets a spoken answer pick an option.
  txnChannel: {
    type: 'choice',
    options: [
      { value: 'upi_transfer', match: 'upi|यूपीआई|kisi ko|person|friend|relative|bheje|bheja|transfer|भेजे|भेजा|ट्रांसफ़र', en: 'UPI: money sent to a person', hi: 'UPI: kisi ko paise bheje', hd: 'UPI: किसी को पैसे भेजे' },
      { value: 'upi_merchant', match: 'shop|dukaan|dukan|merchant|store|qr|scan|petrol|दुकान|मर्चेंट', en: 'UPI: payment to a shop', hi: 'UPI: dukaan ko payment', hd: 'UPI: दुकान को पेमेंट' },
      { value: 'atm', match: 'atm|एटीएम|cash|कैश|nikla|निकला', en: 'ATM: cash did not come out', hi: 'ATM: cash nahi nikla', hd: 'एटीएम: कैश नहीं निकला' },
      { value: 'card_pos', match: 'swipe|machine|pos|मशीन|स्वाइप', en: 'Card at a shop machine', hi: 'Dukaan ki machine par card', hd: 'दुकान की मशीन पर कार्ड' },
      { value: 'card_online', match: 'online|website|amazon|flipkart|ऑनलाइन|वेबसाइट', en: 'Card payment online', hi: 'Online card payment', hd: 'ऑनलाइन कार्ड पेमेंट' },
      { value: 'imps', match: 'imps|आईएमपीएस', en: 'IMPS transfer', hi: 'IMPS transfer', hd: 'IMPS ट्रांसफ़र' },
    ],
    // Spoken words are tried in this order: "ATM machine" is an ATM, and plain "UPI" is a transfer to a person.
    matchOrder: ['atm', 'imps', 'upi_merchant', 'card_pos', 'card_online', 'upi_transfer'],
    en: 'What kind of payment failed?',
    hi: 'Kis tarah ka payment fail hua?',
    hd: 'किस तरह का पेमेंट फ़ेल हुआ?',
    help: {
      en: 'RBI gives a different time limit for each: a UPI or IMPS transfer to a person must come back by the next day; an ATM, a shop payment or an online card payment within 5 days.',
      hi: 'RBI har ek ke liye alag samay deta hai: kisi ko UPI ya IMPS transfer agle din tak wapas aana chahiye; ATM, dukaan ka payment ya online card payment 5 din mein.',
      hd: 'RBI हर एक के लिए अलग समय देता है: किसी को UPI या IMPS ट्रांसफ़र अगले दिन तक वापस आना चाहिए; एटीएम, दुकान का पेमेंट या ऑनलाइन कार्ड पेमेंट 5 दिन में।',
    },
  },
  txnAmount: {
    type: 'money',
    en: 'How much money was debited (in rupees)?',
    hi: 'Kitne paise kate (rupaye mein)?',
    hd: 'कितने पैसे कटे (रुपये में)?',
    help: { en: 'The amount in the bank SMS or your UPI app, for example 5000.', hi: 'Bank SMS ya UPI app mein likhi rakam, jaise 5000.', hd: 'बैंक SMS या UPI ऐप में लिखी रक़म, जैसे 5000।' },
  },
  paymentDateTxn: {
    type: 'date',
    en: 'On what date did the money leave your account?',
    hi: 'Paise kis tareekh ko account se kate?',
    hd: 'पैसे किस तारीख़ को अकाउंट से कटे?',
    help: { en: 'The date in the bank SMS about the debit. RBI counts the time limit from this day.', hi: 'Paise katne wale bank SMS ki tareekh. RBI samay seema isi din se ginta hai.', hd: 'पैसे कटने वाले बैंक SMS की तारीख़। RBI समय सीमा इसी दिन से गिनता है।' },
  },
  moneyBack: {
    type: 'bool',
    en: 'Has the money come back to your account?',
    hi: 'Kya paise aapke account mein wapas aa gaye?',
    hd: 'क्या पैसे आपके अकाउंट में वापस आ गए?',
    help: { en: 'Check your bank SMS or passbook for a credit (reversal) of the same amount.', hi: 'Bank SMS ya passbook mein usi rakam ka credit (reversal) dekhiye.', hd: 'बैंक SMS या पासबुक में उसी रक़म का क्रेडिट (रिवर्सल) देखिए।' },
  },
  reversalDate: {
    type: 'date',
    en: 'On what date did it come back?',
    hi: 'Paise kis tareekh ko wapas aaye?',
    hd: 'पैसे किस तारीख़ को वापस आए?',
    help: { en: 'The date of the credit in your bank SMS or passbook.', hi: 'Bank SMS ya passbook mein credit ki tareekh.', hd: 'बैंक SMS या पासबुक में क्रेडिट की तारीख़।' },
  },
  paymentRefTxn: {
    type: 'text',
    optional: true,
    en: 'What is the transaction reference number (UTR or RRN)?',
    hi: 'Transaction ka reference number (UTR ya RRN) bataiye.',
    hd: 'ट्रांज़ैक्शन का रेफ़रेंस नंबर (UTR या RRN) बताइए।',
    help: {
      en: 'A 12-digit number in the bank SMS, the UPI app or the ATM slip. You can skip this.',
      hi: 'Bank SMS, UPI app ya ATM slip mein 12 ank ka number. Ise chhod bhi sakte hain.',
      hd: 'बैंक SMS, UPI ऐप या एटीएम स्लिप में 12 अंक का नंबर। इसे छोड़ भी सकते हैं।',
    },
  },
  name: {
    type: 'text',
    en: 'Your full name?',
    hi: 'Aapka poora naam?',
    hd: 'आपका पूरा नाम?',
    help: { en: 'Your name as the bank knows it, for the letter.', hi: 'Letter ke liye aapka naam, jaise bank mein hai.', hd: 'लेटर के लिए आपका नाम, जैसे बैंक में है।' },
  },
  mobile: {
    type: 'tel',
    en: 'Your mobile number?',
    hi: 'Aapka mobile number?',
    hd: 'आपका मोबाइल नंबर?',
    help: { en: 'The 10-digit mobile number registered with your bank.', hi: 'Bank mein registered 10 ank ka mobile number.', hd: 'बैंक में रजिस्टर्ड 10 अंक का मोबाइल नंबर।' },
  },
};

// Lines Arzi speaks that are not shown elsewhere. {placeholders} are filled by the screen.
export const SAY = {
  greet: UI.greet,
  confirm: {
    en: 'Your bill was due on {due}, you paid on {paid}, and a late fee of {fee} rupees was charged. Is that right?',
    hi: 'Aapka bill {due} ko due tha, aapne {paid} ko pay kiya, aur {fee} rupaye late fee lagi. Sahi hai?',
    hd: 'आपका बिल {due} को ड्यू था, आपने {paid} को पे किया, और {fee} रुपये लेट फ़ीस लगी। सही है?',
  },
  confirmTxn: {
    en: 'On {date}, {amount} rupees left your account and the payment failed. Is that right?',
    hi: '{date} ko aapke account se {amount} rupaye kate aur payment fail hua. Sahi hai?',
    hd: '{date} को आपके अकाउंट से {amount} रुपये कटे और पेमेंट फ़ेल हुआ। सही है?',
  },
  todayComplain: UI.todayComplainHead,
  todayWait: UI.todayWaitHead,
  omb: UI.ombLine,
  masked: {
    en: 'Never share an OTP, PIN or password. I have hidden it.',
    hi: 'OTP, PIN ya password kabhi kisi ko mat bataiye. Maine use chhupa diya hai.',
    hd: 'OTP, PIN या पासवर्ड कभी किसी को मत बताइए। मैंने उसे छुपा दिया है।',
  },
  notUnderstood: UI.notUnderstood,
  letterIntro: UI.letterIntro,
  letterIntroShort: UI.letterIntroShort,
  bankFirst: UI.bankFirstSay,
  speakingEnglish: UI.speakingEnglish,
  speakingHindi: UI.speakingHindi,
  switched: UI.switched,
  sendFirst: UI.sendFirst,
  // Story screen, after 10 s of silence: a short nudge, not the greeting again.
  storyNudge: {
    en: 'Tap the mic and tell me what happened, or type it below.',
    hi: 'Mic dabaa kar bataiye kya hua, ya neeche type kariye.',
    hd: 'माइक दबा कर बताइए क्या हुआ, या नीचे टाइप करिए।',
  },
};

// Microphone labels.
export const MIC = {
  tapToStop: { en: 'Listening… tap to stop', hi: 'Sun rahi hoon… rokne ke liye dabaiye', hd: 'सुन रही हूँ… रोकने के लिए दबाइए' },
  holdOrTap: { en: 'Hold to talk, or tap once', hi: 'Dabaa kar boliye, ya ek baar dabaiye', hd: 'दबा कर बोलिए, या एक बार दबाइए' },
  noSound: {
    en: "No sound reached the microphone. Check Chrome's mic (lock icon in the address bar) and your system input device.",
    hi: 'Mic tak koi awaaz nahi pahunchi. Chrome ka mic (address bar mein lock icon) aur computer ka input device check kariye.',
    hd: 'माइक तक कोई आवाज़ नहीं पहुँची। Chrome का माइक (एड्रेस बार में लॉक आइकन) और कंप्यूटर का इनपुट डिवाइस चेक करिए।',
  },
  denied: {
    en: 'Microphone permission denied. Allow it from the lock icon in the address bar.',
    hi: 'Mic ki permission nahi mili. Address bar ke lock icon se allow kariye.',
    hd: 'माइक की परमिशन नहीं मिली। एड्रेस बार के लॉक आइकन से अलाउ करिए।',
  },
  none: { en: 'No microphone found.', hi: 'Koi microphone nahi mila.', hd: 'कोई माइक्रोफ़ोन नहीं मिला।' },
  cantRecord: {
    en: 'This browser cannot record audio here (it needs https or localhost).',
    hi: 'Yeh browser yahan record nahi kar sakta (https ya localhost chahiye).',
    hd: 'यह ब्राउज़र यहाँ रिकॉर्ड नहीं कर सकता (https या localhost चाहिए)।',
  },
};

// Status pills on the rule check. For the fee rules the label is from the user's side.
export const PILLS = {
  default: {
    red: { en: 'Problem', hi: 'Dikkat', hd: 'दिक़्क़त' },
    amber: { en: 'To do', hi: 'Karna hai', hd: 'करना है' },
    green: { en: 'OK', hi: 'Theek', hd: 'ठीक' },
    grey: { en: 'Later', hi: 'Baad mein', hd: 'बाद में' },
  },
  lateFee: {
    red: { en: 'In your favour', hi: 'Aapke paksh mein', hd: 'आपके पक्ष में' },
    amber: { en: 'Need info', hi: 'Jaankari chahiye', hd: 'जानकारी चाहिए' },
    green: { en: "In the bank's favour", hi: 'Bank ke paksh mein', hd: 'बैंक के पक्ष में' },
    grey: { en: 'Later', hi: 'Baad mein', hd: 'बाद में' },
  },
  failedTxn: {
    red: { en: 'In your favour', hi: 'Aapke paksh mein', hd: 'आपके पक्ष में' },
    amber: { en: 'Not late yet', hi: 'Abhi late nahi', hd: 'अभी लेट नहीं' },
    green: { en: 'Returned in time', hi: 'Samay par wapas', hd: 'समय पर वापस' },
    grey: { en: 'Later', hi: 'Baad mein', hd: 'बाद में' },
  },
};
