# Devpost submission: AI Agents for Founders Challenge (HETIC 2026)

> ✅ **Submitted on Devpost 29 Nov 2026.** Judging 19 Dec 2026 to 8 Jan 2027; winners announced the week of 11 Jan 2027.
> Uploaded file: `hearsay-submission.zip` (combined PDF of all required documents + architecture diagram + README).

**Project name:** Hearsay

**Tagline (≤200 chars):** Your customer interviews, cross-examined. An AI agent turns discovery transcripts into grounded evidence: compliments weigh zero, every quote is verbatim, and you make the call.

**Links**
- Try it (free, no account): https://hearsay-blue.vercel.app — click **Load sample interviews**
- Code: https://github.com/shineyrbl-byte/hearsay
- Video: https://youtu.be/YLt1oJyHHVw (public, 2:33)

**Image gallery (from ~/Downloads, in order):** hearsay-1-cover, 2-problem, 3-blind-call, 4-evidence-board, 5-hypotheticals-zero, 6-challenge, 7-mirror-trace, 8-decide, 9-log-questions, 10-architecture

**Thumbnail:** ~/Downloads/hearsay-thumbnail.png (1280×720)

**Built with:** typescript, vite, vercel, groq, gpt-oss, node.js, html5, css3

**Team:** Avisha Srivastava (idea, build, testing) + _teammate(s): role_

---

## About the project (paste into "Story")

## Inspiration
Every startup course says the same thing: talk to customers. Nobody tells you what to do with the transcripts afterwards.

After a round of discovery interviews, founders spend hours re-reading notes, and still mostly remember what they hoped to hear. "Love it!" and "I'd totally pay for that" *feel* like validation, but they're predictions and politeness, not evidence. Often the bias starts in the founder's own questions: *"Don't you think chasing invoices is a huge waste of time?"*

We wanted an agent that does the slow part (reading, quoting, tagging, tallying) and makes the founder think *harder*, not less.

## What it does
**Hearsay turns a batch of customer interview transcripts into a grounded evidence board in about a minute, and leaves every decision to the founder.**

1. **Inputs.** List the assumptions your startup rests on, then paste your transcripts (any `Name: text` export).
2. **🧑‍⚖️ Checkpoint 1: the blind call.** Before seeing any output, you record a gut verdict per assumption. The agent works in the background, but results stay hidden until you lock your calls. No anchoring on the AI. It also makes your bias visible.
3. **The agent pass.** For each interview, a free open-weight model (gpt-oss-120b on Groq) pulls out the interviewee's statements, each with:
   - a type: past behaviour, money/time spent, workaround, pain, compliment, hypothetical, feature request
   - a stance and a linked assumption
   - a one-line rationale
4. **Grounding check.** Any quote that isn't verbatim in an interviewee's words is **rejected** and listed. The founder's own words can never count as evidence.
5. **Rule guard + deterministic scoring.**
   - The model can't count "I'd pay" as money spent.
   - Verdicts come from plain arithmetic you can read: spent 3, past behaviour 3, workaround 2, pain 1, **compliments and hypotheticals 0**.
   - Caveats appear when evidence is thin ("all strong support comes from a single interviewee").
6. **The evidence board.** Gut vs evidence for each assumption, strong evidence for and against, discounted fluff, and "See in transcript" for any quote. **Challenge any tag** and the score recomputes live.
7. **Interviewer mirror.** Your leading, pitching and hypothetical questions are flagged with tips, and your talk time is shown against the 30% rule of thumb.
8. **🧑‍⚖️ Checkpoint 2: decide.** For every assumption: accept, mark "needs more interviews", or **override, with a written reason** (required). Clashes come first.
9. **Outputs.** A Markdown decision log (gut, evidence, decision, reason, key quotes) and a next-interview script aimed at your weakest assumptions. The script is checked against the same leading-question rules, repaired once, and anything still leading is flagged.

In our demo, the founder's gut says all four assumptions held up. The evidence says otherwise:
- "Loses 2+ hours a month chasing payments" is **mixed**.
- "Would pay €10/month" rested on three "I'd pay" hypotheticals (weight 0) and one subscription quote.
- The founder challenged that quote (the interviewee had turned the tool's reminders off), and the verdict dropped to **not enough evidence**.

## How we built it
- **Frontend:** Vite + TypeScript, no framework. Each pipeline step is a small, tested module: `parse`, `rules`, `grounding`, `score`, `agent`, `report`.
- **Agent runtime:** one Vercel edge function (`/api/llm`) with **server-side prompts**, so it isn't an open proxy. It calls **Groq's free tier**:
  - primary model `openai/gpt-oss-120b`, fallback `gpt-oss-20b`
  - one JSON-repair retry
  - a short wait on rate limits
  - a request size cap
- **Model discovery:** if a model ID is retired, the server asks Groq which models exist and uses the best open-weight chat model.
- **Rules-only mode:** if no model is reachable, or the founder switches AI off, explainable keyword rules do the tagging fully offline. The UI says so.
- **Where code takes over from the model:** after extraction, everything is deterministic: grounding, the rule guard, scoring, and the gap between gut and evidence. The model proposes; code verifies; the founder decides.
- **Tests:** 32 unit tests covering the parser, rules, grounding, scoring and the model endpoint (with stubbed fetch: fallback, retry, bad key, size cap).
- **Measured live run:** 5 interviews in **11 to 15 s**, ~12k tokens, **22 quotes admitted, 0 invented**, €0.

## Challenges we ran into
- **Models get retired.** On our first live deploy, both configured Llama model IDs returned 404: Groq had retired them. We added automatic model discovery, so the agent keeps working on whatever free open-weight model is available. `GET /api/llm` shows the current chain.
- **Free-tier rate limits.** Five interviews in parallel hit the tokens-per-minute cap. We limited concurrency to 2, wait on short `retry-after` responses, then fall back. One real run used the 20B model for one interview, and the trace shows it.
- **Real-world transcripts.** Rules-only testing found that "Aïcha:" wasn't recognised as a speaker (Unicode names), and that "never paid" was read as a negation. Both are fixed and covered by tests.
- **Designing a checkpoint that isn't a rubber stamp.** An "Approve" button doesn't make anyone think. The blind call, the zero weight for fluff and the required override reason do.

## Accomplishments that we're proud of
- **The blind call.** It's simple, and it makes the founder's bias visible instead of just warning about it.
- **No invented quotes:** every piece of evidence can be traced to a line in the transcript, in one click.
- It runs on **€0** of free open-weight models, with an offline fallback anyone can use.

## What we learned
- LLMs are good clerks and bad judges. Letting the model *propose* and code *verify* made the system more reliable and easier to trust.
- The most valuable output is often **the gap** between what the founder believed and what was said.
- Free tiers change under you, so design for fallbacks from day one.

## What's next for Hearsay
- Audio upload with free on-device transcription (Whisper in the browser)
- Track assumptions across interview rounds (is the evidence trending?)
- Team mode: co-founders make blind calls independently, then compare
- Multilingual prompts and rules (French first, for HETIC 🇫🇷)

---

## Required sections (paste into the matching Devpost fields, or append to Story)

### AI Disclosure Statement
| Model / tool | Provider | Role | Plan | Calls / tokens per run |
|---|---|---|---|---|
| gpt-oss-120b (open-weight, Apache 2.0) | Groq | Extracts evidence quotes per interview; drafts next-interview questions | Free tier | N interviews + 1 to 2 calls. Measured: 5 interviews ≈ 12k tokens |
| gpt-oss-20b (open-weight) | Groq | Automatic fallback on rate limit / outage | Free tier | 0 to a few calls |
| Keyword rules (no model) | n/a | Offline fallback tagger; guard on the model's tags; question checker | n/a | 0 |
| Vercel Hobby | Vercel | Hosting + one edge function | Free | n/a |
| Claude Code (Anthropic) | Anthropic | **Build-time only**: AI coding assistant used to help write code, tests, docs and the video pipeline (declared) | n/a | not used at runtime |

No paid credits or paid plans at runtime. Full statement: https://github.com/shineyrbl-byte/hearsay/blob/master/docs/AI_DISCLOSURE.md

### Time-Saved Report
- **Before (by hand), 5 × 30-min interviews:** re-read ~20k words twice (~200 min), tag ~60 quotes (~90 min), write up (~20 min) = **~5 hours**.
- **After (Hearsay):** paste (2 min), blind call (2 min, while the agent runs), agent pass (~15 s), review and challenge (15 to 25 min), decide (5 min) = **~25 to 35 min**.
- **Saving: ~4.5 hours per batch (~90%).** The app measures each session (agent time and your review time) against a manual formula you can read in `src/report.ts`. The manual baseline is an estimate from common practice, not a controlled study.
- Full report: https://github.com/shineyrbl-byte/hearsay/blob/master/docs/TIME_SAVED.md

### Human Judgment
- **The agent:** reads, quotes, tags, proves each quote, computes evidence scores, audits the founder's questions, and drafts the next questions.
- **The human:**
  1. makes a **blind gut call** before any output;
  2. **challenges** any tag (type, stance, link, or remove it);
  3. **decides** each assumption: accept, needs more interviews, or override **with a required written reason**;
  4. chooses which questions to ask next.
- **Why:** the risk in customer discovery isn't slow reading, it's self-deception. Hearsay never says "build it" or "pivot". It shows the evidence and the gap, and makes the founder own the call, in writing.
- Full section: https://github.com/shineyrbl-byte/hearsay/blob/master/docs/HUMAN_JUDGMENT.md

### Responsible AI
- **Data:** only what the founder pastes. No database, no accounts, no analytics. In AI mode, one interview at a time goes to Groq. In rules mode, nothing leaves the browser. The sample interviews are fictional.
- **Privacy:** the UI asks founders to use interviews they have consent for, and to remove surnames and contact details.
- **Limitations:**
  - English-first
  - expects `Speaker: text` lines
  - rules-only mode is rough
  - free-tier rate limits can force the smaller model
  - the weights are a simple heuristic, not calibrated
- **Bias:** targets founder confirmation bias. The prompt tells the model contradicting evidence is "the most valuable thing you can find". Polite interviewees may produce "not enough evidence" rather than "refuted". That's intentional, because silence isn't validation.
- **Failure cases:** invented quotes are rejected, founder words are rejected, hypotheticals are downgraded, broken JSON is retried, a model outage falls back to the next model and then to rules, and leading generated questions are repaired or flagged.
- Full section: https://github.com/shineyrbl-byte/hearsay/blob/master/docs/RESPONSIBLE_AI.md

---

## Demo video (2:33): script with timings

| Time | Scene | Voiceover |
|---|---|---|
| 0:00–0:11 | Title card | After five customer interviews, most founders remember the compliments and forget the facts. Hearsay is an AI agent that cross-examines your interviews, and leaves every decision to you. |
| 0:11–0:25 | Problem card (what founders hear vs what it's worth) | Making sense of interviews by hand takes hours… "Love it" and "I'd totally pay for that" feel like validation. They are not evidence. |
| 0:25–0:38 | Live: load sample, assumptions + transcripts | Paste the assumptions your startup rests on, and your transcripts… free, open-weight models. |
| 0:38–0:52 | Live: **Checkpoint 1**, blind call | Before seeing anything, I record my gut… the agent reads all five interviews in eleven seconds, but the results stay hidden until I lock my calls. |
| 0:52–1:09 | Live: evidence board, open a contradicting quote in the transcript | Every quote is proven word for word… Losing two hours a month? Mixed. |
| 1:09–1:23 | Live: pricing assumption, discounted hypotheticals | Three people said yes, but all three were hypotheticals, so they weigh zero… rests on a single interviewee. |
| 1:23–1:35 | Live: founder **challenges** the €17 tag → "Not enough evidence" | The agent proposes. I decide. |
| 1:35–1:46 | Live: interviewer mirror + agent trace | Hearsay audits me too: my leading question to Tom, my pitch to Lucas… |
| 1:46–1:56 | Live: **Checkpoint 2**, override with a typed reason | An override needs a written reason. |
| 1:56–2:09 | Live: next-interview questions + decision log | About five hours of synthesis becomes about half an hour. |
| 2:09–2:25 | "Built so you can check it" card | Grounding check, rule guard, deterministic scoring, fallbacks… 22 quotes admitted. None invented. Zero euros. |
| 2:25–2:31 | Outro: links | Hearsay. Your customer interviews, cross-examined. You make the call. |

Files: `~/Downloads/hearsay-demo.mp4` (1920×1080, captions burned in) + `hearsay-demo.srt` (upload as YouTube subtitles).
Rebuild: `node video/capture.mjs` → regenerate `vo*.aiff` from `video/lines.txt` with `say -v Samantha -r 178` → `python3 video/build.py`.

## YouTube

**Title:** Hearsay: an AI agent that cross-examines your customer interviews (AI Agents for Founders Challenge, HETIC 2026)

**Description:**
```
Hearsay turns customer-discovery interview transcripts into a grounded evidence board, and leaves every decision to the founder.

✋ Checkpoint 1: blind call. Record your gut before seeing any AI output.
🔎 Every quote is verified word-for-word against the transcript, or rejected.
⚖️ Compliments and "I'd pay" hypotheticals weigh zero. Code, not the model, scores each assumption.
🪞 Your own leading and pitching questions get flagged.
✋ Checkpoint 2: accept, dig deeper, or override with a written reason.
📝 Decision log + next-interview questions, self-checked against the same rules.

Runs only on free, open-weight models (gpt-oss on Groq's free tier), with an offline rules mode. Nothing stored.

▶ Try it: https://hearsay-blue.vercel.app
💻 Code: https://github.com/shineyrbl-byte/hearsay

0:00 The problem
0:25 Inputs
0:38 Checkpoint 1: the blind call
0:52 The evidence board
1:23 Challenging the AI
1:35 Interviewer mirror + agent trace
1:46 Checkpoint 2: decide
1:56 Decision log + next interview
2:09 Under the hood

Built for the AI Agents for Founders Challenge (HETIC 2026). AI-assisted building declared in the repo.
```
**Visibility:** Public (safest for judging). Upload the .srt as English subtitles. Thumbnail: hearsay-thumbnail.png.
