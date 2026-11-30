// The demo case. "Today" is pinned so the demo, the video and the deck all show
// the same dates no matter when the app is opened.
export const DEMO_TODAY = '2026-11-30';

export const DEMO_STORY = {
  hi: 'Mera credit card bill 5 November ko due tha, maine 7 November ko UPI se poora pay kiya, phir bhi 1,300 rupaye late fee laga di, upar se GST bhi.',
  en: 'My credit card bill was due on 5 November. I paid it in full by UPI on 7 November, but they still charged a 1,300 rupee late fee, plus GST.',
  hd: 'मेरा क्रेडिट कार्ड बिल 5 नवंबर को ड्यू था, मैंने 7 नवंबर को UPI से पूरा पे किया, फिर भी 1,300 रुपये लेट फ़ीस लगा दी, ऊपर से GST भी।',
};

export const DEMO_FACTS = {
  product: 'credit_card',
  issuer: 'Demo Bank',
  cardLast4: '4821',
  billAmount: 18400,
  minDue: 920,
  paidAmount: 18400,
  paidInFull: true,
  dueDate: '2026-11-05',
  paymentDate: '2026-11-07',
  paymentMode: 'UPI',
  paymentRef: '', // asked in the "missing details" step
  lateFee: 1300,
  gst: 234,
  complainedToBank: null, // asked in the "missing details" step
  bankComplaintDate: '',
  bankComplaintNumber: '',
  bankReply: 'none',
  bankReplyDate: '',
  reliefSought: '',
  name: 'Ramesh Kumar',
  mobile: '9800000000',
  email: '',
  address: '',
  inCourt: false,
  courtOrPoliceOrder: false,
  outsidePurview: false,
};

// Answers the demo offers as one-tap suggestions in the missing-details step.
export const DEMO_ANSWERS = {
  complainedToBank: false,
  paymentRef: '633412987105',
  address: '14, Gandhi Nagar, Lucknow, Uttar Pradesh 226001',
  bankComplaintNumber: 'DB-CC-2611-48213',
};
