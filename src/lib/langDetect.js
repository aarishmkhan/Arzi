// Rough guess of the language someone spoke, from the transcript, so Arzi can
// offer to switch modes. Returns 'en', 'hi' or null (not sure).
// Hindi may come back in Devanagari or in Roman script, so both are checked.

const EN = new Set('the my i was is am are and but they them it of to have has had did me we a an were been with for this that not paid charged still their your what when on my'.split(' '));
const HI = new Set('mera meri mere maine mujhe hai hain tha thi the ko ka ki ke se mein me nahi kyun kya aur bhi phir lekin toh koi kiya kar diya liya gaya raha rahi hoon hu'.split(' '));

export function detectSpokenLanguage(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  const deva = (t.match(/[ऀ-ॿ]/g) || []).length;
  const latin = (t.match(/[A-Za-z]/g) || []).length;
  if (deva > latin) return 'hi';
  const words = t.toLowerCase().match(/[a-z]+/g) || [];
  if (words.length < 3) return null;
  let en = 0;
  let hi = 0;
  for (const w of words) {
    if (EN.has(w)) en++;
    if (HI.has(w)) hi++;
  }
  if (en >= 2 && en > hi * 2) return 'en';
  if (hi >= 2 && hi > en) return 'hi';
  return null;
}
