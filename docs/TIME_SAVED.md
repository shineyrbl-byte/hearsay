# Time-Saved Report

**Task:** synthesising a batch of customer-discovery interviews into "what did we learn, and what do we decide?"
This is the step between "we did 5 to 10 interviews" and "we pivot / persevere / dig deeper", and founders often skip it or do it badly because it's slow.

## Before: by hand

For a typical batch of **5 interviews of ~30 minutes** (~4,000 words of transcript each, ~20,000 words in total):

| Step | How founders do it | Time |
|---|---|---|
| Re-read transcripts | Read each transcript at least twice (once to absorb, once to pull quotes), ~200 wpm | ~200 min |
| Pull and tag quotes | Copy ~12 quotes per interview onto sticky notes / a board, tag them, cluster by assumption (~1.5 min each, ~60 quotes) | ~90 min |
| Write it up | Summarise per assumption for the co-founder / advisor | ~20 min |
| **Total** | | **~5 hours** |

What the time doesn't capture: this manual process is where confirmation bias does its damage. Founders remember compliments and promises, and they rarely audit their own questions.

## After: with Hearsay

| Step | Who | Time |
|---|---|---|
| Paste assumptions + transcripts | founder | ~2 min |
| Blind call (gut verdicts) | founder (the agent runs at the same time) | ~2 min |
| Agent run: extraction, grounding, scoring | agent | ~20 to 60 s |
| Review evidence board, challenge tags, open quotes in context | founder | ~15 to 25 min |
| Decide each assumption (reasons for overrides) | founder | ~5 min |
| Decision log + next-interview script | agent | ~10 s |
| **Total** | | **~25 to 35 min** |

**Estimated saving: ~4.5 hours per batch (~90%).**

## Measured, every run

The app measures each session itself (step 5, "Log"): words analysed, quotes tagged, agent run time, and your actual review time from evidence reveal to logged decisions. It compares that with the manual formula above, which lives in `src/report.ts` (`MANUAL`: 200 wpm × 2 passes + 1.5 min per quote + 20 min write-up), so anyone can check or change the assumptions.

On the bundled sample (5 short interviews, 545 words) the formula gives **54 min** of manual synthesis. The Log step shows your own measured time next to it. In our live test run, the agent pass took **15 seconds** for all 5 interviews (22 quotes admitted, 0 rejected).
The sample is deliberately short. The saving grows with transcript length, because reading time is the dominant manual cost and the agent's cost barely changes.

## What we do not claim

- The manual baseline is an estimate built from common practice (re-reading + affinity mapping), not a controlled study.
- Hearsay saves *synthesis* time. It does not replace doing the interviews, and it makes you spend some of the saved time *reviewing*, on purpose.
