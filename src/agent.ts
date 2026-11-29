// The agent loop, run in the browser so every step is visible:
//   parse → (model) extract per interview → ground + guard → score → [human checkpoint] → (model) next questions → self-check → repair
// If no model is reachable, it says so and falls back to the explainable rules.
import type { Assumption, Evidence, Interview } from './types.ts';
import { ground, type Downgrade, type Rejected, type RawItem } from './grounding.ts';
import { BAD_QUESTION, flagText, ruleTag } from './rules.ts';
import { scoreAssumption, type Score } from './score.ts';

export interface TraceStep { label: string; ms: number; detail: string; model?: string; tokens?: number; status: 'ok' | 'warn' | 'error' }
export interface Analysis {
  mode: 'ai' | 'rules';
  evidence: Evidence[];
  rejected: Rejected[];
  downgrades: Downgrade[];
  scores: Score[];
  trace: TraceStep[];
  fallbackReason?: string;
}
export interface NextQuestion { assumptionId: string | null; question: string; listenFor: string; flag?: string }

type Usage = { total_tokens?: number };
type LlmOk = { model: string; usage?: Usage; data: unknown };

export class LlmError extends Error { constructor(msg: string, public code?: string) { super(msg); } }

async function llm(body: unknown, key?: string): Promise<LlmOk> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (key) headers['x-groq-key'] = key;
  let r: Response;
  try { r = await fetch('/api/llm', { method: 'POST', headers, body: JSON.stringify(body) }); }
  catch { throw new LlmError('Network error reaching the model endpoint', 'network'); }
  const d = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
  if (!r.ok) throw new LlmError(d.error ?? `HTTP ${r.status}`, d.code);
  return d as LlmOk;
}

const now = () => performance.now();

/** Run at most `n` tasks at once (free-tier tokens-per-minute caps), preserving order. */
export async function mapLimit<T, R>(xs: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(xs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => {
    while (next < xs.length) { const i = next++; out[i] = await f(xs[i]); }
  }));
  return out;
}

export async function analyse(interviews: Interview[], assumptions: Assumption[], opts: { useAi: boolean; key?: string; onStep?: (s: TraceStep) => void }): Promise<Analysis> {
  const trace: TraceStep[] = [];
  const push = (s: TraceStep) => { trace.push(s); opts.onStep?.(s); };
  push({ label: 'Parse transcripts', ms: 0, status: 'ok',
    detail: `${interviews.length} interviews, ${interviews.reduce((n, i) => n + i.turns.length, 0)} turns; founder = ${[...new Set(interviews.map((i) => i.founderLabel))].join(', ')}` });

  let raw: RawItem[] = [];
  let mode: Analysis['mode'] = 'rules';
  let fallbackReason: string | undefined;

  if (opts.useAi) {
    try {
      const results = await mapLimit(interviews, 2, async (iv) => {
        const t0 = now();
        const res = await llm({
          task: 'extract', assumptions,
          interview: {
            title: iv.title,
            customerTurns: iv.turns.filter((t) => t.role === 'customer').map((t) => ({ id: t.id, speaker: t.speaker, text: t.text })),
            founderTurns: iv.turns.filter((t) => t.role === 'founder').map((t) => ({ id: t.id, speaker: t.speaker, text: t.text })),
          },
        }, opts.key);
        const items = ((res.data as { items?: RawItem[] })?.items ?? []).filter((x) => x && typeof x === 'object');
        push({ label: `Extract evidence: ${iv.title}`, ms: now() - t0, model: res.model, tokens: res.usage?.total_tokens, status: 'ok', detail: `${items.length} candidate quotes` });
        return items;
      });
      raw = results.flat();
      mode = 'ai';
    } catch (e) {
      fallbackReason = e instanceof Error ? e.message : String(e);
      push({ label: 'Model unavailable: falling back to rules', ms: 0, status: 'warn', detail: fallbackReason });
    }
  }

  let g;
  const t1 = now();
  if (mode === 'ai') {
    g = ground(raw, interviews, assumptions);
    push({ label: 'Grounding check', ms: now() - t1, status: g.rejected.length ? 'warn' : 'ok',
      detail: `${g.evidence.length} admitted, ${g.rejected.length} rejected (${summarise(g.rejected.map((r) => r.reason))}), ${g.downgrades.length} downgraded by rules` });
  } else {
    const tags = ruleTag(interviews, assumptions);
    g = ground(tags.map((t) => ({ turnId: t.turn.id, quote: t.quote, type: t.type, assumptionId: t.assumptionId, stance: t.stance, why: `Rule matched "${t.match}"` })), interviews, assumptions);
    g.evidence.forEach((e) => (e.source = 'rules'));
    push({ label: 'Rule-based tagging', ms: now() - t1, status: 'ok', detail: `${g.evidence.length} sentences tagged by keyword rules (rough: review links and stances)` });
  }

  const scores = assumptions.map((a) => scoreAssumption(a, g.evidence, interviews.length));
  push({ label: 'Score assumptions (deterministic)', ms: 0, status: 'ok', detail: scores.map((s) => `${s.assumptionId}: ${s.verdict}`).join(', ') });
  return { mode, evidence: g.evidence, rejected: g.rejected, downgrades: g.downgrades, scores, trace, fallbackReason };
}

function summarise(xs: string[]): string {
  const m = new Map<string, number>();
  xs.forEach((x) => m.set(x, (m.get(x) ?? 0) + 1));
  return [...m].map(([k, v]) => `${v} ${k}`).join(', ') || 'none';
}

/** Self-check: run our own leading-question rules on the model's questions; repair once, then flag what is left. */
export async function nextQuestions(
  assumptions: (Assumption & { verdict: string; summary: string })[],
  opts: { key?: string; onStep?: (s: TraceStep) => void },
): Promise<NextQuestion[]> {
  const ids = new Set(assumptions.map((a) => a.id));
  const clean = (d: unknown): NextQuestion[] => (((d as { questions?: NextQuestion[] })?.questions) ?? [])
    .filter((q) => q && typeof q.question === 'string')
    .map((q) => ({ assumptionId: q.assumptionId && ids.has(q.assumptionId) ? q.assumptionId : null, question: q.question.trim(), listenFor: String(q.listenFor ?? '') }));
  const check = (qs: NextQuestion[]) => qs.map((q) => {
    const f = flagText(q.question);
    return f && BAD_QUESTION.includes(f.kind) ? { ...q, flag: `${f.kind}: "${f.match}"` } : q;
  });

  let t0 = now();
  let res = await llm({ task: 'questions', assumptions }, opts.key);
  let qs = check(clean(res.data));
  let bad = qs.filter((q) => q.flag);
  opts.onStep?.({ label: 'Draft next-interview script', ms: now() - t0, model: res.model, tokens: res.usage?.total_tokens, status: bad.length ? 'warn' : 'ok', detail: `${qs.length} questions, ${bad.length} broke the rules` });
  if (bad.length) {
    t0 = now();
    const feedback = bad.map((q) => `- "${q.question}" is ${q.flag}`).join('\n');
    res = await llm({ task: 'questions', assumptions, feedback }, opts.key);
    const fixed = check(clean(res.data));
    if (fixed.length) qs = fixed;
    bad = qs.filter((q) => q.flag);
    opts.onStep?.({ label: 'Self-repair script', ms: now() - t0, model: res.model, tokens: res.usage?.total_tokens, status: bad.length ? 'warn' : 'ok', detail: `${bad.length} still flagged (shown to you with the reason)` });
  }
  return qs;
}
