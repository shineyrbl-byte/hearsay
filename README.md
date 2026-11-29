# 🗣️ Hearsay

**Your customer interviews, cross-examined.**

Founders spend hours re-reading customer-discovery transcripts, and still mostly hear what they hoped to hear.
Compliments ("love it!") and hypotheticals ("I'd totally pay for that") feel like validation but are not evidence.
Hearsay turns a batch of interview transcripts into an evidence board in minutes, while the founder keeps every decision.

> Built for the **AI Agents for Founders Challenge (HETIC 2026)**. Runs only on free models (Groq free tier, or no AI at all).

## How it works

1. **Assumptions + transcripts.** List what you believe ("Freelance designers lose 2+ hours a week chasing invoices"), paste interviews.
2. **🧑‍⚖️ Checkpoint 1: the blind call.** Before seeing any AI output, you record your gut verdict for each assumption. No anchoring.
3. **Agent pass.** Every interviewee quote is tagged (past behaviour, money/time spent, workaround, pain, compliment, hypothetical) and linked to an assumption.
4. **Grounding check.** A quote that is not verbatim in the transcript is discarded, and the count is shown. The model cannot invent evidence.
5. **Deterministic verdicts.** Code, not the model, scores each assumption with visible weights (compliments and hypotheticals weigh 0).
6. **Interviewer mirror.** Rules flag your leading, pitching and hypothetical questions, and your share of talk time.
7. **🧑‍⚖️ Checkpoint 2: gut vs evidence.** Where your gut and the evidence disagree, you must accept, override (with a written reason) or mark "needs more data".
8. **Outputs.** A decision log (Markdown) and a next-interview script aimed at your weakest assumptions, checked against the same leading-question rules.

_Work in progress: docs, architecture diagram, AI disclosure and time-saved report land as the build progresses._
