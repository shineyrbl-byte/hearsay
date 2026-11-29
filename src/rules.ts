// Explainable rules. Every flag carries the exact phrase that triggered it, so the founder can disagree with it.
// Used three ways: (1) the interviewer mirror, (2) a no-AI fallback tagger, (3) a guard on the model's tags.
import type { Assumption, EvidenceType, Interview, Stance, Turn } from './types.ts';

export type QuestionFlagKind = 'leading' | 'hypothetical' | 'pitching' | 'closed' | 'good';
export interface QuestionFlag { turnId: string; kind: QuestionFlagKind; match: string; tip: string }

const Q_RULES: { kind: QuestionFlagKind; re: RegExp; tip: string }[] = [
  { kind: 'pitching', re: /\b(we(?:'re| are) building|we(?:'ve| have) built|our (?:app|product|tool|solution|platform)|my (?:app|product|tool|startup)|what if i told you|let me show you|imagine an app)\b/i,
    tip: 'Pitching mid-interview turns it into a sales call. Save the pitch for the end, or for never.' },
  { kind: 'leading', re: /\b(don'?t you think|wouldn'?t you (?:agree|say)|isn'?t (?:it|that) (?:annoying|frustrating|hard|a pain)|how (?:much|annoying|frustrating|painful) (?:do you hate|is it)|you'd agree|right\?$|surely)\b/i,
    tip: 'This question contains its own answer. Ask what happened instead.' },
  { kind: 'hypothetical', re: /\b(would you (?:use|pay|buy|try|switch|want|like)|how much would you pay|if (?:there was|there were|you had|we made)|imagine|would (?:it|that|this) be (?:useful|helpful|valuable)|in the future would)\b/i,
    tip: 'People are bad at predicting what they will do. Ask about the last time it happened.' },
  { kind: 'closed', re: /^(?:do|does|is|are|was|did|have|has|can) you (?:like|think|find|enjoy|feel)\b.*\?$/i,
    tip: 'Yes/no opinion questions invite polite yeses. Try "tell me about…" or "walk me through…".' },
  { kind: 'good', re: /\b(last time|walk me through|tell me about|how do you (?:currently|handle|deal)|what did you|when was the last|what happened|how often|what have you tried|why (?:did|do) you)\b/i,
    tip: 'Past-focused, open question: this is how you get facts instead of opinions.' },
];

/** First (most severe) matching rule for one question, or null. */
export function flagText(text: string): Omit<QuestionFlag, 'turnId'> | null {
  for (const r of Q_RULES) {
    const m = text.match(r.re);
    if (m) return { kind: r.kind, match: m[0], tip: r.tip };
  }
  return null;
}

export const BAD_QUESTION: QuestionFlagKind[] = ['leading', 'hypothetical', 'pitching'];

export function flagQuestions(iv: Interview): QuestionFlag[] {
  const out: QuestionFlag[] = [];
  for (const t of iv.turns) {
    if (t.role !== 'founder') continue;
    const f = flagText(t.text);
    if (f) out.push({ turnId: t.id, ...f });
  }
  return out;
}

// Customer-side evidence markers, in precedence order: a hypothetical "I'd pay €10" is a hypothetical, not money spent.
export const EVIDENCE_RULES: { type: EvidenceType; re: RegExp }[] = [
  { type: 'hypothetical', re: /\b(i(?:'d| would)|we(?:'d| would)|would (?:definitely |totally |probably )?(?:use|pay|buy|try|switch|love)|i might|maybe i(?:'ll| will)|probably (?:use|pay|try)|definitely (?:use|pay|try|buy)|sign me up|in the future|if it (?:was|were|had|could))\b/i },
  { type: 'compliment', re: /\b(love (?:it|this|that|the idea)|great idea|(?:sounds|looks) (?:great|cool|awesome|amazing|useful|nice|good)|cool idea|that'?s (?:awesome|amazing|brilliant|cool)|neat idea|genius)\b/i },
  { type: 'spent', re: /([$€£₹]\s?\d|\d+\s?(?:dollars|euros|bucks|rupees|pounds|k\b)|\bpay (?:for|about|around)\b|\bsubscription\b|\bhired\b|\bspent\b|\d+\s?(?:hours?|hrs?|days?)\s(?:a|per|every)\s(?:week|month|day))/i },
  { type: 'past_behavior', re: /\b(last (?:week|month|year|time|quarter)|yesterday|i (?:tried|used|switched|stopped|chased|built|sent|called|cancelled|canceled|bought|signed up|quit|lost)|we (?:tried|used|switched|stopped|built|lost|cancelled)|ended up)\b/i },
  { type: 'workaround', re: /\b(spreadsheet|excel|google sheets?|manually|by hand|notion|sticky notes?|calendar reminder|copy[- ]?paste|zapier|i just|a hack|whatsapp group)\b/i },
  { type: 'feature_request', re: /\b(it would be nice if|you should add|can it|could it|wish it|it needs)\b/i },
  { type: 'pain', re: /\b(frustrat\w*|annoy\w*|hate|nightmare|painful|pain in|waste of|stress\w*|drives me (?:crazy|nuts)|headache|awful|the worst)\b/i },
];

const NEGATION = /\b(not really|never really|don'?t mind|doesn'?t bother|(?:isn'?t|wasn'?t|not) (?:a|really a) (?:problem|big deal|priority|issue)|no big deal|it'?s fine|(?:are|is) fine|rarely|can'?t remember|(?:pay|paid) on time|handles it|honestly no)\b/i;

export function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+(?=[A-Z"'(])/).map((s) => s.trim()).filter((s) => s.length > 2);
}

export function classifySentence(s: string): { type: EvidenceType; match: string } | null {
  for (const r of EVIDENCE_RULES) {
    const m = s.match(r.re);
    if (m) return { type: r.type, match: m[0] };
  }
  return null;
}

const STOP = new Set('a an the and or but of to in on for with at by from is are was were be been i we you they it this that my our your their do does did have has had not no so if than then too very just about more most less per week month day year hours time get got make made can will would should could'.split(' '));
export const stem = (w: string) => w.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(ing|ed|es|s)$/, '');
export const contentWords = (s: string) => new Set(s.split(/\s+/).map(stem).filter((w) => w.length > 2 && !STOP.has(w)));

/** Best assumption by content-word overlap (rough; the AI pass does this properly). */
export function matchAssumption(s: string, assumptions: Assumption[]): string | null {
  const words = contentWords(s);
  let best: string | null = null, bestN = 0;
  for (const a of assumptions) {
    const n = [...contentWords(a.text)].filter((w) => words.has(w)).length;
    if (n > bestN) { best = a.id; bestN = n; }
  }
  return best;
}

export function ruleStance(s: string, type: EvidenceType): Stance {
  if (type === 'compliment' || type === 'hypothetical' || type === 'feature_request' || type === 'other') return 'neutral';
  return NEGATION.test(s) ? 'contradicts' : 'supports';
}

export interface RuleTag { turn: Turn; quote: string; type: EvidenceType; match: string; assumptionId: string | null; stance: Stance }

/** No-AI fallback: tag customer sentences that hit a rule. */
export function ruleTag(interviews: Interview[], assumptions: Assumption[]): RuleTag[] {
  const out: RuleTag[] = [];
  for (const iv of interviews) for (const t of iv.turns) {
    if (t.role !== 'customer') continue;
    for (const s of sentences(t.text)) {
      const c = classifySentence(s);
      if (!c) continue;
      out.push({ turn: t, quote: s, type: c.type, match: c.match, assumptionId: matchAssumption(s, assumptions), stance: ruleStance(s, c.type) });
    }
  }
  return out;
}
