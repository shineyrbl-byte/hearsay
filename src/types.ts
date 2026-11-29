// Shared data model. Everything the UI shows can be traced back to a Turn (a line in a transcript).

export type Role = 'founder' | 'customer';

export interface Turn {
  id: string;          // "i1-t7"
  interviewId: string; // "i1"
  index: number;       // position within the interview
  speaker: string;     // label as written ("Maya", "Q", "Interviewer")
  role: Role;
  text: string;
}

export interface Interview {
  id: string;
  title: string;
  turns: Turn[];
  founderLabel: string;
}

export interface Assumption {
  id: string; // "a1"
  text: string;
}

export type EvidenceType =
  | 'past_behavior' // what they actually did ("Last month I chased 4 invoices")
  | 'spent'         // money or time already spent ("We pay €30/mo for X")
  | 'workaround'    // a hack they built or tolerate ("I keep a spreadsheet")
  | 'pain'          // stated frustration, emotion
  | 'compliment'    // "love it", "great idea"
  | 'hypothetical'  // "I would", "I'd probably pay"
  | 'feature_request'
  | 'other';

export type Stance = 'supports' | 'contradicts' | 'neutral';

export interface Evidence {
  id: string;
  turnId: string;
  interviewId: string;
  quote: string;            // verbatim substring of the turn text (enforced by grounding check)
  type: EvidenceType;
  assumptionId: string | null;
  stance: Stance;
  why: string;              // one-line rationale shown to the founder
  source: 'ai' | 'rules';
}

export type Verdict = 'supported' | 'mixed' | 'refuted' | 'untested';
