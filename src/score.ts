// Deterministic verdicts. The model never decides whether an assumption holds: this arithmetic does, in the open.
import type { Assumption, Evidence, EvidenceType, Verdict } from './types.ts';

export const WEIGHTS: Record<EvidenceType, number> = {
  spent: 3, past_behavior: 3, workaround: 2, pain: 1,
  feature_request: 0, compliment: 0, hypothetical: 0, other: 0,
};
export const TYPE_LABEL: Record<EvidenceType, string> = {
  spent: 'Money/time spent', past_behavior: 'Past behaviour', workaround: 'Workaround', pain: 'Pain',
  feature_request: 'Feature request', compliment: 'Compliment', hypothetical: 'Hypothetical', other: 'Other',
};
export const MIN_WEIGHT = 3; // below this much strong evidence, we refuse to call it

export interface Score {
  assumptionId: string;
  support: number; against: number;
  supportInterviews: number; againstInterviews: number;
  discounted: number; // zero-weight items (compliments, hypotheticals…) that would have "supported" it
  verdict: Verdict;
  caveats: string[];
  math: string;
}

export function scoreAssumption(a: Assumption, evidence: Evidence[], totalInterviews: number): Score {
  const mine = evidence.filter((e) => e.assumptionId === a.id);
  let support = 0, against = 0, discounted = 0;
  const sIv = new Set<string>(), aIv = new Set<string>();
  for (const e of mine) {
    const w = WEIGHTS[e.type];
    if (w === 0) { if (e.stance !== 'contradicts') discounted++; continue; }
    if (e.stance === 'supports') { support += w; sIv.add(e.interviewId); }
    else if (e.stance === 'contradicts') { against += w; aIv.add(e.interviewId); }
  }
  const total = support + against;
  let verdict: Verdict;
  if (total < MIN_WEIGHT) verdict = 'untested';
  else if (support / total >= 0.75) verdict = 'supported';
  else if (support / total <= 0.25) verdict = 'refuted';
  else verdict = 'mixed';

  const caveats: string[] = [];
  if (verdict === 'supported' && sIv.size === 1 && totalInterviews >= 3) caveats.push('All strong support comes from a single interviewee.');
  if (verdict === 'refuted' && aIv.size === 1 && totalInterviews >= 3) caveats.push('All strong counter-evidence comes from a single interviewee.');
  if (discounted >= 3 && support < MIN_WEIGHT) caveats.push(`${discounted} compliments/hypotheticals sound like support but carry no weight.`);
  if (verdict === 'untested' && totalInterviews > 0) caveats.push(`Needs at least ${MIN_WEIGHT} points of strong evidence to call.`);

  const math = `for ${support} (from ${sIv.size} interview${sIv.size === 1 ? '' : 's'}) vs against ${against} (from ${aIv.size}); ${discounted} discounted`;
  return { assumptionId: a.id, support, against, supportInterviews: sIv.size, againstInterviews: aIv.size, discounted, verdict, caveats, math };
}

export type Gap = 'agree' | 'soft' | 'hard';
/** How far apart the founder's gut and the evidence are. "hard" = opposite calls. */
export function gap(gut: Verdict, evidence: Verdict): Gap {
  if (gut === evidence) return 'agree';
  const opp = (gut === 'supported' && evidence === 'refuted') || (gut === 'refuted' && evidence === 'supported');
  if (opp) return 'hard';
  if (evidence === 'untested' && gut !== 'untested') return 'hard'; // confident gut, no evidence
  return 'soft';
}
