# AI Disclosure Statement

## Models used at runtime (the agent)

| Model | Provider | Role in the agent | Plan | Calls per run | Tokens per run (est.) |
|---|---|---|---|---|---|
| gpt-oss-120b (`openai/gpt-oss-120b`) | Groq | Primary model. (1) Extracts evidence quotes from each interview: quote, type, stance, linked assumption, one-line rationale. (2) Drafts the next-interview question script. | **Free tier** (no card) | N interviews + 1 to 2 | **Measured on the sample** (5 short interviews): 5 extraction calls = 11,032 tokens, question script ≈ 800 to 1,600 → **≈ 12 to 13k tokens, 6 to 7 calls, 15 s**. Five real 30-minute interviews: est. 35 to 45k |
| gpt-oss-20b (`openai/gpt-oss-20b`) | Groq | Automatic fallback when the 120B model is rate-limited or unavailable. Same prompts. In the measured run, 1 of 5 extractions fell back to it (free-tier tokens-per-minute cap). | **Free tier** | 0 to a few | included above |
| _none_ | n/a | **Rules-only mode**: explainable keyword rules tag quotes, fully offline, no model at all. Used when AI is switched off or no model is reachable. | n/a | 0 | 0 |

Both models are **open-weight** (Apache 2.0), so anyone can also self-host them (for example with Ollama) by pointing `LLM_BASE_URL` at any OpenAI-compatible server. No paid credits, paid plans or premium subscriptions are used at runtime.

**Model discovery:** providers retire model IDs (Groq retired the Llama 3.x models we started with during development). The edge function asks Groq which models exist and falls back to the best available open-weight chat model (`chooseModels` in `api/llm.ts`). `GET /api/llm` shows the current chain.

**What the model does NOT do:** it never decides whether an assumption is supported. Verdicts are computed by plain code (`src/score.ts`) from evidence that has passed the grounding check (`src/grounding.ts`). The model also can't get a hypothetical or compliment counted as strong evidence, because the rule guard downgrades it.

Every run shows its own trace in the app ("What the agent did"): each model call, the model that answered, latency and token count.

## Hosting (free)

- Vercel Hobby (free): static site + one edge function (`api/llm.ts`). No database; transcripts are not stored.

## AI-assisted building (declared)

- **Claude Code (Anthropic, Claude Opus)** was used as a coding assistant to help write the code, tests, documentation and architecture diagram. All design decisions (two human checkpoints, the blind call, grounding check, zero weight for compliments) were reviewed by the team.
- No AI tool is part of the runtime other than the free Groq models above.

## Secrets

- No keys are committed. The server reads `GROQ_API_KEY` from Vercel environment variables. A visitor may paste their own free Groq key; it's kept in their browser's localStorage and only sent to our `/api/llm` endpoint as a header.
