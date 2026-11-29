# Responsible AI

## Data used

- Only what the founder pastes: their assumptions and their interview transcripts. Hearsay has no database. Nothing is stored server-side.
- In AI mode, interviewee turns (and the founder's questions, as context) for one interview at a time are sent to Groq's API via our edge function to extract quotes. Groq's API terms apply. In rules-only mode nothing leaves the browser.
- The bundled sample interviews are **fictional**, written by the team.

## Privacy

- **Founders must have their interviewees' consent** to record and process interviews. We recommend removing surnames, emails, company names and phone numbers before pasting. The app tells users that transcripts go to a third-party model in AI mode.
- A visitor's own Groq key (optional) stays in their browser's localStorage.
- No analytics, no cookies, no accounts.

## Known limitations

- **Transcript format:** expects `Speaker: text` lines. Unusual exports may need light clean-up; founder detection can be overridden.
- **English-first.** Rules and prompts are written for English; other languages work only partially in AI mode and poorly in rules mode.
- **Rules-only mode is rough.** Keyword rules link quotes to assumptions by shared words and can misjudge stance. The UI says so, and the challenge tools exist for this.
- **Free-tier limits.** Groq's free tier caps tokens per minute and per day. Long transcripts can trigger rate limits; Hearsay waits briefly, falls back to the 8B model (lower quality), then to rules, and tells the user which happened.
- **Fixed weights.** The evidence weights (spent 3, past behaviour 3, workaround 2, pain 1, everything else 0) are a deliberate, simple heuristic inspired by customer-discovery practice. They aren't calibrated on outcome data.
- **A model can still mislabel a real quote** (for example call it "supports" when it is ironic). The grounding check proves the quote exists, not that the label is right. That's why every tag can be challenged and every quote can be opened in context.

## Bias

- **Founder bias (the target).** Confirmation bias, leading questions, over-weighting enthusiasm. Countered by the blind call, zero-weight fluff, the interviewer mirror and mandatory reasons.
- **Model bias.** LLMs tend to agree with the framing they are given. The extraction prompt tells the model contradicting evidence is "the most valuable thing you can find", and verdicts are computed by code, not the model.
- **Interviewee bias.** Polite or culturally indirect interviewees may give fewer explicit "contradicts" statements. Hearsay may then show "not enough evidence" rather than "refuted". That's intentional: absence of complaints isn't proof of pain.
- **Sample bias.** Hearsay flags single-source conclusions, but it can't know whether the 5 people interviewed represent the market. That remains the founder's judgment.

## Failure cases and how they're handled

| Failure | Handling |
|---|---|
| Model invents or paraphrases a quote | Rejected by the grounding check (`not-verbatim`), listed under "Thrown out" |
| Model quotes the founder as evidence | Rejected (`founder-words`) |
| Model calls "I'd pay" money spent | Downgraded by the rule guard, shown with the matched phrase |
| Model returns broken JSON | One automatic retry; then the next model |
| Rate limit / model down / no key | Wait (≤ 8 s) → fallback model → rules-only mode, with a visible notice |
| Generated question is leading | Self-repair once; anything still leading is flagged ⚠ |
| Wrong turn ID from the model | Quote is located in the right turn automatically |
