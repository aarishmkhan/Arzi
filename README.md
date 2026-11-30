# Arzi · अर्ज़ी

**Say your banking complaint in your own words and language. Arzi checks it against RBI's rules, tells you what to do today and by when, writes the letter, and has the Ombudsman complaint ready if the bank doesn't fix it.**

Built for *Build for Bharat* (Scaler × Wispr Flow), theme: public infrastructure and civic services.

> Procedural information, not legal advice. Arzi never asks for an OTP, PIN, password, CVV or full card number, and the user sends every letter themselves.

---

## Run it (one command, no keys needed)

```bash
git clone https://github.com/aarishmkhan/Arzi.git
cd Arzi
docker compose up --build
```

Open **http://localhost:3000** (Chrome recommended for Hindi speech).

- No `.env` file and no API keys are needed. The app starts and the **full demo works with no keys**.
- Tap **"Demo dekhiye" / "Try a demo"** to run the whole flow: confirm cards → missing details → rule check → today's step and timeline → letter (English + Hindi, read aloud) → **Simulate 31 days** → Ombudsman complaint with days left.
- Without a key, the mic shows *"key not set, use the demo or type instead"*. Typing a story still works: plain code pulls out the dates, amounts and payment mode.

### Optional: live voice and AI drafting

```bash
cp .env.example .env      # then put your key in OPENAI_API_KEY
docker compose up --build
```

| Variable | Default | Purpose |
|---|---|---|
| `OPENAI_API_KEY` | – | Enables both speech-to-text and the LLM |
| `STT_BASE_URL` / `STT_API_KEY` / `STT_MODEL` | OpenAI / same key / `gpt-transcribe` | Speech-to-text (`whisper-1` also works). Set to Groq (`https://api.groq.com/openai/v1`, `whisper-large-v3`) for a free swap |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | OpenAI / same key / `gpt-6-luna` | Any OpenAI-compatible chat model; settings are adapted automatically for reasoning and non-reasoning models |

| `TTS_MODEL` / `TTS_VOICE` / `TTS_ENABLED` | `gpt-4o-mini-tts` / `marin` / on | Arzi's spoken voice when a key is set. Without a key (or `TTS_ENABLED=false`) the free browser voice is used |

Keys stay on the server. The browser never sees them.

### Without Docker

```bash
npm install
npm run build
npm start          # http://localhost:3000
npm test           # rule, date, parser and masking tests
```

For development, run `npm start` and `npm run dev` together (Vite on :5173 proxies `/api` to :3000).

---

## How it works

```
 voice (hold-to-talk) ──► /api/transcribe ──► speech-to-text (language hint = toggle) ──► mask OTP/PIN/card no.
 or typed text                                                                   └► Devanagari → Roman (LLM)
        │
        ▼
 facts ◄── /api/extract (LLM → strict JSON, validated)   or   shared/parse.js (plain code, no key)
        │
        ▼  user confirms every amount, date and reference ("haan" or tap)
 shared/engine.js  ──  rules.json (dated RBI rules) ──► green / amber / red checklist with sources
        │                                              ──► deadlines (30 days, then 90 days)
        ▼                                              ──► today's step
 letters: shared/templates.js (always)  +  /api/draft (optional AI redraft, amounts verified)
        │
        ▼
 speech: OpenAI TTS via /api/speak when a key is set; otherwise free browser text-to-speech (hi-IN from Devanagari, en-IN)
```

**The LLM never decides a rule.** It only extracts facts, transliterates, and drafts. Rule checks and deadline maths are plain code in `shared/engine.js`, tested in `tests/`.

### The rulebook (`shared/rules.json`)

Each rule has an `id`, Hindi and English text, a source, `effective_from` and `effective_to`. The engine applies only the rules in force on the relevant date and shows the rest as "not applied".

| Rule | Source |
|---|---|
| Complain to the bank first; keep the complaint number and date | RBI Integrated Ombudsman Scheme 2026 (from 1 Jul 2026) |
| Ombudsman after 30 days with no reply, or after an unsatisfactory reply | IOS 2026 |
| File within 90 days of the bank's deadline or last reply, whichever is later | IOS 2026 (replaced the 2021 scheme's 1-year window, also encoded with its end date) |
| Required details: name, mobile, address, bank complaint no. and date, transaction details, documents, relief | IOS 2026 |
| Not maintainable: in court, bank acting on court/police orders, outside RBI's purview | IOS 2026 |
| Late fee only when past due for more than 3 days, only on the amount outstanding after the due date | RBI Card Directions 2025, para 23(5); re-issued from 1 Apr 2027 (amendment of 27 Apr 2026) |
| Minimum amount due definition | Card Directions 2025, para 5(17) |
| Issuer must respond within 30 days, then the Ombudsman | Card Directions 2025, para 85 |

Sources: [RBI Ombudsman FAQ](https://rbi.org.in/Scripts/FAQView.aspx?Id=153) · [RBI Card Directions 2025](https://rbi.org.in/ScriptS/BS_ViewMasDirections.aspx?id=13155)

### Demo case

A ₹18,400 card bill was due 5 Nov 2026 and paid in full by UPI on 7 Nov. A ₹1,300 late fee plus ₹234 GST was charged, and no complaint has been filed. The demo's "today" is pinned to **30 Nov 2026** so it always shows the same dates:

- Late fee: **red** (2 days past due; the rule needs more than 3)
- Bank first: **amber** → today's step is a complaint to the card issuer, not RBI
- Timeline: complaint 30 Nov 2026 → bank deadline 30 Dec → Ombudsman from 31 Dec → last day **30 Mar 2027**
- After *Simulate 31 days*: the Ombudsman draft, **89 days left**

### Safety

- OTPs, PINs, CVVs, passwords and full card numbers are masked on the server (every transcript) and in the browser (every typed field), never stored, and the user is warned.
- Cards are stored as the last 4 digits only.
- An AI draft containing a rupee amount the user didn't confirm is rejected, and the template letter is kept.
- Cases live only in the browser (localStorage). No login, no server database.
- A per-IP rate limit protects the API key on a public link.

## Project layout

```
server/     Express: serves the app, /api proxy (keys from env only), prompts
shared/     rules.json, engine.js, dates.js, parse.js, mask.js, templates.js, banks.json, demoCase.js
src/        React screens, hold-to-talk mic, browser speech, localStorage cases
tests/      node --test: dates, rules, deadlines, parser, masking
```

## Licence

MIT
