# Arzi · अर्ज़ी

**Say your banking complaint in your own words: Hindi, English or Hinglish. Arzi checks it against dated RBI rules, tells you whether the rules are on your side, what to do today and by when, writes the letter, and has the RBI Ombudsman complaint ready if the bank doesn't fix it.**

Built for *India Runs on Voice* (Scaler × Wispr Flow).

**Try it live: [arzi-one.vercel.app](https://arzi-one.vercel.app)**. It works on a phone too.

> Procedural information, not legal advice. Arzi never asks for an OTP, PIN, password, CVV or full card number, and the user sends every letter themselves.

---

## Who it's for, and why voice

**The user:** a bank or card customer in India who was charged a fee they shouldn't have been, or whose money was debited in a failed UPI, card or ATM transaction. They can explain what happened out loud in Hindi or Hinglish. Writing a formal English complaint that quotes the right RBI rule is much harder.

**The pain point:** RBI's rules are on the customer's side more often than people know. But the rules are dated, written in English, and come with a process:
- complain to the bank first, or RBI closes the case;
- give the bank 30 days;
- then go to the RBI Ombudsman, but within 90 days.

People give up, skip a step, or miss the window.

**Why voice wins:** telling the story is the natural part. Arzi does the rest:
- turns the story into facts and asks "Sahi hai?";
- gives the verdict out loud, with the RBI rule behind it;
- reads the letter back in Hindi.

There's no form to understand first. Everything shown also works by typing.

---

## Try it

### Live, with voice: [arzi-one.vercel.app](https://arzi-one.vercel.app)

Open it on a phone (Safari or Chrome) or a laptop, allow the microphone, tap the big mic and tell your problem in Hindi, English or Hinglish. For example: *"Mera credit card bill 5 November ko due tha, maine 7 November ko UPI se poora pay kiya, phir bhi 1300 rupaye late fee laga di."*

- The live site has its keys set: OpenAI speech-to-text (Groq as the backup), the AI and the cloud voice.
- From there you can talk your way through: "haan" on the confirm screen and the verdict, answer the questions aloud, then "letter padho" and "Gmail kholo" on the letter (see [Voice-first](#voice-first)).
- With working keys the start screen is just the mic. "Try a demo" appears only if the connection check finds a problem. For the scripted demo, run it locally without keys (below).
- The live site is deployed from `main` by Vercel. A headset mic helps in a noisy room.

### Locally in 60 seconds (no keys needed)

```bash
git clone https://github.com/aarishmkhan/Arzi.git
cd Arzi
docker compose up --build
```

Open **http://localhost:3000** (Chrome recommended). No `.env` file and no API keys are needed.

- **Demo dekhiye / Try a demo** (on the start screen when there is no speech key, or when the connection check finds a problem; with working keys the start screen is just the mic) runs a credit-card late-fee case end to end:
  1. confirm the facts;
  2. verdict **green, "In your favour"**, citing RBI's rule;
  3. two questions;
  4. today's step and timeline;
  5. the letter in English and Hindi, read aloud;
  6. **Simulate 31 days**;
  7. the Ombudsman complaint with **89 days left**.
- **Second rulebook:** tap **Start** and type *"Maine 2 December ko PhonePe se bhai ko 5,000 rupaye bheje, kat gaye par nahi mile, wapas nahi aaye"*. The money should have come back by the next day, so the verdict is green, "In your favour", with the ₹100-a-day compensation worked out.
- **🔍 How Arzi decided**, under every verdict, shows the facts, the dated rule, the arithmetic, and which steps were AI and which were Arzi's code.

---

## What Arzi does

Three stages: **Your story → Rule check → What to do.**

1. **Your story.** Speak or type. A spoken story is sent by itself after a 3-second countdown, which you can cancel. Arzi shows the facts as cards and asks "Is this right?" aloud. Answer "haan", or correct it by voice ("nahi, 3 December ko") or by tapping a card.
2. **Rule check, merit first.** Arzi asks only the facts that decide the case, then gives the verdict before any personal details:
   - **In your favour**: the rules say the bank shouldn't have done this;
   - **Allowed**: you can stop here, or send a polite waiver request;
   - **Not late yet**: here is the date the bank has until.
   
   A problem with no rulebook gets no invented verdict, only the correct process.
3. **What to do.**
   - **Today's step**, and a timeline: bank complaint, then 30 days, then the Ombudsman window.
   - **Calendar reminders** (.ics) for the deadlines.
   - **The letter** in English to send, with a Hindi version to read and hear. You can edit it by hand or say what to change ("Kya badalna hai?").
   - **A "how to send" card** listing the documents that fit this complaint.
   - **The Ombudsman complaint**, laid out like RBI's CMS form, when the bank's 30 days run out.

Cases are saved only in the browser (up to 30). The start screen offers "Continue your last complaint?" with the days left. Browser Back works, and a reload resumes where you were.

---

## What is Arzi's own code, and what is an API

The AI is used for three jobs: **speech to text, pulling facts out of a story, and optional letter redrafts.** It never decides a rule. Everything else is plain, tested code.

| Step | API | Arzi's own code |
|---|---|---|
| Hearing you | OpenAI `gpt-transcribe`, with Groq `whisper-large-v3` as backup | <ul><li>Tap-to-talk that stops when you stop, measured against the room's noise; or hold-to-talk</li><li>Masking OTPs, PINs, CVVs and card numbers</li><li>Rejecting junk transcripts</li><li>Noticing when you speak the other language</li><li>Spoken numbers, amounts and dates turned into digits (`shared/numbers.js`)</li><li>Field checks: card 4 digits, mobile 10 starting 6–9, PIN code 6, no future dates</li></ul> |
| Understanding the story | LLM, returning strict JSON that is then validated | <ul><li>A no-key story reader for Hinglish, English and Devanagari (`shared/parse.js`)</li><li>Bank-name matching that asks back on sound-alikes (HDFC / IDFC)</li><li>One spoken sentence split into address, request, mobile and name (`shared/route.js`)</li><li>Voice commands</li></ul> |
| Deciding | none | <ul><li>`shared/engine.js` with the dated rulebook `shared/rules.json`</li><li>Which rule is in force on which date</li><li>The verdict</li><li>Deadlines (30 days, then 90)</li><li>Days late; ₹100-a-day compensation</li><li>Today's step</li></ul> |
| The letter | Optional AI redraft | <ul><li>Template letters in English, Roman Hindi and Devanagari (`shared/templates.js`)</li><li>The redraft check (`shared/draftCheck.js`): rejects any amount, date, reference or card number you didn't confirm, and keeps the template</li></ul> |
| Speaking | OpenAI `gpt-4o-mini-tts` | <ul><li>Browser voice as fallback</li><li>One clip per line at a steady pace, with the sentence highlighted</li><li>Next screen fetched ahead</li><li>Silent while it listens; stops on any tap</li></ul> |
| Reminders | none | The `.ics` calendar file (`shared/reminders.js`), made in the browser |

### Fallbacks

| If this fails… | …Arzi does this |
|---|---|
| No API keys at all | <ul><li>The demo works</li><li>Typed stories are read by plain code</li><li>Template letters</li><li>The browser voice</li></ul> |
| OpenAI speech-to-text is slow or down | <ul><li>The same recording goes to **Groq**: OpenAI gets 9 s, Groq 10 s</li><li>For the next 2 minutes Groq goes first</li></ul> |
| Both speech-to-text providers fail | A clear message in the chosen display mode, with the typing box ready |
| The LLM is slow or down | The no-key reader fills the fact cards, and a banner asks you to check them |
| An AI redraft adds a detail you didn't confirm | The redraft is rejected, the message names the detail, and your letter is unchanged |
| OpenAI's voice is slow or down | The browser voice takes over, and the cloud voice rests for 2 minutes |
| Slow hall Wi-Fi | <ul><li>Every call has a time limit, and the browser waits a little longer than the server</li><li>The start screen shows a connection check before anyone speaks</li></ul> |

---

## Voice-first

You can talk your way through every screen. Every button still works, and with no key the screens are exactly as before.

- **A mic on every screen.** The verdict, rule check and Today screens have one too. Arzi ends each screen by saying what you can reply ("Complaint aage badhaayein? 'Haan' boliye."). The same words are shown as chips under the mic ("Boliye: haan · dobara · peeche").
- **Go back and change an answer.** "Previous question" (or *peeche*) steps back through the questions, and "Your answers" (on the questions, under the verdict and on the rule check) reopens any of them with the earlier answer filled in. If the changed answer decides the verdict, the verdict is worked out again and shown again.
- **Answers save themselves.** A spoken answer to a question is saved without a Save tap, and the next question follows. "You said: …" under the mic shows the exact words Arzi heard.
- **When Arzi doesn't understand**, it gets more helpful each time:
  - first miss: "say it again, a little shorter";
  - second miss: "tap a button or type it";
  - silence: "I didn't hear anything".

  On the confirm screen, a bare "nahi" gets "Kya badalna hai?" in reply.
- **Commands** (`src/lib/voiceCommands.js`, plain code). A command must be the whole phrase, so an answer that merely contains the word is never taken as one. They work in English, Roman Hindi and Devanagari:

  | Say | What happens |
  |---|---|
  | *aage / next* | the screen's main step |
  | *peeche / go back* | the previous screen |
  | *dobara boliye / repeat* | Arzi says its last line again |
  | *ruko / stop* | Arzi stops talking |
  | *samjhaiye / explain* | the question explained |
  | *pata nahi / skip* | skip an optional question (or explain a required one) |
  | *letter dikhao / letter padho* | show / read the letter |
  | *Gmail kholo* | Gmail opens with the letter (or Arzi asks for a tap, if the browser blocks it) |
  | *copy karo* | the letter is copied |
  | *maine bhej diya* | the letter is marked as sent |
  | *koi jawab nahi aaya* | the bank didn't reply: on to the Ombudsman step |
  | *speak in English / Hindi mein boliye* | switch the language |
- **Three display modes:** English, Hindi in Roman script, and हिन्दी in Devanagari. Both Hindi modes use the same words, and Arzi speaks exactly what is on the screen.

---

## The rulebooks (`shared/rules.json`)

Each rule has an `id`, text in English, Roman Hindi and Devanagari, a source and paragraph, and `effective_from` / `effective_to` dates. The engine applies only the rules in force on the relevant date. **Rules are added only from text checked against RBI's own documents.**

**1. Credit-card late fee**

| Rule | Source |
|---|---|
| A late fee only when more than 3 days past due, and only on the amount outstanding after the due date | RBI Card Directions 2025, para 23(5); re-issued from 1 Apr 2027 |
| Minimum amount due | Card Directions 2025, para 5(17) |
| The issuer must respond within 30 days | Card Directions 2025, para 85 |

**2. Failed transactions:** RBI circular DPSS.CO.PD No.629/02.01.014/2019-20, 20 Sep 2019, in force from 15 Oct 2019 ([RBI page](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11693)). The bank must pay the compensation without being asked (para 5).

| Annex row | Payment | Money back by | If late |
|---|---|---|---|
| 4(a) | UPI transfer to a person | T + 1 day | ₹100 a day |
| 4(b) | UPI payment to a shop | T + 5 days | ₹100 a day |
| 1(a) | ATM, cash not given | T + 5 days | ₹100 a day |
| 2(b) | Card at a shop's machine | T + 5 days | ₹100 a day |
| 2(c) | Card online | T + 5 days | ₹100 a day |
| 3(a) | IMPS transfer | T + 1 day | ₹100 a day |

**3. The complaint process (every complaint):** RBI Integrated Ombudsman Scheme 2026, from 1 Jul 2026.

| Rule | Source |
|---|---|
| Complain to the bank first and keep the complaint number and date | IOS 2026 |
| Go to the Ombudsman after 30 days with no reply, or after an unsatisfactory reply | IOS 2026 |
| File within 90 days of the bank's deadline or last reply | IOS 2026. The 2021 scheme's 1-year window is also encoded, with its end date |
| Required details; when a complaint can't be taken | IOS 2026 |

Sources: [RBI Ombudsman FAQ](https://rbi.org.in/Scripts/FAQView.aspx?Id=153) · [RBI Card Directions 2025](https://rbi.org.in/ScriptS/BS_ViewMasDirections.aspx?id=13155) · [Failed-transaction circular](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11693)

### Demo case

The facts:
- A ₹18,400 card bill was due on 5 Nov 2026, and was paid in full by UPI on 7 Nov.
- A ₹1,300 late fee plus ₹234 GST was charged.
- No complaint has been made to the bank yet.

The demo's "today" is pinned to **30 Nov 2026**, so it always shows the same dates:
- **Late fee:** green, "In your favour". The payment was 2 days past due, and the rule needs more than 3.
- **Today's step:** complain to the card issuer, not RBI.
- **Timeline:** complaint on 30 Nov 2026 → the bank's deadline, 30 Dec → the Ombudsman from 31 Dec → last day **30 Mar 2027**.
- **After "Simulate 31 days":** the Ombudsman draft, with **89 days left**.

---

## Since Round 2

The Round 2 submission is tagged `round2-submission`. See everything since with `git diff round2-submission..main`.

| PR | What changed |
|---|---|
| #3 | **Reliability.** <ul><li>A time limit on every AI call, with clear fallbacks in all three display modes</li><li>Arzi stays silent while your speech is processed</li><li>A connection check on the start screen</li><li>"Arzi doesn't save your recording", made true in code</li></ul> |
| #4 | **Fast path to the verdict.** <ul><li>The spoken story is sent by itself</li><li>"Is this right?" comes first on the confirm screen</li><li>The verdict cites the RBI rule</li></ul> |
| #5 | **Fixes from owner testing.** <ul><li>The question is asked aloud</li><li>Steady voice pace</li><li>One greeting</li><li>Documents that fit each complaint</li></ul> |
| #6 | **The AI redraft check** now covers dates, reference numbers and the card's last 4 digits, as well as amounts |
| #7 | **Days-left countdown** on case cards, plus **calendar reminders** for both deadlines |
| #8 | **Second rulebook: failed UPI, card, ATM and IMPS transactions**, with compensation worked out in code |
| #9 | **"How Arzi decided"**: the facts, the dated rule, the arithmetic, and AI vs Arzi's code |
| #10 | **Groq speech-to-text backup** when OpenAI fails or is slow |
| #12 | **Streamlined UI**: one line through the stages, a big mic, a full-width verdict, line icons, bundled fonts |
| #13 | **Hosting on Vercel**, so the mic works on a phone over HTTPS |
| #14 | **Email the letter through Gmail** (the app on a phone, the website on a computer) to the bank's complaint address. The address is copied from the bank's own website (`shared/contacts.json`, with the source page and the date checked) for HDFC, ICICI, SBI Card and Kotak; Axis gets a link to its complaint form. For other banks the user types the address. The Ombudsman screen shows RBI's CRPC postal address |
| #15 | **No full stop** at the end of spoken names and bank names |
| #16 | **Talk your way through every screen**: a mic and a spoken next step on every screen, voice commands, spoken answers save themselves, a re-ask ladder; go back and change any earlier answer |

---

## Configuration (optional: live voice and AI)

```bash
cp .env.example .env      # then add OPENAI_API_KEY, and GROQ_API_KEY for the backup
docker compose up --build
```

| Variable | Default | Purpose |
|---|---|---|
| `OPENAI_API_KEY` | – | Turns on speech-to-text, the LLM and Arzi's voice |
| `GROQ_API_KEY` | – | Backup speech-to-text (Groq `whisper-large-v3`). On its own, it also turns the mic on |
| `STT_BASE_URL` / `STT_API_KEY` / `STT_MODEL` | OpenAI / same key / `gpt-transcribe` | The main speech-to-text |
| `STT_BACKUP_BASE_URL` / `STT_BACKUP_API_KEY` / `STT_BACKUP_MODEL` | Groq / `GROQ_API_KEY` / `whisper-large-v3` | Overrides for the backup |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | OpenAI / same key / `gpt-6-luna` | Any OpenAI-compatible chat model. Settings adapt to reasoning and non-reasoning models |
| `TTS_MODEL` / `TTS_VOICE` / `TTS_ENABLED` | `gpt-4o-mini-tts` / `marin` / on | Arzi's voice. Without a key, or with `TTS_ENABLED=false`, the browser voice is used |

Keys stay on the server. The browser never sees them.

### Without Docker

```bash
npm install
npm run build
npm start          # http://localhost:3000
npm test           # 128 tests: rules, dates, both rulebooks, parser, masking, fallbacks, voice, letters
```

For development, run `npm start` and `npm run dev` together. Vite on :5173 passes `/api` to :3000.

### Hosting on Vercel (to use it on a phone)

The live copy is at **[arzi-one.vercel.app](https://arzi-one.vercel.app)**, deployed from `main`. Phones only allow the mic on an HTTPS page, and Vercel provides one. Import this repo at vercel.com/new and keep the settings `vercel.json` gives. Vercel serves `dist/` from its CDN and runs every `/api/*` route through `api/index.js`, the same Express app Docker runs. Under Settings → Environment Variables, add `NODEJS_HELPERS` = `0` and whichever keys you want (`OPENAI_API_KEY`, `GROQ_API_KEY`, …). Then redeploy. With no keys, the demo and typing still work.

---

## Safety and privacy

- OTPs, PINs, CVVs, passwords and full card numbers are masked on the server (every transcript) and in the browser (every typed field). They are never stored, and the user is warned.
- Cards are kept as the last 4 digits only. "PIN code" in an address is allowed.
- Recordings are used only for speech-to-text. They are never written to disk or kept.
- An AI redraft with any amount, date, reference or card number the user didn't confirm is rejected, and the template letter stays.
- Cases live only in the browser (localStorage). There's no login and no server database. Calendar files are made in the browser.
- A per-IP rate limit protects the API keys on a public link.

## Project layout

```
server/            Express: serves the app; /api routes (keys from env only); prompts; speech-to-text backup
shared/            Plain code, used by both the server and the browser:
                   rules.json, engine.js, dates.js, parse.js, numbers.js, route.js,
                   mask.js, templates.js, draftCheck.js, reminders.js, banks.json, demoCase.js,
                   contacts.json + contacts.js (verified complaint addresses, with sources)
src/               React screens, the mic, voice (cloud and browser), "How Arzi decided" (lib/trace.js), localStorage cases
tests/             node --test
```

## Licence

MIT
