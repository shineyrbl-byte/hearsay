// Grounding check + rule guard. The model proposes evidence; this file decides what is admissible.
//  - A quote must appear verbatim (modulo case/whitespace/quote marks) in a CUSTOMER turn. Otherwise it is rejected.
//  - The model cannot upgrade a hypothetical or compliment into strong evidence: if a rule matches "I'd", "love it"…,
//    the type is downgraded and the founder sees why.
import type { Assumption, Evidence, EvidenceType, Interview, Stance, Turn } from './types.ts';
import { classifySentence } from './rules.ts';

export interface RawItem { turnId?: string; quote?: string; type?: string; assumptionId?: string | null; stance?: string; why?: string }
export type RejectReason = 'not-verbatim' | 'founder-words' | 'bad-schema' | 'duplicate';
export interface Rejected { item: RawItem; reason: RejectReason }
export interface Downgrade { evidenceId: string; from: EvidenceType; to: EvidenceType; match: string }
export interface GroundingResult { evidence: Evidence[]; rejected: Rejected[]; downgrades: Downgrade[] }

const TYPES: EvidenceType[] = ['past_behavior', 'spent', 'workaround', 'pain', 'compliment', 'hypothetical', 'feature_request', 'other'];
const STANCES: Stance[] = ['supports', 'contradicts', 'neutral'];
const STRONG: EvidenceType[] = ['past_behavior', 'spent', 'workaround', 'pain'];

export const norm = (s: string) => s.toLowerCase().replace(/[‘’`´]/g, "'").replace(/[“”]/g, '"').replace(/[^a-z0-9'"€$£₹%]+/g, ' ').trim();

/** Does `quote` appear in `text`? "..." / "…" in the quote may skip words, but the pieces must appear in order. */
export function appearsIn(quote: string, text: string): boolean {
  const hay = norm(text);
  const parts = quote.split(/\.{3}|…/).map(norm).filter((p) => p.length > 0);
  if (!parts.length) return false;
  let from = 0;
  for (const p of parts) {
    const at = hay.indexOf(p, from);
    if (at < 0) return false;
    from = at + p.length;
  }
  return true;
}

export function ground(items: RawItem[], interviews: Interview[], assumptions: Assumption[]): GroundingResult {
  const turns = new Map<string, Turn>();
  for (const iv of interviews) for (const t of iv.turns) turns.set(t.id, t);
  const all = [...turns.values()];
  const aIds = new Set(assumptions.map((a) => a.id));
  const out: GroundingResult = { evidence: [], rejected: [], downgrades: [] };
  const seen = new Set<string>();

  for (const item of items) {
    const quote = (item.quote ?? '').trim().replace(/^["']|["']$/g, '');
    if (!quote || !TYPES.includes(item.type as EvidenceType)) { out.rejected.push({ item, reason: 'bad-schema' }); continue; }
    // Prefer the turn the model named; fall back to searching every turn (models often get IDs slightly wrong).
    const named = item.turnId ? turns.get(item.turnId) : undefined;
    let turn = named && appearsIn(quote, named.text) ? named : all.find((t) => t.role === 'customer' && appearsIn(quote, t.text));
    if (!turn) {
      const founderHit = all.find((t) => t.role === 'founder' && appearsIn(quote, t.text));
      out.rejected.push({ item, reason: founderHit ? 'founder-words' : 'not-verbatim' });
      continue;
    }
    if (turn.role === 'founder') { out.rejected.push({ item, reason: 'founder-words' }); continue; }
    const key = turn.id + '|' + norm(quote);
    if (seen.has(key)) { out.rejected.push({ item, reason: 'duplicate' }); continue; }
    seen.add(key);

    const id = `e${out.evidence.length + 1}`;
    let type = item.type as EvidenceType;
    const rule = classifySentence(quote);
    if (rule && (rule.type === 'hypothetical' || rule.type === 'compliment') && STRONG.includes(type)) {
      out.downgrades.push({ evidenceId: id, from: type, to: rule.type, match: rule.match });
      type = rule.type;
    }
    out.evidence.push({
      id, turnId: turn.id, interviewId: turn.interviewId, quote, type,
      assumptionId: item.assumptionId && aIds.has(item.assumptionId) ? item.assumptionId : null,
      stance: STANCES.includes(item.stance as Stance) ? (item.stance as Stance) : 'neutral',
      why: (item.why ?? '').slice(0, 240), source: 'ai',
    });
  }
  return out;
}
