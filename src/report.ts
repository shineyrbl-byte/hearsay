// Decision log + time-saved maths. Kept separate from the UI so the formula is easy to read and test.
import type { Verdict } from './types.ts';
import type { Score } from './score.ts';
import { TYPE_LABEL, WEIGHTS } from './score.ts';
import type { AppState } from './main.ts';

/** Manual baseline, from how founders do it by hand (see docs/TIME_SAVED.md):
 *  read every transcript twice at 200 wpm, tag each quote onto a board (~1.5 min each), write a summary (20 min). */
export const MANUAL = { wpm: 200, passes: 2, minPerQuote: 1.5, writeUpMin: 20 };

export interface TimeSaved { words: number; items: number; manualMin: number; agentSec: number; reviewMin: number; agentMin: number; savedPct: number; changed: number; overrides: number }

export function manualMinutes(words: number, items: number): number {
  return Math.round((words * MANUAL.passes) / MANUAL.wpm + items * MANUAL.minPerQuote + MANUAL.writeUpMin);
}

export function timeSaved(S: AppState, _scores: Score[]): TimeSaved {
  const words = S.interviews.reduce((n, iv) => n + iv.turns.reduce((m, t) => m + t.text.split(/\s+/).filter(Boolean).length, 0), 0);
  const items = S.evidence.length;
  const manualMin = manualMinutes(words, items);
  const agentSec = Math.max(0, Math.round(((S.t.analysed || S.t.start) - S.t.start) / 1000));
  const reviewMin = Math.max(0, Math.round(((S.t.decided || Date.now()) - (S.t.revealed || S.t.start)) / 60000 * 10) / 10);
  // Whole session from "Next" on inputs to logged decisions (blind call + agent run in parallel + review).
  const agentMin = Math.max(1, Math.round(((S.t.decided || Date.now()) - S.t.start) / 60000));
  return {
    words, items, manualMin, agentSec, reviewMin, agentMin,
    savedPct: Math.max(0, Math.round((1 - agentMin / Math.max(1, manualMin)) * 100)),
    changed: new Set(S.challenges.map((c) => c.evidenceId)).size,
    overrides: Object.values(S.decisions).filter((d) => d.choice === 'override').length,
  };
}

export function buildLog({ S, scores, V_LABEL, GUT_LABEL }: { S: AppState; scores: Score[]; V_LABEL: Record<Verdict, string>; GUT_LABEL: Record<Verdict, string> }): string {
  const L: string[] = [];
  const date = new Date().toISOString().slice(0, 10);
  L.push(`# Customer discovery decision log (${date})`, '');
  L.push(`Interviews: ${S.interviews.map((i) => i.title).join('; ')}`);
  L.push(`Analysis: ${S.analysis?.mode === 'ai' ? 'AI agent (free model) + grounding check + rule guard' : 'keyword rules only'}; verdicts computed deterministically.`);
  L.push(`Gut calls locked before seeing evidence: ${S.gutLockedAt ? S.gutLockedAt.replace('T', ' ').slice(0, 16) + ' UTC' : 'n/a'}`, '');
  S.assumptions.forEach((a, i) => {
    const s = scores[i];
    const d = S.decisions[a.id];
    const decision = !d?.choice ? 'undecided'
      : d.choice === 'accept' ? `Accepted evidence: **${V_LABEL[s.verdict]}**`
      : d.choice === 'override' ? `**Overrode** evidence → ${V_LABEL[d.overrideTo ?? s.verdict]}`
      : '**Needs more interviews**';
    L.push(`## ${i + 1}. ${a.text}`, '');
    L.push(`- Gut call: ${GUT_LABEL[S.gut[a.id]] ?? 'n/a'}`);
    L.push(`- Evidence: ${V_LABEL[s.verdict]} (${s.math})`);
    s.caveats.forEach((c) => L.push(`- ⚠ ${c}`));
    L.push(`- Decision: ${decision}`);
    if (d?.reason?.trim()) L.push(`- Reason: ${d.reason.trim()}`);
    const strong = S.evidence.filter((e) => e.assumptionId === a.id && WEIGHTS[e.type] > 0 && e.stance !== 'neutral')
      .sort((x, y) => WEIGHTS[y.type] - WEIGHTS[x.type]).slice(0, 4);
    if (strong.length) {
      L.push('- Key quotes:');
      strong.forEach((e) => L.push(`  - ${e.stance === 'supports' ? '➕' : '➖'} “${e.quote}” (${S.interviews.find((x) => x.id === e.interviewId)?.title}, ${TYPE_LABEL[e.type]})`));
    }
    L.push('');
  });
  const surprises = S.evidence.filter((e) => !e.assumptionId && WEIGHTS[e.type] > 0);
  if (surprises.length) {
    L.push('## Surprises', '');
    surprises.forEach((e) => L.push(`- “${e.quote}” (${S.interviews.find((x) => x.id === e.interviewId)?.title})`));
    L.push('');
  }
  if (S.challenges.length) L.push(`_${S.challenges.length} AI tag(s) changed or removed by the founder during review._`, '');
  if (S.questions?.length) {
    L.push('## Next interview script', '');
    S.questions.forEach((q, i) => L.push(`${i + 1}. ${q.question}  \n   _Listen for: ${q.listenFor}_`));
    L.push('');
  }
  L.push('---', 'Generated with Hearsay (free models only). Quotes are verbatim from the transcripts.');
  return L.join('\n');
}
