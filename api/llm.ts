// Vercel edge function: POST /api/llm { task: 'extract' | 'questions', ... } → JSON from a free model.
// Prompts live here (server-side) so this endpoint is not an open proxy. Runtime: Groq free tier (OpenAI-compatible).
// A visitor may pass their own free Groq key in `x-groq-key`; otherwise the server's GROQ_API_KEY is used.
export const config = { runtime: 'edge' };

const BASE = process.env.LLM_BASE_URL || 'https://api.groq.com/openai/v1';
const MODELS = (process.env.LLM_MODELS || 'llama-3.3-70b-versatile,llama-3.1-8b-instant').split(',').map((s) => s.trim());
const MAX_CHARS = 60_000;

// Providers retire model IDs. Rather than hard-fail, ask the provider which models exist and pick the best open-weight
// chat models by preference. Order = quality first, then speed. Non-chat models (speech, guards) are excluded.
const PREFER = [/llama-3\.3-70b/, /gpt-oss-120b/, /llama-4-maverick/, /llama-4-scout/, /qwen3?-?32b/, /kimi-k2/, /gpt-oss-20b/, /llama-3\.1-8b/, /llama/, /gemma/, /mistral|mixtral/];
const NOT_CHAT = /whisper|guard|tts|embed|orpheus|playai|compound|vision-only|distil/i;
let modelCache: { at: number; ids: string[] } | null = null;

async function availableModels(key: string): Promise<string[] | null> {
  if (modelCache && Date.now() - modelCache.at < 10 * 60_000) return modelCache.ids;
  try {
    const r = await fetch(`${BASE}/models`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8_000) });
    if (!r.ok) return null;
    const d = (await r.json()) as { data?: { id: string; active?: boolean }[] };
    const ids = (d.data ?? []).filter((m) => m.active !== false && !NOT_CHAT.test(m.id)).map((m) => m.id);
    modelCache = { at: Date.now(), ids };
    return ids;
  } catch { return null; }
}

/** Configured models that still exist, then the best discovered ones; at most 3. */
export function chooseModels(configured: string[], available: string[] | null): string[] {
  if (!available) return configured;
  const rank = (id: string) => { const i = PREFER.findIndex((re) => re.test(id)); return i < 0 ? 99 : i; };
  const discovered = [...available].filter((id) => rank(id) < 99).sort((a, b) => rank(a) - rank(b));
  return [...new Set([...configured.filter((m) => available.includes(m)), ...discovered])].slice(0, 3);
}

type Turn = { id: string; speaker: string; text: string };
type ExtractReq = { task: 'extract'; assumptions: { id: string; text: string }[]; interview: { title: string; customerTurns: Turn[]; founderTurns?: Turn[] } };
type QuestionsReq = { task: 'questions'; assumptions: { id: string; text: string; verdict: string; summary: string }[]; feedback?: string };
type Req = ExtractReq | QuestionsReq;

export const EXTRACT_SYSTEM = `You are an evidence clerk for startup customer-discovery interviews. You never judge whether the idea is good.
Your job: pull out the interviewee's statements that bear on the founder's assumptions, and label them honestly.

Hard rules:
- Copy each quote CHARACTER-FOR-CHARACTER from a single interviewee turn. Max 35 words. One claim per quote. Never paraphrase. Never quote the founder.
- type is one of:
  past_behavior  = something they actually did ("Last month I chased four invoices")
  spent          = money or time they already spend ("We pay €30/month for X", "it takes me 3 hours a week")
  workaround     = a hack or substitute they use today ("I keep a spreadsheet")
  pain           = stated frustration or emotion, without concrete behaviour
  compliment     = praise for the idea ("love it", "sounds useful")
  hypothetical   = predictions about the future ("I would pay", "I'd probably use it", "maybe")
  feature_request= asks for a feature
  other          = relevant but none of the above
- Be skeptical. "I'd pay for that" is hypothetical, NOT spent. "Sounds great" is compliment. Promises are not evidence.
- stance is relative to the linked assumption: supports | contradicts | neutral. Contradicting evidence is the most valuable thing you can find; never skip it.
- assumptionId: the id of the assumption the quote bears on, or null for a surprising, relevant fact no assumption covers.
- why: one short sentence a founder can check, e.g. "Concrete past effort: 3 hours on chasing last month."
Return ONLY JSON: {"items":[{"turnId":"i1-t4","quote":"...","type":"...","assumptionId":"a1","stance":"supports","why":"..."}]}`;

export const QUESTIONS_SYSTEM = `You write the founder's question script for their NEXT customer-discovery interview.
Target the assumptions with the weakest or most contradictory evidence first.
Rules for every question:
- Ask about specific past behaviour ("When was the last time…", "Walk me through…", "What did you try…"), never about the future.
- Never mention or pitch the founder's product or idea. No "would you", no "if there was", no "don't you think".
- Open-ended, short, one question at a time.
For each, add listenFor: the concrete fact that would count as evidence for or against.
Return ONLY JSON: {"questions":[{"assumptionId":"a1","question":"...","listenFor":"..."}]} with 5 to 7 questions.`;

function buildMessages(r: Req): { role: string; content: string }[] {
  if (r.task === 'extract') {
    const a = r.assumptions.map((x) => `${x.id}: ${x.text}`).join('\n');
    const turns = r.interview.customerTurns.map((t) => `[${t.id}] ${t.speaker}: ${t.text}`).join('\n');
    const ctx = (r.interview.founderTurns ?? []).map((t) => `[${t.id}] (founder) ${t.text}`).join('\n');
    return [
      { role: 'system', content: EXTRACT_SYSTEM },
      { role: 'user', content: `ASSUMPTIONS\n${a}\n\nINTERVIEW: ${r.interview.title}\nFounder questions (context only, never quote):\n${ctx || '(none)'}\n\nINTERVIEWEE TURNS (quote only from these)\n${turns}` },
    ];
  }
  const a = r.assumptions.map((x) => `${x.id} [evidence: ${x.verdict}; ${x.summary}]: ${x.text}`).join('\n');
  return [
    { role: 'system', content: QUESTIONS_SYSTEM },
    { role: 'user', content: `ASSUMPTIONS AND CURRENT EVIDENCE\n${a}${r.feedback ? `\n\nYOUR PREVIOUS DRAFT BROKE THE RULES. Fix these:\n${r.feedback}` : ''}` },
  ];
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export function parseJsonLoose(s: string): unknown {
  try { return JSON.parse(s); } catch { /* fall through */ }
  const m = s.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch { /* fall through */ } }
  return null;
}

async function callModel(key: string, model: string, messages: unknown[]): Promise<{ ok: true; data: unknown; usage?: unknown } | { ok: false; status: number; error: string; retryAfter?: number }> {
  const r = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages, temperature: 0.1, response_format: { type: 'json_object' }, max_tokens: 4096 }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!r.ok) return { ok: false, status: r.status, error: (await r.text()).slice(0, 160), retryAfter: Number(r.headers.get('retry-after')) || 0 };
  const d = (await r.json()) as { choices?: { message?: { content?: string } }[]; usage?: unknown };
  const data = parseJsonLoose(d.choices?.[0]?.message?.content ?? '');
  if (!data) return { ok: false, status: 422, error: 'Model returned invalid JSON' };
  return { ok: true, data, usage: d.usage };
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'GET') {
    // Diagnostics for judges / maintainers: which free models this deployment will use. No secrets.
    const key = process.env.GROQ_API_KEY;
    if (!key) return json({ configured: false, models: [] });
    return json({ configured: true, provider: BASE.replace(/^https?:\/\//, '').split('/')[0], models: chooseModels(MODELS, await availableModels(key)) });
  }
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const raw = await req.text();
  if (raw.length > MAX_CHARS) return json({ error: `Request too large (${raw.length} chars, max ${MAX_CHARS}). Analyse fewer or shorter interviews at once.` }, 413);
  let body: Req;
  try { body = JSON.parse(raw); } catch { return json({ error: 'Bad JSON' }, 400); }
  if (body.task !== 'extract' && body.task !== 'questions') return json({ error: 'Unknown task' }, 400);
  const key = req.headers.get('x-groq-key') || process.env.GROQ_API_KEY;
  if (!key) return json({ error: 'No model key configured. Add a free Groq key in Settings, or use rules-only mode.', code: 'no-key' }, 503);

  const messages = buildMessages(body);
  const tried: string[] = [];
  const models = chooseModels(MODELS, await availableModels(key));
  for (const model of models) {
    // Each model gets two attempts: the second after invalid JSON, or after a short rate-limit wait (free tier TPM caps).
    // Anything else (long rate limit, missing model, outage) skips to the next free model.
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await callModel(key, model, messages);
      if (res.ok) return json({ model, attempts: tried.length + 1, usage: res.usage, data: res.data });
      tried.push(`${model}: ${res.status} ${res.error.replace(/\s+/g, ' ').slice(0, 100)}`);
      if (res.status === 401) return json({ error: 'The model key was rejected.', code: 'bad-key' }, 401);
      if (res.status === 429 && attempt === 0 && res.retryAfter && res.retryAfter <= 8) {
        await new Promise((r) => setTimeout(r, res.retryAfter! * 1000));
        continue;
      }
      if (res.status !== 422) break;
    }
  }
  return json({ error: 'All free models failed or are rate-limited right now. Try again in a minute, or use rules-only mode.', tried, code: 'models-down' }, 502);
}
