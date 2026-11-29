# Human Judgment by Design

> AI should not think for founders. It should free them to think better.

Hearsay's whole job is protecting the founder's judgment from one specific failure: **hearing what you hoped to hear**. Here is the split.

## What the agent does

- Splits transcripts into speakers and turns; works out who the founder is.
- Finds the interviewee's statements that bear on each assumption, labels each with a type (past behaviour, money/time spent, workaround, pain, compliment, hypothetical, feature request) and a stance, and writes a one-line rationale.
- **Proves every quote**: anything not verbatim in an interviewee turn is thrown out, and the founder can see what was thrown out.
- Computes a verdict per assumption with arithmetic anyone can read (`for 11 (from 3 interviews) vs against 0`).
- Mirrors the founder's own interviewing: leading, hypothetical and pitching questions, and talk-time share.
- Drafts the next interview's questions and checks them against the same rules.

## What the human decides

| Checkpoint | What the founder does | Why |
|---|---|---|
| **1. Blind call** (before any output) | Records a gut verdict per assumption. Results stay hidden until the calls are locked, even if the agent has already finished. | Prevents anchoring on the AI. It also makes bias *visible*: the gap between "what I thought I heard" and "what was said" is the most useful thing Hearsay shows. |
| **Challenge** (evidence board) | Can change any tag's type, stance or assumption, or remove it. Scores recompute live; every change is logged. | The agent is a clerk, not a judge. The founder knows context the transcript lacks. |
| **2. Decide** | For every assumption: accept the evidence verdict, **override it (with a written reason, minimum 20 characters)**, or mark "needs more interviews". Clashes between gut and evidence are shown first. | The decision belongs to the founder. Writing down *why* turns a gut override into a checkable claim the co-founder can challenge later. |
| **Next steps** | Chooses which questions to actually ask. | Questions are suggestions; any that still break the rules are flagged, not hidden. |

## Design choices that push critical thinking (not just "a human clicks OK")

1. **No rubber stamp.** You can't skip the blind call or leave an assumption undecided. An override with no reason is blocked.
2. **Compliments and hypotheticals weigh zero.** "I'd totally pay for that" is shown, but under *Discounted*, with the reason.
3. **Contradicting evidence is surfaced first-class**, with its own section ("Strong evidence against"). When there is none, the app asks: *"Did you ask questions that could have produced any?"*
4. **Caveats when evidence is thin:** for example "All strong support comes from a single interviewee", or "Needs at least 3 points of strong evidence to call".
5. **The founder's own questions get audited too.** Bias often starts in the question ("Don't you think chasing invoices is a huge waste of time?").
6. **The decision log records disagreement**: the gut call, the evidence, the decision and the reason, side by side. It's a record of the founder's reasoning, not an AI summary.
