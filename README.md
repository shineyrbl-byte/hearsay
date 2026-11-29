# 🗣️ Hearsay

**Your customer interviews, cross-examined.**

After a round of customer-discovery interviews, founders spend hours re-reading transcripts, and still mostly hear what they hoped to hear.
Compliments ("love it!") and hypotheticals ("I'd totally pay for that") *feel* like validation but aren't evidence.

Hearsay is an AI agent that turns a batch of interview transcripts into a **grounded evidence board** in about a minute.
Every quote is proven verbatim, fluff weighs zero, and **the founder makes every call, starting with a blind one.**

> ✅ **Submitted** to the **AI Agents for Founders Challenge (HETIC 2026)** on 29 Nov 2026. Judging 19 Dec 2026 to 8 Jan 2027; winners announced the week of 11 Jan 2027.
>
> Runs only on free, open-weight models (OpenAI's open-weight gpt-oss on Groq's free tier), or with no AI at all.

**▶ Live demo:** https://hearsay-blue.vercel.app · **🎬 Video:** https://youtu.be/YLt1oJyHHVw · Click **"Load sample interviews"** to try it in 3 minutes.

![Architecture](docs/architecture.svg)

## How it works

| Step | Who | What happens |
|---|---|---|
| 1. Inputs | Founder | List assumptions ("Freelance designers lose 2+ hours a month chasing late payments"), paste transcripts. |
| 2. **Blind call** ✋ | Founder | Record a gut verdict per assumption **before seeing any output**. Meanwhile the agent works in the background, hidden. |
| Agent pass | Free LLM | Per interview: extract interviewee quotes with type, stance, linked assumption and a one-line rationale. |
| Grounding check | Code | Quotes that are not verbatim in an interviewee turn are **rejected** (and listed). Founder words can't be evidence. |
| Rule guard | Code | The model cannot upgrade "I'd pay" or "love it" into strong evidence. |
| Scoring | Code | Visible weights: money/time spent 3, past behaviour 3, workaround 2, pain 1, **compliments/hypotheticals/requests 0**. |
| 3. Evidence board | Founder | Gut vs evidence per assumption, the maths, caveats, the interviewer mirror (leading/pitching questions, talk-time), agent trace. **Challenge any tag.** |
| 4. **Decide** ✋ | Founder | Accept, **override with a written reason**, or "needs more interviews". Clashes come first. |
| 5. Log | Agent + founder | Markdown decision log and a next-interview script aimed at the weakest assumptions, self-checked against the leading-question rules. |

## Hackathon documents

All required deliverables, also bundled as one PDF in the Devpost upload:

- 📐 [Architecture diagram](docs/architecture.svg)
- 🤖 [AI Disclosure Statement](docs/AI_DISCLOSURE.md): models, providers, roles, plans, calls and tokens per run
- ⏱️ [Time-Saved Report](docs/TIME_SAVED.md): ~5 h → ~30 min per batch of 5 interviews, measured in-app every run
- 🧑‍⚖️ [Human Judgment](docs/HUMAN_JUDGMENT.md): what the agent does, what the human decides, and why
- 🛡️ [Responsible AI](docs/RESPONSIBLE_AI.md): data, privacy, limitations, bias, failure cases
- 🎬 [Demo video (2:33)](https://youtu.be/YLt1oJyHHVw): a complete live run, including both human checkpoints
- 🧪 Free test access: the [live demo](https://hearsay-blue.vercel.app) (no account, no key), or run locally with a free Groq key or fully offline in rules-only mode (below)
- 📋 [Devpost answers](SUBMISSION.md)

## Run it yourself (free)

```bash
git clone https://github.com/shineyrbl-byte/hearsay && cd hearsay
npm install
echo "GROQ_API_KEY=gsk_your_free_key" > .env.local   # free at https://console.groq.com, no card
npm run dev                                         # http://localhost:5173
```

- No key? Open **⚙ Model settings** and untick AI: **rules-only mode** runs fully offline.
- Or paste your own free Groq key in settings (kept in your browser only).
- Self-host the model: set `LLM_BASE_URL` to any OpenAI-compatible server (for example Ollama at `http://localhost:11434/v1`) and `LLM_MODELS=gpt-oss:20b`.
- Deploy: `vercel` (Hobby, free) with `GROQ_API_KEY` set as an environment variable.

```bash
npm test        # parser, rules, grounding, scoring, model endpoint (stubbed) tests
npm run build   # type-check + production build
```

## Project layout

```
api/llm.ts         edge function: server-side prompts, free-model fallback chain, JSON retry, rate-limit wait
src/parse.ts       transcript parser (interviews, turns, founder detection, talk share)
src/rules.ts       explainable rules: interviewer mirror + rule tagger + rule guard
src/grounding.ts   verbatim-quote check, founder-word rejection, hypothetical downgrade
src/score.ts       deterministic verdicts, caveats, gut-vs-evidence gap
src/agent.ts       agent loop: extract → ground → score; questions → self-check → repair; trace
src/report.ts      decision log + time-saved formula
src/main.ts        UI (two human checkpoints)
src/sample.ts      fictional demo interviews (with deliberate traps)
```

## License

MIT. AI-assisted building declared in [docs/AI_DISCLOSURE.md](docs/AI_DISCLOSURE.md).
