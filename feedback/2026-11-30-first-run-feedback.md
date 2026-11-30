# Arzi: first hands-on test feedback

**Date:** 30 November 2026
**Build tested:** commit `215777e`, run with `docker compose up --build` on macOS (Apple Silicon), Chrome, with an OpenAI key in `.env` (speech-to-text, LLM and OpenAI TTS all on)
**Tested by:** Kunaal (tester), with code review notes from Claude

## How to read this file

- **Part 1** is the short list of what to fix first.
- **Part 2** covers bugs. Each one lists what the tester saw, then the cause Claude found by reading the code (file and line), then a suggested fix. "Confirmed in code" means the code clearly produces the behaviour. "Likely" means it fits the code but hasn't been reproduced.
- **Part 3** covers design and product feedback: script consistency, voice-first behaviour, progress, navigation, editing letters, checking merit first.
- **Part 4** answers the tester's questions (where data is saved, card digits in letters, the late-fee rule).
- **Part 5** is the tester's raw spoken transcript, unedited. Go back to it if any summary here seems off.
- **Part 6** lists the screenshots, saved in `feedback/images/`.

Claude reviewed the code only. It did not click through the app itself, so it hasn't heard the voice output.

---

## Status: fixed on branch `fix/feedback-round-1` (30 Nov 2026)

Every item below was addressed in this branch. Tests went from 19 to 33 (`npm test`), and the build passes. Each flow was clicked through with no keys (demo, a typed English story, a typed Roman-Hindi story, and Devanagari mode), with no console errors.

| Item | What changed |
|---|---|
| B1 Hindi speech rejected | The filter no longer treats Devanagari as "no letters". Question screens now say "say it again or type" when a recording fails |
| B2 / D7 number answers and checks | One converter turns spoken numbers (English, Roman Hindi, Devanagari, "double five") into digits. The same checks run on typed, spoken and AI answers: card exactly 4 digits, mobile 10 digits starting 6–9, PIN required in the address, no future dates, a soft warning for UPI refs that aren't 12 digits. Errors are shown and spoken (`shared/numbers.js`) |
| B3 / D3 progress | 3 named stages (Your story → Rule check → What to do) plus "Question 2 / 5" with a mini bar on the question card |
| B4 "Aapne — bhara" | Separate message when no amount is known |
| B5 talking over the user | Speech stops on any typing or tap, and nothing is spoken while the mic is recording |
| B6 "1013" for ₹1,300 | Amounts are read aloud without grouping commas ("1300 रुपये") |
| B7 Ombudsman fields | Enter and a Save button, checks, a mic on each field, and help text for "what do you want" and the address |
| B8 / D1 one script per mode | Three modes: English, Hindi (Roman) and हिन्दी (Devanagari). Every string exists in all three, and both Hindi modes speak the Devanagari of exactly what's on screen. Rule messages, letters (a full Devanagari letter) and labels were aligned, and tests enforce it |
| D2 voice-first | Upcoming questions' audio is fetched early (no 1–2 s lag). Mic added to yes/no, choice, date and letter-change inputs. "Samajh nahi aaya" help on every question. A prompt offers to switch language when you speak the other one |
| D4 navigation | Every screen is a browser-history entry (Back works, plus a ← button). Reloading resumes the same complaint and screen, and a "Continue your last complaint?" card appears |
| D5 letters | Edit the letter yourself (kept until reset). "What should change?" by voice or text is sent to the AI with the existing amount check. A how-to-send card |
| D6 merit first | The engine is now organised by **complaint type**. Each type lists its deciding facts, which are asked first, then a verdict (in your favour / allowed / need info / no specific rule yet), then the identity and letter details. An allowed fee offers "stop here" or a polite **waiver request** letter (no Ombudsman threat). The late-fee pill now says whose favour it's in |
| Q1 saved complaints | Each saved complaint shows its status. Skipped questions don't count as unfinished. "Continue" reopens it on the screen you left |
| Q2 card digits | Letters say "Credit card ending: XXXX XXXX XXXX 3457" |
| Round-1 spec, step 8 and language switch | Saying "Koi jawab nahi aaya" / "no reply came" on the letter or waiting screen moves on (demo: simulates the 31 days). "Speak in English" / "Hindi mein boliye" switches the toggle. Both were in the Activity 2 spec but had only buttons |
| Also found while testing | Without a key, "1,300 late fee" (no ₹ or "rupaye") wasn't read as a fee. The non-late letter said "the same Directions" without naming them. Both fixed |

**Not verified here (needs a key and a mic):** live Hindi speech, the language-switch prompt, prefetch timing, and the AI rewrite with an instruction. **Not built yet:** complaint types other than the credit-card late fee (failed UPI refunds, unauthorised transactions and so on). The engine is ready for them, but each needs its RBI rules added and verified in `shared/rules.json`.

---

## Part 1: Fix these first

| # | Problem | Why first |
|---|---|---|
| 1 | **Hindi speech never works.** Every Hindi recording is thrown away as "unclear" (B1) | The app is meant to be Hindi and voice first, and this blocks it entirely |
| 2 | **Spoken number words get the user stuck.** "Three four five seven" is saved as nothing and the screen silently doesn't move (B2) | The tester thought the app had frozen |
| 3 | **No check of whether there's a real complaint before collecting details.** A justified late fee still leads to a complaint letter (D6) | Core product logic: Arzi can help someone file a complaint that has no basis |
| 4 | **The screen text and the spoken text say different things**, mixing English, Roman Hindi and Devanagari (D1) | Every screen feels inconsistent because of it |
| 5 | **The voice arrives late and talks over the user** (B5, D2) | Voice feels like an add-on rather than the main way to use the app |
| 6 | **Letters and Ombudsman answers can't be edited or corrected** (D5) | The user can't fix the output they're asked to send |

---

## Part 2: Bugs

### B1. Hindi speech is always rejected as "unclear" (confirmed in code)

**Seen:** In Hindi mode, Arzi keeps saying "आवाज़ साफ़ नहीं आई, दोबारा बोलेंगे?" after every attempt (3+ tries). On the question screens, speaking Hindi does nothing at all. English speech, such as the bank name, works.

**Cause:** `server/ai.js:150`, inside the hallucination filter `looksUnreliable()`:

```js
const HALLUCINATIONS = [ ..., /^\W*$/u ];
```

In JavaScript, `\w` only matches `A–Z a–z 0–9 _`, even with the `u` flag. A Devanagari transcript like `मेरा कार्ड का बिल` therefore counts as having no word characters at all. `/^\W*$/u` matches it, and `server/routes.js:62` returns `{ unclear: true }`. **Every all-Devanagari transcript gets thrown away.** That's exactly what happens when `language=hi` is sent to speech-to-text. English passes because Latin letters count as word characters.

**Fix:** use `/^[\p{P}\p{S}\s]*$/u` (only punctuation, symbols or spaces), or `!/[\p{L}\p{N}]/u.test(t)`. Add a test that `looksUnreliable('मेरा बिल 5 नवंबर को था')` returns `false`.

**Related, also confirmed:** on the question screens (`src/screens/ConfirmMissing.jsx:212`) the `<Mic>` has **no `onUnclear` handler**, so a rejected recording does nothing: no message, no voice, no prompt to type. That's why "this time it's not even saying dobara boliye."

### B2. Spoken number words leave the user stuck on the card-digits question (confirmed in code)

**Seen:** ![](images/01-card-last4-stuck.png)
The tester said the last 4 digits aloud, and the box filled with **"Three four five seven"**. Pressing **Save** did nothing. After a reload, it worked (presumably because the digits were typed that time).

**Cause:** the mic text goes straight into the box (`ConfirmMissing.jsx:212`). On Save, `sanitizeFacts()` runs `last4()` (`shared/mask.js:72`), which strips everything except digits. "Three four five seven" becomes `""`, so `cardLast4` stays empty and the same question shows again. No error is shown, so it looks frozen.

**Fix:**
- For number questions (card digits, mobile, PIN, complaint number, UPI ref), convert spoken numbers to digits: English "three four five seven", Hindi "teen chaar paanch saat" and "तीन चार पाँच सात", and mixed forms. A small word-to-digit map handles most cases, with the LLM as a fallback.
- If what was saved doesn't match what the question needs, show and say why ("Sirf 4 ank chahiye, jaise 3457").
- Read the number back for confirmation ("3-4-5-7, sahi hai?").

**Follow-up test (tester, same day):** the three number questions behave differently:

| Question | Spoken input shows up as | Accepted? | Problem |
|---|---|---|---|
| Bank complaint number | Words ("three four…") | Yes, saved as words | Saved in a form the bank can't use |
| Card last 4 digits | Words | No: stuck, as above | Typing allows max 4 characters, but the mic can fill any amount of text. **Only 2 typed digits were accepted** as "last 4 digits" |
| Mobile number | Digits | Yes | No length check |

**Claude, from the code:** there's **no phone-specific setting** that makes the mobile number come out as digits. All three questions use the same mic handler (`ConfirmMissing.jsx:212`), and the speech-to-text call isn't told which question is being asked. So the digits-vs-words difference is happening inside the speech-to-text model, not in Arzi's code. *Correction:* Claude first guessed this was because phone numbers are long, but the tester got digits after saying only 5–7 numbers on the mobile question, so length doesn't explain it. The exact cause is unknown. Either way, Arzi shouldn't depend on how the model chooses to format numbers. Checked in code:
- `last4("12")` returns `"12"` (`shared/mask.js:72`), so the browser saves 2 digits as the card's last 4. The server's own cleaner rejects anything that isn't exactly 4 (`server/routes.js`, `cleanFacts`), so the two sides disagree.
- The bank complaint number is a `text` question, so anything is saved as is.
- The `maxLength={4}` limit only applies to typing. Mic text is put into the box directly, so it can be longer.

**Fix (one shared approach for every number field):**
1. A single `normaliseNumber()` that turns spoken numbers (English, Roman Hindi, Devanagari; "double five", "triple zero") into digits, applied to every number question's mic text before it reaches the box.
2. Per-field rules checked on **every** path (typed, spoken, AI-extracted): card = exactly 4 digits, mobile = 10 digits (optional +91), PIN = 6 digits. The complaint number stays free text but has number words converted.
3. When a check fails, keep the user on the question, and **show and say** what's wrong ("Aapne 2 ank bataye, 4 chahiye", i.e. "you gave 2 digits, 4 are needed").

**Tester's broader point:** there are many places where simple rule-based checks would prevent bad input, and their absence makes the app feel like a broken first version. See D7.

### B3. Progress bar shows app stages, not questions (confirmed in code)

**Seen:** ![](images/02-rule-check-progress-bar.png) ![](images/03-timeline-all-bars-full.png)
The 7-part bar stayed at 3 filled while "Sawaal · 4 baaki" counted down. It jumped as the app moved between stages, and stayed full on the timeline and after "31 din aage".

**Cause:** `src/components/bits.jsx:60` draws 7 fixed segments from `STEP_INDEX` in `App.jsx:48`: story, confirm, missing, check, today, letter, omb. The whole question screen counts as step 3, however many questions it asks.

**Fix:** see D3.

### B4. "Aapne — bhara" shows a blank amount in the minimum-due rule (confirmed in code)

**Seen:** in the rule check screenshot: *"Aapne — bhara, jo minimum amount due se kam nahi hai…"*

**Cause:** the `minimumDue` message uses `{paid}` = `money(f.paidAmount)`. If the user answers "Yes" to "did you pay at least the minimum?" on the question screen, `paidInFull` becomes `true` but `paidAmount` stays `null`. The confirm-card path copies `billAmount` into it, but the question-screen path doesn't (`ConfirmMissing.jsx:159`). `money(null)` returns `—`.

**Fix:** use a different sentence when the amount isn't known ("Aapne kam se kam minimum due bhara…"), or ask for the amount.

### B5. Arzi keeps talking after the mic is pressed (likely)

**Seen:** the greeting ("Namaste, main Arzi hoon…") keeps playing after the mic is tapped.

**Likely cause:** `Mic.begin()` does call `stopSpeaking()`, but on the story screen there's also an 8-second "silence" timer (`StartStory.jsx:76`). It replays the greeting if the text box is still empty, and it doesn't check whether the mic is recording. A user who is mid-sentence still has an empty box, so the greeting starts again over them. The OpenAI voice is also fetched over the network, so speech that was requested just before the tap can start after it.

**Fix:** pause or cancel the silence timer while recording. Stop speech on *any* user action (typing, tapping a card, pressing the mic). Don't let late-arriving audio play once the user has acted.

### B6. Spoken amount was wrong: "1013 रुपये" instead of 1300 (likely)

**Seen:** the screen and the card both said ₹1,300, but the voice said 1013.

**Likely cause:** the confirm line (`ConfirmMissing.jsx:57`) inserts `toLocaleString('en-IN')`, which gives `1,300`, into a Devanagari sentence (`…और 1,300 रुपये लेट फ़ीस लगी`). The TTS model probably misreads the comma-grouped digits inside Hindi text.

**Fix:** speak amounts without the comma, or better, write them out in Hindi words (`तेरह सौ रुपये`) and dates as words. Add a check that compares the spoken amount with the confirmed fact.

### B7. Ombudsman answers only save when you click elsewhere (confirmed in code)

**Seen:** ![](images/04-ombudsman-form.png)
After typing "refund", pressing Enter did nothing. The letter only updated after clicking elsewhere on the page.

**Cause:** `src/screens/Letters.jsx:208` saves on `onBlur` only.

**Fix:** save on Enter too, add a visible Save button (as on the question screens), and add a mic to these fields (see D2).

### B8. The spoken retry message is shorter than the on-screen one (confirmed in code)

The screen says "Aawaz saaf nahi aayi, dobara bolenge? **Ya neeche type kariye.**" The voice only says "आवाज़ साफ़ नहीं आई, दोबारा बोलेंगे?" (`strings.js`, `SAY.notUnderstood` vs `UI.notUnderstood`). This is one example of D1.

---

## Part 3: Design and product feedback

### D1. Pick one script per mode and use it everywhere

**Tester:** Hindi mode shows Hindi in Roman script, but the voice reads Devanagari, and many labels are plain English. "Example story bhariye" is neither Hindi nor English. On screen it says "Complaint kis tareekh ko ki?" while the voice says "शिकायत किस तारीख़ को की?" It's confusing and looks like sloppy design.

**Claude:** agreed, and the code shows why it keeps happening. Screen text (`UI`, `QUESTIONS`) and spoken text (`SAY`, `hi_deva`) are **written separately**, so they drift apart. `languages.js` even declares Hindi as "Roman on screen, Devanagari for speech."

Suggestions:
- Offer **three display modes:** English, Hindi (Roman), Hindi (देवनागरी). The tester's proposal is right, and it's mostly a strings change.
- **Store each sentence once, in three renderings, and speak the same sentence that's on screen.** Hindi-Roman and Hindi-Devanagari should be the same words in a different script, not two translations. A test can check that every `hi` string has a matching `hi_deva`.
- Choose a vocabulary policy and apply it everywhere. For example, use common Hinglish banking words ("complaint", "due date", "late fee") in both scripts, rather than "complaint" on screen and "शिकायत" in speech.
- Clean up mixed labels: "Example story bhariye", "Save", "Demo dekhiye (bina key ke)", "File karne se pehle yeh bhariye", and so on.

### D2. Make it voice-first, not text with a voice on top

**Tester:** Right now it feels like a text app with voice added. The next screen loads, the tester reads it and starts answering, then 1–2 seconds later the voice reads the same text, which is redundant and irritating. Some screens (Ombudsman details, letter changes) have no voice input at all.

**Claude:** agreed. Specific changes:
- **Fix the voice delay.** Each line is generated by OpenAI TTS when the screen appears (`tts.js` `speakCloud`), which accounts for the 1–2 s gap. Prefetch the audio for the next question while the user answers the current one, or reveal the text in step with the audio (captions) so reading and listening aren't competing.
- **Take turns.** After Arzi asks a question, open the mic automatically, with a clear visual cue and an easy "type instead". Stop talking immediately when the user taps, types or speaks.
- **Speak less.** Voice the question, not the whole screen. Long content (rule checks, letters) should stay behind "🔊 Sun-iye", which the tester liked.
- **Put a mic on every input**, including address/PIN, "what do you want", and letter changes.
- **Detect the spoken language.** If someone speaks English in Hindi mode or the other way round, ask: "Aap English mein bol rahe hain, English mein chalein?" Today the toggle's language is forced on the speech-to-text call (`Mic.jsx` → `?lang=`), so a mismatch fails silently. The tester expected the app to prompt this, since users won't necessarily be tech-savvy.
- Add a voice-output on/off toggle as an accessibility option, but voice-first should be the default.

### D3. Replace the stage bar with something the user understands

**Tester:** The bar fills by internal stages, which tells the user nothing. They expected it to track questions ("5 of 7 answered"). It also stays full after the timeline and simulation, and if the user stops halfway (for example, they haven't contacted the bank yet), the unfilled bars look like something went wrong.

**Claude:** agreed. Options:
- During questions, show **question progress only**, either "Sawaal 3 / 7" or a mini-bar whose length is the actual number of remaining questions.
- Replace the 7 bars with **3 named stages the user cares about**: *Aapki baat → Niyam ki jaanch → Aaj kya karein*. Present the letter and Ombudsman as outcomes, not steps.
- Don't show a "complete" bar on screens that are really "come back in 28 days" waiting states.

### D4. Navigation and saving: Back doesn't work, and reloading starts over

**Tester:** You can't go back through screens, and reloading starts from scratch.

**Claude:** the current screen is only held in memory (`App.jsx` `useState('start')`). There's no URL per screen and no browser history, so the browser Back button leaves the app and a reload resets it (see Q1 for what *is* saved). Suggested fixes:
- Store the screen in the URL (`#/case/<id>/missing`) and push history entries, so Back works and a reload resumes the same case and screen.
- Add an in-app "← Peeche" button. The string `UI.back` already exists but isn't used.
- On reload with an unfinished case, show "Pichhli shikayat jaari rakhein?" (continue your last complaint?).

### D5. Letters and Ombudsman text should be editable, and the user should be able to say what's wrong

**Tester:** The letter can't be edited. "AI se dobara likhiye" rewrites it, but there's no way to say what to change, by voice or text. The same applies to the Ombudsman complaint. "Aap kya chahte hain" is unclear, and there's no way to say "I don't understand this question."

**Claude:** agreed.
- Make the letter body editable, and mark user edits so a redraft doesn't silently overwrite them.
- Add "Kya badalna hai?" (what should change?), by voice or text, and send it as an `instruction` field to `/api/draft`. The existing `amountsAreKnown()` guard stays, so the AI still can't invent amounts.
- Rewrite unclear prompts with an example: "Aap bank se kya chahte hain? Jaise: ₹1,300 late fee aur GST wapas." The LLM could help draft clearer questions, but the final wording should be fixed text that has been reviewed.
- Add a **"Samajh nahi aaya"** ("I don't understand") button and voice phrase on every question. It explains the question in simpler words, with an example.
- On the letter screen, say clearly **how and where to send it**: email or grievance portal or branch, the bank's grievance/nodal officer address if known, and what to attach. Put this in its own card above the letter body. Today it only says "Yeh letter aap khud bhejiye."

### D6. Check whether there's a valid complaint first, then ask for details

**Tester:** Arzi never actually decides whether there's a valid complaint until after collecting bank name, card digits and so on. In the tester's case (due on the 2nd, paid on the 7th, so 5 days late), the late fee is justified, yet the app went on to write a complaint. Due date, paid date and amount are enough to make an early call. If the user's story already gave that, don't ask again.

**Claude:** confirmed in code, and this is the biggest product gap.
- `missingForBank()` (`shared/engine.js:44`) asks *complainedToBank → issuer → cardLast4 → dates…*, so identity details come before the facts that decide the case.
- In `evaluate()`, `step` (the next action) never looks at the late-fee result. When the fee is justified (rule shows green), the step is still `complain` and a letter is generated (`engine.js:237`).
- The rule card shows **"THEEK"** (OK) in green when the fee is *allowed*. To the user, green "OK" sounds like good news for them, when it actually means "the bank is within its rights."

Suggested flow:
1. Story → pull out **due date, paid date, amount paid vs minimum, fee**.
2. **Early verdict:** "Lagta hai fee galat hai" (the fee looks wrong) / "Fee niyam ke hisaab se sahi lagti hai" (the fee looks correct under the rules) / "Aur jaankari chahiye" (need more info), with the reason in one sentence.
3. If the fee looks justified: explain why, then offer "Phir bhi bank se baat karni hai?" (still want to contact the bank?). That could be a goodwill-waiver request instead of a rules-based complaint.
4. Only after that, ask identity and letter details (bank, card digits, name, mobile, address). Skip anything already in the story.
5. Relabel the rule outcomes from the user's side: "Aapke paksh mein" (in your favour) / "Bank ke paksh mein" (in the bank's favour) / "Jaankari chahiye" (need info).

### D7. Basic input checks

**Tester:** You can type anything into mobile, PIN, etc. Known formats should be checked.

**Claude:** agreed. Today `mobile` only strips non-digits (`App.jsx:62`), and address/PIN has no check at all. Add:
- Mobile: 10 digits, optionally with +91.
- PIN: 6 digits, first digit 1–9, pulled out of the address and shown separately.
- Card: exactly 4 digits.
- UPI reference / UTR: 12 digits for UPI. NEFT UTRs are 16–22 alphanumeric, so make this check by payment mode and treat it as a soft warning.
- Bank complaint number: free text. Formats differ by bank, so don't enforce one.
- Dates: not in the future, and paid date not before the bill date.

Give each error both as text and as speech.

---

## Part 4: Tester's questions, answered

### Q1. Is anything saved? Is that part of the build?

Yes, but only in **this browser** (Chrome `localStorage`, key `arzi.cases.v1`; see `src/lib/storage.js`). Nothing is stored on the server or inside Docker, and there's no login. Details:
- **Each "Shuru karein" or demo run creates a new case** with a new id. Every change to that case (bank name, answers, simulation) updates the same saved entry. Up to 30 cases are kept.
- That's why **"Meri shikayatein" shows several entries:** each restart or reload followed by "Shuru karein" is a new case, and demo runs are saved too. Changing the bank name inside one case doesn't create a new entry.
- **What isn't saved:** which screen you were on. Opening a saved case jumps to the rule check or the Ombudsman screen (`App.jsx` `openCase`), not to where you left off.
- Clearing Chrome's site data, or using another browser or device, starts with an empty list.

**Suggestions:** don't save demo runs (or label them clearly), add a delete control to each entry, show the bank, the date and the current status on each case card, and save the current screen with the case.

### Q2. Should the letter identify the card by its last 4 digits only?

Yes. That's standard and correct for a complaint letter or email. Banks identify the account from your name, registered mobile number and the last 4 digits ("card ending 3457"), and a full card number should never go in an email. Arzi deliberately removes full card numbers (`shared/mask.js`). One wording tweak: write it as "Credit card ending **3457**" or "XXXX XXXX XXXX 3457", not just "Card: 3457". When filing on RBI CMS later, the portal's own form will ask for whatever account details it needs.

### Q3. Is it applying the late-fee rule correctly?

The rule calculation is correct. Due on the 2nd and paid on the 7th is 5 days late. RBI's rule allows a late fee only when payment is **more than 3 days** past due, and only on the amount still outstanding after the due date. So a fee is allowed here, and the rule card said so ("Aapka payment … din late tha, jo teen din se zyada hai, toh late fee lag sakti hai", i.e. "your payment was … days late, more than three, so a late fee can be charged").

**What's wrong is what the app does next.** It treats that result as just another green tick and still walks the user into a complaint (D6). In the tester's earlier run the screen said **4 days late**, which is also correctly "allowed".

---

## Part 5: Raw transcript (tester's own words, unedited)

> Make a .md file for feedback. I'll share that file with my collaborator as well. I'm using the app and I'm using that as feedback. First of all, since this is being used as a local app, and I can't really, go ahead or go back. Um, is it being saved somewhere, or is that not part of the build in itself? That is not coming under what the build is doing. Explain that. Second, I'll start with using it in the Hindi mode. So Hindi mode mein you have stuff written in Roman script, but in Hindi, so it's English, right? Um, Probably should give an option if you want Hindi in Roman script or Hindi in Devanagari script. I think that would be easy enough to be done. But yeah, let me try there. So there's a thing called Meri Shikayat hai. Click on that. Acha. Okay, so there is where the complaints are saved. But again, I can't go back. I go back. I can't like go through the screens, right? If I reload it, starts from scratch. That's one thing. But yeah, let me try with the शुरू करें button. Um, when I started trying to say something, it couldn't understand what I'm saying. But when it so it's obviously saying out loud whatever is on the screen, right? But it's not saying the whole thing. तो it's saying आवाज साफ नहीं आई दोबारा बोलेंगे, but not the ये नीचे टाइप करे या नीचे टाइप करे वाला part, which it should do as well. Constantly stuck on the screen where it is saying up it cannot hear me clearly, and that's why it's asking me to repeat. Tried it 3 times. I'll try it again. It's not working here. I don't know why. Let me try it on English now. Or rather, I'll go ahead with this only. I'll click example story. Um, and yeah, I'll go ahead with that. I think one thing overall that I think should be a feedback is let us make sure that the script is there. Then we have three versions of a script. One is English, one is Hindi and Roman script, and one is Hindi and Devanagari script, and that should be consistent. Like this is called example story. Bhariye is nonsensical, right? Either so is it hinglish? Is it Hindi? Is it English? It's confusing. It said 1013 रुपए fees लगी even though it is 1300. So it said 1013 even so it was 1300. It's 1300 in the card as well as in the text box. So why is it saying wrong? So the problem is ki it is. I think another problem is that it is not being consistent in terms of. So it is saying shikayat kis tarikh ko kari, probably because it is looking at the Devanagari there and then it's talking in Hindi. But on the screen it is written complaint kis tarikh ko kari. So I think it again goes back to the problem where we don't have a standard script. That is an issue. Second, we have to look at the order in which the app is sort of going about, because there's a lot of bugs in it, right? So it's like if I'm pressing something or if I'm using something, it is not recognizing whether whether a touch is happening or not. It is just containing on its script, which I think is a problem. And I'll try the English version as well, but on the Hindi version, it is not recognizing my voice input at all. It's not doing anything with it, so I can't test those features. I think it would be easier either if you give a voice toggle, but then it doesn't become a voice first app. Basically, uh, voice toggle means that you want it to say out loud everything it's doing. But if you wanting to make it a voice first app, then wouldn't it make more sense that, say, if it is talking out loud, if you're going on a new screen and it's saying it's asking a question, that the way that when it's asking this question, parallelly the text starts appearing on the screen, so that then you sort of you don't have what is happening here. I'll tell you the problem is that the next screen loads, I read the text very quickly and I start filling in the answer, and then maybe a second or 2 seconds later it starts saying out the text for the first time. So It becomes redundant and it becomes irritating actually hearing it say stuff. So I tried the voice input on the bank name screen, and I said the bank name, and I think it recognized clearly what I was saying. So probably it is having problem only when I'm talking in Hindi. Um, so I'll show the screen so that you understand where I am having an issue with. Uh, it should, when I say this out loud, it should come in digit form, right? At least for the number one. When you're specifically asking for numbers, we'll have to take a look at that because then the readability issue comes in. But I said this in English. Okay, let me try this in Hindi. It's not able to identify Hindi at all, and instead this time it's not even saying ki dobara boliye. It just doesn't show any sort of response at all. I'm pressing save, it's not going ahead. It's just stuck there. What the fuck? This the screenshot I've attached. Save, it's not going ahead. Let me reload the site. I'll start  again. Okay, so I reloaded and it's now going to the next screen. Curious to why, don't know why it was not working earlier. Wow. So one thing I've been noticing is if I'll use the picture I've added only as the base. So you can see there that there is it's written right towards the end, towards the top left, that sawal, which is question, and then four baki, which is basically four questions are left. Now here is the screen. Some questions later, and I've also added a broader screenshot now. As you can see, there is a bar up top which has 7 parts, and then these are filling. But these should be updated, right? These are not being updated. These are stuck right now here. So even if 2 questions are left, it should have 5 bars colored and 2 bars non-colored. But right now there are 3 bars colored and 4 bars non-colored. That's another bug. Okay, so either I was reading that wrong. It's more confusing. No, because I was assuming that these bars are reflect on the number of questions asked, but these are basically steps, which I think becomes confusing for a person, right, who's using this, because you would want steps to be shown when the person expects some sort of a response at the end of those steps. But if these are just normal stages in which the app is responding to you, now it's showing 4 green bars, and it's basically doing a check of all the rules that check of all the rules basis what I have said it, right? So so now it has moved forward. But do you get the problem? The problem is that that it should have shown that for the questions. It should have shown a bar, a mini bar, so that the person who's filling the questions knows that yes, I fill in that 5 questions, 6 questions I fill in, and then it will complete the whatever stage it is at, and that is visually also shown by the bars. Showing stages by the bars is just more confusing because the person doesn't know what stages they're coming to, right? What if they're not even finishing all of those stages? What if say somewhere in between the stages that okay, have you completed the card company, and I say no, so it will stop there. So but I will feel as a user that okay, why is that those stages not being filled? I think it's an erroneous design problem then, if you get what I'm talking about. One good thing is I recognize that the rules work, I think, because it recognizes that yes, my card is actually late, payment is actually late, so it like fees can be there. So I'll go to the next step, which is ask a kadam.  So here there is a A button for Sunye and Rukiye, right? As you can see in the image also, which is useful because I think it sort of gives an option whether you want to hear or read this or not. Uh, but somehow we will have to integrate this in a way wherein it doesn't get irritating listening to the voice, because right now it doesn't feel like a voice first app. It feels like a normal text based app, and the voice is just an overlay on top. It needs to be voice first, right? Which means the design also has to accommodate that. Now I've added the last screenshot, right? Now, technically, by the very logic that app is employing, all the stages have been complete, hence all the green bars have been filled at the top. Now, it is showing me what I have to do, what is the timeline, and now I'll press on the simulation thing. So now that's the issue, right? Now again, the bar is now still full only. I think that is the problem. The stages need not be shown as a colored bar because it doesn't tell you anything as a user. It just confuses you more, and it is not even consistent as a logic. Um, Here also, so there is this place wherein you have to add your pin code and what we want. And my issue is that there is no voice input here. I think we have not, the design problem is there, that this is not appearing to be a voice first app. Then it's appearing to be an app that has a voice app component to it. You can see there is like you are not like there is. I'll have to type it only. I'll have to type my pen and everything only. I can't do it. And say even if I type my pen, okay, and I don't know what आप क्या चाहते हैं, I don't know what that means. So I type my pen and it automatically fills that. That is nice. आप क्या चाहते हैं, I don't know what that means. That question isn't clear. It has to be more clearer, right? That is where an LLM can come in and maybe first maybe make the questions itself clearer in the first go, so that the person who's filling that can understand. But second, say if I don't understand the question, I have no way of letting the app know that so that it can help me out, right? That has to also be there. But okay, I say refund, right? I say refund, click enter. Now what? Okay, now so there is no enter procedure here. I click on I type my answer, and it is still there. Only when I click anywhere else on the screen does it absorb the answer, and now it automatically updates the proof that is there. Now I can change it to Hindi समझने के लिए भी as well, which is now it's showing Hindi in Roman script. Now I have an option of AI से दोबारा लिखिए, लिख रही हूँ. I would say that regenerated with AI still should be an option. Now it's taking some time. It has written. Issue is that there is no way for the person itself to sort of give an input of what they find problematic or what they want it to be changed. Let alone a voice input, there is not even a text input for that. So how will that person do that? I mean, I only have an option key. I can make the AI write it again. I can't even click on the text box itself to make an edit if I want. So it's very problematic. And then I can click on that link, that cms.rbi.org.in kholiye. Click on that and it opens up that. Okay. So like I said, on this page there is an issue. It doesn't take any input, so I can't tell it exactly what I wanted to change. And there's like no voice thingy here. I reload the app. I look at Shikayate and I see that there is, I think even the logic of Meri Shikayate is basically the place where my complaints are stored, that is not being consistent. Because I think I changed my bank's name a couple of times or something, or maybe it's just two different complaints. I'm not sure. I would want that logic to be checked once. How exactly is it saving different complaints? Now I will again open it. I'll reload the page and I'll open it in English now. And now I'll run it through on English. First, there has to be consistency between what is being said and what is being on the screen. If it's not there, it just looks like shoddy design. Second, it was saying like this intro that Namaste, I am RZ, tell me your bank or card problems, and I clicked on the mic button. Now it should stop right there, right? It should realize that the next step has started or something like that. Doesn't do that. It keeps talking on even while the mic is on. So the mic is not picking up what it is already saying, which is problematic. Like I said before, Hindi it doesn't recognize at all. I'll try, and well, that was one thing that we wanted to try, right? That if you say speak in a different language, then will it give you a toggle or a prompt to switch to that language? I can try it on the Hindi front. I'll try it there. Let me try it there first, actually. Hindi. It doesn't do any of that. I mean, it's still on the Hindi screen. It takes my text as English, but it doesn't do anything with that. It doesn't even given me an option to change. I can see the toggle up front, but I would want the system to prompt me, like, because it recognizes that I'm talking in a different language, and that is the point of the app. But like, you don't want, you're not assuming the customer to be very tech savvy as well. It would, that is the point of it being a voice first app, right? It prompts you to do stuff as well like this. Okay, here's the thing. So it picks up the date contextually because it knows what the date is, and it doesn't have any other info at all, right? It has shows the card. All of those infos are not there. Now, what it should do here is that it should not let me go to the next screen until I have added in my details. Correct. Also, I was thinking that shouldn't it like say if you are using the application itself, right? So I asked the question in the initial text box only when it said that okay, tell me your problem. I said my story. I said okay, this has happened. It should not have happened, right? Now I think I can understand as a system it would not be able to take in all of those like it would it's not like you're talking to a person and will start answering the question, but I'm saying that there is a minimum amount of information that it can take that probably will be due date paid on and whether for contextually from the answer it can understand whether a late charge bill was there or not, and it can give an answer, right? That basis the rules you have paid on time, so you should not be charged something, but we'll need more information to verify, and then it can ask for more verification. Because right now, say I genuinely I'm making a complaint out of something that is not a complaint. I basically I'm late and I'm being paid basically imagine a case wherein I am actually late in paying, and then the late charge fees is there, which is justified. There's nothing you can do about it. Now you won't be able to get to that part until you have added all the other information, which is not really relevant to get to this idea, right? You don't need the card last 4 digits or the bank name uh, to determine whether a late charge fee should be there or not. Do you understand? So the problem contextually can be solved earlier as well as by saying that okay, this is a relevant thing. Do you still want to send something, or do you still want to add a complaint or something? Can be an option to be given here. I hope this is all being clarified. So even the way I'm going to make a .md file for all the feedback, I want you as Claude to also engage with what I'm saying. You can open the site if you want on your own thing to verify what I'm saying. I've added pictures actually. Um, make a .md file for this. Also can add my also can at the bottom add my raw transcript of whatever I've said here and all the images as well. You can add it there, or at least add some reference to the images so that when I put it on the chat that has all the project context, it can understand a dot md file, whatever feedback is there, and if it is confused, it can look at my raw transcript to verify whatever I'm saying. But yeah, okay. So here on this page, I have not written anything. I just know that I have due date and paid on. I'll go and say yes or correct. Now it will ask me questions, and it will. I think nowhere is it actually checking whether there is a whether there is a basis or require basis for complaint or not, which I think it should do as an app that helps someone respond to their complaints. It should be there at the start only when it has a minimum information to determine whether a complaint is there or not. And if say it is there, then it can ask for more information that is relevant, right? So if I tell a story and it gets all of that context, well and fine. It can store that and then it will not need to ask the same questions again if the thing moves forward. But I'm seeing nowhere does it actually actually like make a decision or actually analyze whether the problem I'm saying is there or not. And yeah, so I'll go to the next step. I don't know whether it is actually taking the rule book seriously or not, because I made a case wherein I said that due date was second. I submitted. I paid on 7th. 5 days I will get a late fees, but it is not really addressing that. Also, there is, I think there is some sort of, you already know that mobile number has 10 digits, pin code has 6 digits. Maybe a bank complaint, it also has some sort of numbers around it. It can be there, right? I don't know if you're sure on this or not, but pin code and everything you're sure about. So it should have that basic checks as well. It's not there. I can write anything and everything I want. But yeah. Right. So since I selected here that I have not sent a complaint letter, so it actually gives me an option to shows me my complaint letter. And I think it should be more clearer. It should say this is something that needs to be emailed or needs to be sent myself physically. It should say that as well. If it is that, then it should show me in a different card that who am I to send it and how am I going to send it, and then it has all the body in it. If say that I have an issue that I am saying that okay again like the ombudsman complaint part as well. It is not giving me an option. It is not taking any input from me of what I have a issue with the whole letter as well, which it should, so that it can make any changes or not, because I cannot make directly changes here, so it is limiting there. Also it has yours faithfully name, mobile number, and then card, and it is card. It has only asked for last 4 digits. I mean, is this how a letter is to be sent? It's like only referring to a card by its last 4 digits, not its full card number. Just confirming that as a logic. But okay, I'll simulate 31 days. There's all those things. Yeah, I think I've tested everything that I could, and I've given a lot of feedback. Let's make that cases, and then we'll see whether it works or not. Yeah.


> **Raw transcript, follow-up (tester's words, unedited):**
>
> Okay, here's the interesting thing. So there are two places where it asks for numbers. Three actually, if you count the phone number at the end as well. But it asks for bank number, and then it asks for your last four digit of the card number, and it asks for phone number, right? So in each case, if you're using the voice input to say your number, then it is giving the output in numerical form only. So it's not showing in a digit form. But in the bank, I've not tried with phone number because I'll try it with that as well. But in bank number, if you say it with if you say if you say that if the number is written in spoken words, then also it accepts that as an input. It only gets stuck in the card, wherein it needs a number in the digital form and not in the spoken word form. That's only when it will go to the next row. And even there, the basic checks are not there. Now it's saying the last four digits of the card. I only had two digits, and yeah, let me go to the next step. It should not. It should those rule based checks should be there, right? Do you get what I'm saying? There are many places where rule based checks can be easily implemented, but they're not there, and hence it seems like a very broken first version app only.
>
> Okay, basis the safe stuck paragraph, which I've added as a quote as well. Tested a couple of more things here. So there is a possibility or a setting that there is in the phone number uh, bracket, wherein even if I'm using the voice input, the output itself is coming in the form of digits. It's not coming in form of spoken words. So we can do that, but we have not done it for the other two three places where numbers are being asked for. In the card, card, it asks for 4 digits. So there is there is a check where it will not accept more than 4 digits if it is typed, but it will accept multiple spoken word letters via input, which is problematic, which is avoidable as well, because phone number we are doing that, but it will take less digits as well. If I add only 2 digits, it will accept that as well, which is also problematic. Because you ask for 4 digits, if it's not 4 digits, then it's a problem, right? Uh,

---

## Part 6: Screenshots

All in `feedback/images/`:

| File | Shows | Related |
|---|---|---|
| `01-card-last4-stuck.png` | Card-digits question with "Three four five seven" in the box; Save does nothing | B2 |
| `02-rule-check-progress-bar.png` | Rule check screen ("Niyam ki jaanch"): 4 of 7 bars filled; late fee marked "THEEK" for a 4-day-late payment; "Aapne — bhara" blank amount | B3, B4, D6, Q3 |
| `03-timeline-all-bars-full.png` | "Bank ka intezaar kariye" (wait for the bank): 28 days, timeline, all 7 bars full before simulating | B3, D3 |
| `04-ombudsman-form.png` | Ombudsman screen: address/PIN and "Aap kya chahte hain" (what do you want) fields, typing only, no mic; letter tabs; Copy/Share | B7, D2, D5 |
