# Arzi: round-2 test feedback (in progress)

**Started:** 30 November 2026, after the round-1 fixes (branch `fix/feedback-round-1`)
**Tested by:** Kunaal (tester), with code review and logged test runs by Claude
**Status:** round-2 fixes built and tested end to end in all three modes (see **Part 0**). Still open: **R2-3** (needs details from the tester) and **V2** (decision pending).

## How to read this file

- **Part 0** shows the end-to-end test results after the round-2 fixes, and how they were run.
- **Part 1** is what was fixed straight away because it blocked testing.
- **Part 2** lists new bugs found in this round: what the tester saw, what Claude found, and the suggested fix.
- **Part 3** covers round-1 points that are **not fully done yet**, mainly how a voice-first app should behave. These need a decision before building, so options and a recommendation are given.
- **Part 4** is the tester's raw words, unedited. Check it whenever a summary here seems off.

**How the voice was checked.** Claude can't hear audio. Every spoken line goes through one function (`speak()` in `src/lib/tts.js`), so Claude ran the app in a browser with a fake microphone, a fake speech-to-text that returns Hindi, and a log of every line Arzi tried to say, with timestamps. Those logs are quoted below.

---

## Part 0: End-to-end test results (after the round-2 fixes)

**How:** the app ran with keys reported as set but every outside service faked, in a browser with:
- a fake microphone (sound on, then silence, so the auto-stop is exercised);
- a fake speech-to-text that returns the answer for the question on screen;
- a fake AI letter redraft;
- a recorder that logs every sentence Arzi speaks, what is highlighted on screen at that moment, and anything spoken while the mic is recording.

Every step was done **by voice**, including the numbers ("teen chaar paanch saat", "छह तीन तीन चार…").

| Flow | English | Hindi (Roman) | हिन्दी (Devanagari) |
|---|---|---|---|
| Spoken story → box | ✅ | ✅ | ✅ |
| Confirm summary shown and spoken; spoken "yes" confirms | ✅ | ✅ | ✅ (failed first; fixed, see R2-7) |
| Verdict "fee looks wrong" before identity questions | ✅ | ✅ | ✅ |
| 2-digit card answer rejected with a spoken reason | ✅ | ✅ | ✅ |
| Every question answered by voice; correct values saved (card 3457, mobile 9876543210, UPI 633412987105) | ✅ | ✅ | ✅ |
| One mic on the letter screen; change request goes into the box; AI rewrite uses it | ✅ | ✅ | ✅ |
| Spoken "no reply" → Ombudsman step | ✅ | ✅ | ✅ |
| One sentence fills the Ombudsman details | ✅ | ✅ | ✅ |
| Read aloud | ✅ | ✅ | ✅ |
| Sentences highlighted while spoken | 29/29 | 27/27 | 27/27 |
| Anything spoken while the mic was recording | none | none | none |

Side flows (all ✅):
- an allowed fee → "Stop here";
- a bank-account complaint: no card questions, bank wording, one sentence fills **both** address and request;
- "speak in English" switches mode and isn't added to the story;
- English spoken in Hindi mode → switch prompt;
- the Back button;
- a name in Devanagari mode is recorded in Roman letters.

Unit tests: **42 pass** (19 before round 1). **Not covered** by these runs: real OpenAI audio and timing, a real microphone in a noisy room, and the real AI's extraction and redraft. Those need the key and a quick try by the tester.

---

## Part 0b: Independent red-team review (before pushing)

A separate reviewer (another Claude agent, read-only) checked the code, flows, safety, judging risks and design. Claude reproduced each "must fix" before changing anything.

**Fixed now (all with tests; 42 tests pass):**
- **"PIN code 226001" was masked as a secret PIN.** Even "shopp**in**g of 5000" was masked. An address with a PIN code could never be saved by voice. Now keywords match whole words only, and "PIN code" / "pincode" / "पिन कोड" are treated as an address. Real PINs, OTPs and UPI PINs are still masked (`shared/mask.js`).
- **Spoken commands swallowed whole stories.** "Customer care Hindi mein baat nahi karte, late fee 1300…" switched the language and dropped the story. Now only a short phrase (6 words or fewer) counts as a command.
- **"No reply" on a real case jumped 31 days without saying so.** The tester wants the simulation kept on real cases for the demo video, so both the button and the spoken "Koi jawab nahi aaya" still simulate. The "Simulated date" banner always shows when dates were moved forward. (For a real launch: send the letter first, then count real days.)
- **Local-only files could be committed by `git add .`** `docs/` and `.claude/` are now in `.gitignore`.
- **The no-key story reader:**
  - "I paid on 3 Nov, due 5 Nov" no longer gets its dates swapped. Swapping only happens when the dates were placed by guesswork.
  - "late fee 1300 lagi" (the amount after the word) is now read.
  - UPI, refund and transaction stories count as account complaints, so they get no card questions.
- **Other complaints left "[What you want the bank to do]" in the letter.** Arzi now asks "What do you want the bank to do?" when there's no default request.
- **Ordinary words turned into digits** ("Oh, please do refund" became "0 please 2 refund"). Number words now convert only inside a run of numbers.
- **Letter edits weren't masked.** They are now, like everything else.
- **AI redraft amount check:** it now also catches "1300 rupees" and checks the Hindi versions, not just the English one.
- **The waiting-screen mic silently dropped speech.** It now shows the hint.

**Also fixed after the review (43 tests pass):**
- Spoken amounts above 9: "terah sau", "ek hazaar teen sau", "पाँच सौ", "one thousand three hundred". Digit-by-digit ("ek teen shunya shunya") still works.
- Spoken dates: "das November", "fifth of November", "twenty fifth December", "पंद्रह नवंबर".
- "complaint ki thi 12 Nov ko" is read as the **bank complaint date**, not the due date.
- The mic's noise floor is steadier (a low percentile over ~4 seconds), so one long sentence doesn't cut the speaker off.

**Left on purpose:**
- Story dates up to 15 days ahead are still accepted, so that "due on 5 December" said on 30 November means this year.
- Mixed-speech language detection is still rough, but harmless: it only offers a switch.
- The AI redraft doesn't check dates and reference numbers yet.
- With no keys there is no mic, so the video must show the keyed run. A browser speech-recognition fallback would be a bigger change.

**Design ideas from the reviewer** (based on the owner's taste notes; for the design round):
1. Make the letter a real sheet of paper, with an envelope for "I have sent it".
2. Show the verdict as a rubber stamp.
3. Turn the timeline into a wall calendar with the 30 and 90 days circled.
4. Lead with Devanagari fonts in Hindi modes; use 17px text and 48px touch targets.
5. Respect `prefers-reduced-motion`, and move the remaining colours into tokens.


---

## Part 1: Fixed in this round (on branch `fix/feedback-round-1`)

### R2-1. A credit-card late-fee story showed "Arzi has no specific RBI rule for this problem"

**Seen:** after telling a credit-card late-fee story, the first card said Arzi had no rule for the problem. This blocked the demo flow.

**Cause:** Arzi chose the complaint type only from whether it found a late-fee **amount** (`shared/engine.js`, `COMPLAINT_TYPES`). A story that says "late fee" without a number, or where the amount was misheard or missed, fell through to "other complaint".

**Fixed:**
- The complaint is now recognised from its **words**: "late fee", "late charge", "penalty", "jurmana", "लेट फ़ीस" and so on (`shared/parse.js` sets `complaintKind`).
- If the amount is missing, Arzi **asks for it first** ("Kitni late fee lagi?"), with a number check.
- The "no specific rule" card is **never shown** for now. Complaints without a specific rule go straight to the normal process questions, as in the round-1 spec. Rules for other kinds of complaint (failed UPI refunds, unauthorised transactions) can be added later.
- Checked in the browser: a Roman-Hindi story with no amount asks for the amount first, then shows the correct verdict. Test added.

### R2-5. Two inputs (two mics) for one set of details

**Tester:** the Ombudsman card had a mic under each field, which is unnecessary. One input should work out which field each part belongs to.

**Fixed:** **one mic per screen.**
- Ombudsman details: say it all at once ("Mera pata … 226001 hai, aur late fee wapas chahiye") and each part goes to its field (`shared/route.js`, plain code, works without a key). Typing per field still works, and every value is checked.
- Letter screen: one mic. "Koi jawab nahi aaya" is recognised as a command, and anything else goes into "Kya badalna hai?". This also fixes R2-4, where speech was being dropped.

### R2-6. Mobile number accepted more than 10 digits

**Fixed:** the box keeps digits only, at most 10. A pasted +91 or leading 0 is dropped.

### R2-7. A spoken Devanagari "हाँ" wasn't recognised (found by the test run)

**Cause:** the yes/no patterns used `\b`, and in JavaScript `\b` only knows English letters, so "हाँ\b" can never match. The same mistake was in the plain-code GST check. **Fixed**, with tests.

### R2-8. A bank-account complaint was asked card questions (found by the test run)

**Seen in the run:** "5,000 rupees were debited from my account…" was asked "complained to the *card company*?" and "last 4 digits of the *card*".
**Fixed:**
- Account words ("account", "khata", "debit", "kat gaye", "ATM", "transfer"…) with no card mentioned now mark it as a non-card complaint.
- Card questions are skipped.
- The question says "bank" instead of "card company".

### R2-9. A name spoken in Devanagari mode went into the English letter in Devanagari (found by the test run)

**Fixed:** the name question and the Ombudsman details mic ask speech-to-text for Roman letters, even in Devanagari mode, because those values go into the English letter and the RBI form. Other answers stay in Devanagari.

### R2-2 (fixed). The mic didn't stop by itself in a noisy room

**Fixed:** "quiet" is now measured against the room's own background level (the quietest moments of the last ~2 seconds) and the loudest part of the speech, instead of a fixed number. In the test it stopped about 2 seconds after the speech ended. **Still to check by the tester** with a real fan or room noise.

### V1 (built). Text and voice together

**Built (option A, as agreed):**
- The sentence being spoken is **highlighted** on screen.
- Lines that were only spoken before (the confirm summary, the letter intro, the Ombudsman line) now also **appear on screen**.
- The **next screen's audio is prepared early** (questions, the letter intro), so it starts with the text.

In the test runs, every spoken sentence had its highlight. Not built: skipping a line whose audio is late.

### R2-0. Already added before this round: spoken commands from the round-1 spec

- Saying **"Koi jawab nahi aaya"** or "no reply came" on the letter or waiting screen moves to the Ombudsman step (spec step 8). In the demo it simulates the 31 days.
- **"Speak in English"** or "Hindi mein boliye" switches the language.
- Both had tests, but haven't been tried with a real key and mic yet.

---

## Part 2: New bugs (open)

### R2-2. The mic doesn't stop by itself in a noisy room (fixed, see Part 1)

**Seen:** after tapping the mic and speaking, it kept listening, so the tester had to tap again to stop it.

**How it should work:** tap once and it listens; it stops by itself about 2 seconds after you go quiet. You can also tap again to stop, or hold to talk and release.

**Cause (from the code):** "quiet" is a fixed sound level (`SPEECH_LEVEL = 0.02` in `src/components/Mic.jsx`). A fan, traffic or room noise above that level counts as "still talking", so it never hears silence. In the logged test with a silent fake mic, it stopped correctly after 2.2 seconds.

**Fix:** measure the room's noise in the first moments of listening and treat "quiet" as relative to that level (and to the loudest part of the speech). Keep the 90-second limit, and show a clearer "tap to stop" hint.

### R2-3. "Yeh aapka complaint letter hai…" was heard while Arzi was processing speech

**Seen:** in Hindi, the tester tapped the mic, spoke, and tapped to stop. While it was processing, Arzi started saying the letter screen's intro line ("this is your complaint letter, press Suniye to hear it").

**What Claude checked (logged runs, fake mic, voice generated with a delay like OpenAI's):**
1. Story screen: tap, speak, go quiet. It stopped by itself and transcribed; **nothing was spoken** during recording or processing.
2. Letter screen: the intro plays once when the screen opens (by design).
3. Letter screen: tapping the mic while the intro was still being generated **cancelled it**. Tapping again to stop, then waiting through processing, **spoke nothing**.

**Not reproduced yet.** Needed from the tester: which screen you were on, which mic you used (there can be two on the letter screen), and whether this was in the Docker build with the key. One known gap that may be involved: the intro line is generated by OpenAI on demand, so it arrives 1–3 seconds after the screen opens (see V1).

### R2-4. The letter screen's "no reply" mic throws away anything else you say (fixed by R2-5)

**Found in Claude's test.** The mic under "Bank ka jawab nahi aaya? Boliye…" only acts on "Koi jawab nahi aaya". Anything else is transcribed and then silently dropped, with no message.

**Fix:** if what was said isn't that command, say so ("Yahan 'Koi jawab nahi aaya' boliye") or pass it to the "Kya badalna hai?" box.

---

## Part 3: Round-1 points not fully done: voice-first behaviour (needs a decision)

Going back over the round-1 raw transcript, most points were built. These were only partly done and weren't discussed:

### V1. Text and voice appearing together (decided: A, built; see Part 1)

**Tester (round 1):** the next screen loads, you read it straight away and start answering, and 1–2 seconds later the voice reads the same text, which is redundant and irritating. They asked whether the text should appear *as* Arzi says it.

**What's built now:**
- Speech stops the moment you tap, type or press the mic.
- Question audio is fetched early, so **questions** play almost at once.
- Other screens (rule check, today's step, letter intro, Ombudsman) still generate their audio when the screen opens, so the 1–3 second gap remains there.

**Options:**
- **A. Start together (recommended).** Prefetch every screen's line before showing the screen, so voice and text start at the same moment. While Arzi speaks, highlight the sentence being said. If the audio isn't ready within about half a second, skip speaking that line rather than talking late.
- **B. Reveal text with the voice.** Show each sentence only as it's spoken. This feels the most "voice-first", but it slows down people who read faster, and it breaks if audio fails.
- **C. Voice on/off toggle.** Simple, but as the tester said, with voice off it's no longer voice-first. Could be added on top of A as an accessibility setting.

### V2. Knowing when to talk and when to listen (turn-taking): DECISION PENDING

**Tester's answer so far:** "not sure" about the mic opening by itself after each question. Nothing built yet; the mic stays tap-to-talk.

**Tester (round 1):** a voice-first app should understand when to stop speaking and when to keep going. It shouldn't talk over the user, and it should move the conversation along.

**What's built now:** Arzi stops talking on any tap, typing or mic press, and stays silent while recording. It does **not** listen by itself: after asking a question, it waits for you to tap the mic.

**Options:**
- **A. Listen after asking (recommended).** When Arzi finishes saying a question, the mic opens by itself with a clear "listening" cue. It stops after you go quiet (once R2-2 is fixed), and you can still tap or type instead. This makes it a back-and-forth conversation.
- **B. Barge-in.** Keep the mic open *while* Arzi talks, and stop talking when the user starts speaking. This is the most natural, but laptop speakers leak into the mic, so Arzi may "hear itself". It's risky for a demo.
- **C. Keep tap-to-talk** (current). Predictable, but less voice-first.

### V3. Smaller round-1 leftovers

- **Unclear questions:** the tester suggested an AI could make questions clearer. Built instead: a fixed, reviewed explanation behind "Samajh nahi aaya" on every question (same text every time, works without a key). An AI rephrase could be added on top when a key is set.
- **Moving on with empty details:** "Haan, sab sahi hai" can still be pressed while fact cards are empty. The missing facts are then asked as questions, the deciding ones first. Should confirming be blocked until the deciding facts are filled? Recommendation: no, because asking them one by one is easier by voice.

---

## Part 4: Raw transcript (tester's words, unedited)

> Okay, there is a bug. So I opened in Hindi, and Hindi text is at least it's taking. But when I was, I'm not sure whether when I click on it, it listens to what I'm saying, right? I have to click to finish the input, right? Or it will click off on its own. That's one question. Because it wasn't doing that, so I clicked on it and to turn it off. And when it was like ingesting that and taking that information, it started saying in the background, I don't know from where, that this is your complaint letter. Press this for that. I think there's some sort of issue happening there. Is there no way that you can check these workflows as well? Because if voice is being generated, at least there will be somewhere in the code it is being shown, right? That this is the place where voice will be said, or it will come out loud. So those things can be verified with you by you as well, right? I mean, this is feedback dot to MD. Then probably whatever I'm saying now, I'll try in these workflows again and again. [Trimmed: a question about git setup, including account details.]
>
> [Trimmed: a note about which local files to keep out of the repo.] Um I'm sending the message here. So till that now, I'll work on feedback. This is can be feedback two or whatever. But still should push this whatever you've done till now should push it right. So whatever edits you have made right now, which is the both things that are now added, can be then added in the feedback after feedback two has been incorporated. And then do you get what I'm saying? Confirm what I'm saying, and then let's go. I have said a couple of things of feedback here, but this is not complete. I'm going through more and more of it. Make sure you make that document now like you did in the for like you did with feedback round one as well.

> You need to mute it if you can actually look at the voice output and make a decision there if something is working or not. But if you can't interpret that, then of course you can keep it muted.

> We've still not incorporated that part wherein we were talking about, right? Either the voice. Look at the raw transcript of the feedback round one. Have you incorporated everything that was supposed to be there? Check that, because we have not incorporated fact um whether it's a voice first app or not. Whether uh what was I saying? Whether it like the text is appearing as the voice is appearing or not. We didn't discuss that at all. We didn't even have a conversation on that. And whether there's an option to whether it can understand when to stop speaking or when to keep on speaking. That's one thing. Second, this problem is appearing now. I said credit card payment, and yet it is showing this here. This is problematic, bro. Either remove this from the engine itself so that it doesn't mess with the demo, and we'll add it later, or at least do something about it, because then this becomes a big problem. Why is this happening? I can't even go ahead with this, can I?

> I think one good thing is that it is recognizing when I'm pressing at the answer tab so that it stops speaking. In the mobile number also prevent it from entering more than 10 digits then. Let the screenshot added. We don't need two inputs for it, do we? This is so stupid. If we can only do it with one input, man, it will just contextually see where whatever is being filed in, and then it will answer that. Now, can't it do that? I think what I'll want to do is I'll just want to make sure that the workflows are working. I think Hindi text is working more so. You can run mock tests on all of those things and test every workflow yourself as well for Hindi, English, and Hindi Devanagari as well. And once that is done, that means that V2 is built right, wherein everything flow is working. Then we can work on design, aesthetic, and everything.

> (On "highlighting the sentence being spoken") yes
> (On "after asking a question, the mic opens on its own and stops when you go quiet") not sure

**Screenshot (in chat, saved as `images/r2-01-two-mics-ombudsman.png`):** the Ombudsman card "File karne se pehle yeh bhariye" with a separate mic under "Pata" and under "Aap bank se kya chahte hain" (R2-5).

**Screenshot (in chat, not saved as a file):** Hindi mode, "Thodi jaankari" screen showing the card "Is samasya ke liye Arzi ke paas abhi koi khaas RBI niyam nahi hai" right after a credit-card story (R2-1).
