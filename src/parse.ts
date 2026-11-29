// Deterministic transcript parser. No AI: splits interviews, speakers and turns, and works out who the founder is.
import type { Interview, Turn } from './types.ts';

const SEPARATOR = /^\s*(?:#{2,}|={3,}|-{3,})\s*(.*?)\s*(?:={3,}|-{3,})?\s*$/;
// "[00:01:23] Maya: text", "Maya (00:12): text", "Q: text", "**Founder:** text"
const TURN = /^\s*(?:\[?\(?\d{1,2}:\d{2}(?::\d{2})?\)?\]?\s*)?\**(\p{L}[\p{L}\p{N}_ .'-]{0,30}?)\**\s*(?:\(\d{1,2}:\d{2}(?::\d{2})?\))?\s*:\**\s+(.*)$/u;
const FOUNDER_HINTS = /^(q|interviewer|me|founder|i|host|us|we)$/i;

export function splitInterviews(raw: string): { title: string; body: string }[] {
  const out: { title: string; lines: string[] }[] = [];
  let cur: { title: string; lines: string[] } | null = null;
  for (const line of raw.replace(/\r\n?/g, '\n').split('\n')) {
    const sep = line.match(SEPARATOR);
    if (sep && !TURN.test(line)) {
      cur = { title: sep[1] || `Interview ${out.length + 1}`, lines: [] };
      out.push(cur);
      continue;
    }
    if (!cur) { cur = { title: 'Interview 1', lines: [] }; out.push(cur); }
    cur.lines.push(line);
  }
  return out
    .map((c, i) => ({ title: c.title.replace(/^interview\s*[:\-]?\s*/i, '') || `Interview ${i + 1}`, body: c.lines.join('\n').trim() }))
    .filter((c) => c.body.length > 0);
}

/** Pick the founder label: an explicit hint wins, else whoever asks the most questions per turn. */
export function detectFounder(turns: { speaker: string; text: string }[], hint?: string): string {
  const labels = [...new Set(turns.map((t) => t.speaker))];
  if (hint) {
    const h = labels.find((l) => l.toLowerCase() === hint.trim().toLowerCase());
    if (h) return h;
  }
  const named = labels.find((l) => FOUNDER_HINTS.test(l));
  if (named) return named;
  let best = labels[0] ?? '', bestScore = -1;
  for (const l of labels) {
    const mine = turns.filter((t) => t.speaker === l);
    const score = mine.filter((t) => t.text.trim().endsWith('?')).length / Math.max(1, mine.length);
    if (score > bestScore) { best = l; bestScore = score; }
  }
  return best;
}

export function parseInterview(id: string, title: string, body: string, founderHint?: string): Interview {
  const raw: { speaker: string; text: string }[] = [];
  for (const line of body.split('\n')) {
    if (!line.trim()) continue;
    const m = line.match(TURN);
    if (m) raw.push({ speaker: m[1].trim(), text: m[2].trim() });
    else if (raw.length) raw[raw.length - 1].text += ' ' + line.trim(); // continuation line
    else raw.push({ speaker: 'Unknown', text: line.trim() });
  }
  const founderLabel = detectFounder(raw, founderHint);
  const turns: Turn[] = raw.map((r, index) => ({
    id: `${id}-t${index + 1}`, interviewId: id, index, speaker: r.speaker,
    role: r.speaker === founderLabel ? 'founder' : 'customer', text: r.text,
  }));
  return { id, title, turns, founderLabel };
}

export function parseTranscripts(raw: string, founderHint?: string): Interview[] {
  return splitInterviews(raw).map((c, i) => parseInterview(`i${i + 1}`, c.title, c.body, founderHint));
}

/** Founder share of words spoken (0..1). The Mom Test rule of thumb: talk less than ~30%. */
export function talkShare(iv: Interview): number {
  const words = (t: Turn) => t.text.split(/\s+/).filter(Boolean).length;
  const f = iv.turns.filter((t) => t.role === 'founder').reduce((s, t) => s + words(t), 0);
  const all = iv.turns.reduce((s, t) => s + words(t), 0);
  return all ? f / all : 0;
}
