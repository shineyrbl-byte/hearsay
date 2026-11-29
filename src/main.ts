import './style.css';
import type { Assumption, Evidence, EvidenceType, Interview, Stance, Verdict } from './types.ts';
import { parseTranscripts, talkShare } from './parse.ts';
import { flagQuestions } from './rules.ts';
import { gap, scoreAssumption, TYPE_LABEL, WEIGHTS, type Score } from './score.ts';
import { analyse, nextQuestions, type Analysis, type NextQuestion, type TraceStep } from './agent.ts';
import { SAMPLE_ASSUMPTIONS, SAMPLE_TRANSCRIPTS } from './sample.ts';
import { buildLog, timeSaved } from './report.ts';

// ---------- state ----------
type Step = 1 | 2 | 3 | 4 | 5;
type Choice = 'accept' | 'override' | 'more';
export interface Decision { choice?: Choice; overrideTo?: Verdict; reason: string }
export interface Challenge { evidenceId: string; field: 'type' | 'stance' | 'assumption' | 'reject'; from: string; to: string; at: string }

const store = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } },
  set: (k: string, v: string) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* private mode */ } },
};

const S = {
  step: 1 as Step,
  assumptionsText: '',
  transcriptsText: '',
  founderHint: '',
  useAi: true,
  key: store.get('hearsay.groqKey'),
  showSettings: false,
  interviews: [] as Interview[],
  assumptions: [] as Assumption[],
  gut: {} as Record<string, Verdict>,
  gutLockedAt: '',
  analysing: false,
  analysis: null as Analysis | null,
  analysisPromise: null as Promise<void> | null,
  evidence: [] as Evidence[],
  challenges: [] as Challenge[],
  editing: '' as string,
  decisions: {} as Record<string, Decision>,
  questions: null as NextQuestion[] | null,
  questionsLoading: false,
  questionsError: '',
  trace: [] as TraceStep[],
  drawer: null as { interviewId: string; turnId?: string; quote?: string } | null,
  t: { start: 0, analysed: 0, revealed: 0, decided: 0 },
  error: '',
};

// ---------- helpers ----------
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const VERDICTS: Verdict[] = ['supported', 'mixed', 'refuted', 'untested'];
const V_LABEL: Record<Verdict, string> = { supported: 'Supported', mixed: 'Mixed', refuted: 'Refuted', untested: 'Not enough evidence' };
const GUT_LABEL: Record<Verdict, string> = { supported: 'Supported', mixed: 'Mixed', refuted: 'Refuted', untested: 'No idea yet' };
const vBadge = (v: Verdict, label = V_LABEL[v]) => `<span class="v ${v}">${esc(label)}</span>`;
const TYPES = Object.keys(TYPE_LABEL) as EvidenceType[];
const ivTitle = (id: string) => S.interviews.find((i) => i.id === id)?.title ?? id;
const scores = (): Score[] => S.assumptions.map((a) => scoreAssumption(a, S.evidence, S.interviews.length));
const aText = (id: string | null) => S.assumptions.find((a) => a.id === id)?.text ?? '';

function parseInputs() {
  S.assumptions = S.assumptionsText.split('\n').map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean).slice(0, 8)
    .map((text, i) => ({ id: `a${i + 1}`, text }));
  S.interviews = parseTranscripts(S.transcriptsText, S.founderHint || undefined);
}

// ---------- step 1: inputs ----------
function viewInputs(): string {
  parseInputs();
  const ivs = S.interviews;
  const custTurns = ivs.reduce((n, i) => n + i.turns.filter((t) => t.role === 'customer').length, 0);
  const ready = S.assumptions.length > 0 && ivs.length > 0 && custTurns > 0;
  return `
  <div class="card">
    <h2>What do you believe, and what did they say?</h2>
    <p class="sub">List the assumptions your startup rests on, then paste your customer interview transcripts (any tool's export works: <code>Name: text</code> lines, separate interviews with <code>=== Interview: Name ===</code>).</p>
    <div class="grid2">
      <div>
        <label class="f" for="as">Assumptions <small>one per line, up to 8</small></label>
        <textarea id="as" rows="12" data-bind="assumptionsText" placeholder="Freelance designers lose 2+ hours a month chasing late payments">${esc(S.assumptionsText)}</textarea>
        <label class="f mt" for="fh">Your name in the transcripts <small>optional, auto-detected</small></label>
        <input type="text" id="fh" data-bind="founderHint" placeholder="e.g. Me, Interviewer, Sam" value="${esc(S.founderHint)}" />
      </div>
      <div>
        <label class="f" for="tr">Interview transcripts</label>
        <textarea id="tr" class="mono" rows="18" data-bind="transcriptsText" placeholder="=== Interview: Maya ===&#10;Me: Tell me about the last time a client paid late.&#10;Maya: October. They paid 47 days late...">${esc(S.transcriptsText)}</textarea>
      </div>
    </div>
    <div class="mt" id="preview">${previewHtml()}</div>
    <p class="muted" style="margin:8px 0 0">🔒 Nothing is stored. ${S.useAi ? 'In AI mode, each interview is sent to a free Groq-hosted model to pull out quotes.' : 'Rules-only mode: nothing leaves your browser.'} Only paste interviews you have consent to use, and consider removing surnames and contact details.</p>
    <div class="row mt">
      <button class="btn" data-act="sample">Load sample interviews</button>
      <button class="btn ghost" data-act="settings">⚙ Model settings</button>
      <span class="spacer" style="flex:1"></span>
      <button class="btn primary" data-act="start" ${ready ? '' : 'disabled'}>Next: make your blind call →</button>
    </div>
    ${S.showSettings ? settingsHtml() : ''}
  </div>
  ${howItWorks()}`;
}

function previewHtml(): string {
  const ivs = S.interviews;
  if (!ivs.length) return `<p class="muted">Nothing parsed yet.</p>`;
  return `<div class="chips">${ivs.map((iv) => {
    const c = iv.turns.filter((t) => t.role === 'customer').length;
    return `<span class="chip">${esc(iv.title)} · ${c} answers · founder = ${esc(iv.founderLabel)}</span>`;
  }).join('')}</div>
  <p class="muted" style="margin:6px 0 0">${S.assumptions.length} assumptions · ${ivs.length} interviews. Wrong founder? Type your name above.</p>`;
}

function settingsHtml(): string {
  return `<div class="card mt" style="background:var(--paper)">
    <h3>Model settings</h3>
    <p class="sub">Hearsay runs on <b>free models only</b>: OpenAI's open-weight gpt-oss-120b on Groq's free tier (server key), with gpt-oss-20b as fallback. If those are ever retired, the server picks the best open model Groq still offers. You can paste your own free Groq key (stored only in this browser), or switch AI off and use the explainable keyword rules.</p>
    <label class="row"><input type="checkbox" data-act="toggleAi" ${S.useAi ? 'checked' : ''}/> Use the AI agent (off = rules only, fully offline)</label>
    <label class="f mt" for="key">Your own Groq key <small>optional, free at console.groq.com, never sent anywhere but our model endpoint</small></label>
    <input type="password" id="key" data-bind="key" value="${esc(S.key)}" placeholder="gsk_..." autocomplete="off" />
  </div>`;
}

function howItWorks(): string {
  return `<div class="card">
    <h3>How Hearsay keeps you in charge</h3>
    <div class="stats mt">
      <div class="stat"><b>1</b><span><b style="font-size:14px;display:inline">You call it first.</b> Before you see any AI output, you record your gut verdict. No anchoring.</span></div>
      <div class="stat"><b>2</b><span><b style="font-size:14px;display:inline">Only verbatim quotes count.</b> Any quote the model can't point to in the transcript is thrown out, and you see what was thrown out.</span></div>
      <div class="stat"><b>3</b><span><b style="font-size:14px;display:inline">Compliments weigh zero.</b> "Love it" and "I'd pay" never validate anything. The scoring is plain arithmetic you can read.</span></div>
      <div class="stat"><b>4</b><span><b style="font-size:14px;display:inline">You decide.</b> Where your gut and the evidence disagree, you accept, override with a reason, or go get more data.</span></div>
    </div>
  </div>`;
}

// ---------- step 2: blind call ----------
function viewBlind(): string {
  const all = S.assumptions.every((a) => S.gut[a.id]);
  const status = S.analysing
    ? `<span class="bg-status"><span class="spin"></span>Hearsay is reading your ${S.interviews.length} interviews in the background. Results stay hidden until you lock your calls.</span>`
    : S.analysis ? `<span class="bg-status">✓ Analysis ready (hidden). Lock your calls to see it.</span>` : '';
  return `<div class="card">
    <h2>🧑‍⚖️ Checkpoint 1: your blind call</h2>
    <p class="sub">Before Hearsay shows you anything: from memory, how did your interviews go? Founders tend to remember the enthusiasm and forget the facts. This is the baseline we compare the evidence against.</p>
    <div class="blind">
      ${S.assumptions.map((a) => `<div class="a">
        <div>${esc(a.text)}</div>
        <div class="seg" role="radiogroup" aria-label="Gut call for ${esc(a.text)}">
          ${VERDICTS.map((v) => `<button role="radio" aria-checked="${S.gut[a.id] === v}" class="${S.gut[a.id] === v ? 'sel ' + v : ''}" data-act="gut" data-a="${a.id}" data-v="${v}">${GUT_LABEL[v]}</button>`).join('')}
        </div>
      </div>`).join('')}
    </div>
    <div class="row mt">${status}<span style="flex:1"></span>
      <button class="btn ghost" data-act="go" data-step="1">← Edit inputs</button>
      <button class="btn primary" data-act="lock" ${all ? '' : 'disabled'}>Lock my calls and show the evidence →</button>
    </div>
  </div>`;
}

// ---------- step 3: evidence board ----------
function evCard(e: Evidence): string {
  const w = WEIGHTS[e.type];
  const challenged = S.challenges.some((c) => c.evidenceId === e.id);
  const editing = S.editing === e.id;
  return `<div class="ev ${e.stance} ${w === 0 ? 'zero' : ''} ${editing ? 'editing' : ''}">
    <q><span>${esc(e.quote)}</span></q>
    <div class="meta">
      <span class="type ${w > 0 ? 'strong' : ''}">${TYPE_LABEL[e.type]} · ${w > 0 ? '+' + w : '0'}</span>
      <span>${e.stance === 'supports' ? 'supports' : e.stance === 'contradicts' ? 'contradicts' : 'neutral'}</span>
      <span>· ${esc(ivTitle(e.interviewId))}</span>
      ${challenged ? '<span class="challenged">✎ you changed this</span>' : ''}
      ${e.source === 'rules' ? '<span class="chip">rule</span>' : ''}
    </div>
    ${e.why ? `<div class="why">${esc(e.why)}</div>` : ''}
    <div class="row" style="gap:12px">
      <button class="linkish" data-act="openTurn" data-iv="${e.interviewId}" data-turn="${e.turnId}" data-q="${esc(e.quote)}">See in transcript</button>
      <button class="linkish" data-act="edit" data-e="${e.id}">${editing ? 'Done' : 'Challenge this'}</button>
    </div>
    <div class="tools">
      <select data-act="setType" data-e="${e.id}" aria-label="Evidence type">${TYPES.map((t) => `<option value="${t}" ${t === e.type ? 'selected' : ''}>${TYPE_LABEL[t]} (${WEIGHTS[t]})</option>`).join('')}</select>
      <select data-act="setStance" data-e="${e.id}" aria-label="Stance">${(['supports', 'contradicts', 'neutral'] as Stance[]).map((s) => `<option ${s === e.stance ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <select data-act="setAssumption" data-e="${e.id}" aria-label="Assumption">
        <option value="" ${e.assumptionId ? '' : 'selected'}>(no assumption: surprise)</option>
        ${S.assumptions.map((a) => `<option value="${a.id}" ${a.id === e.assumptionId ? 'selected' : ''}>${esc(a.text.slice(0, 50))}</option>`).join('')}
      </select>
      <button class="btn small" data-act="reject" data-e="${e.id}">Not evidence: remove</button>
    </div>
  </div>`;
}

function assumptionCard(a: Assumption, s: Score): string {
  const mine = S.evidence.filter((e) => e.assumptionId === a.id);
  const strongFor = mine.filter((e) => WEIGHTS[e.type] > 0 && e.stance === 'supports');
  const strongAgainst = mine.filter((e) => WEIGHTS[e.type] > 0 && e.stance === 'contradicts');
  const zero = mine.filter((e) => WEIGHTS[e.type] === 0 || e.stance === 'neutral').filter((e) => !strongFor.includes(e) && !strongAgainst.includes(e));
  const g = gap(S.gut[a.id], s.verdict);
  const total = Math.max(1, s.support + s.against);
  return `<div class="card ass" id="card-${a.id}">
    <div class="ass-head">
      <div class="t">${esc(a.text)}</div>
      <div class="calls">
        <span>You said ${vBadge(S.gut[a.id], GUT_LABEL[S.gut[a.id]])}</span>
        <span>Evidence says ${vBadge(s.verdict)}</span>
        <span class="gap ${g}">${g === 'agree' ? 'agrees' : g === 'soft' ? 'differs' : 'clashes'}</span>
      </div>
      <div class="meter" title="${esc(s.math)}"><span class="f" style="width:${(s.support / total) * 100}%"></span><span class="a" style="width:${(s.against / total) * 100}%"></span></div>
      <div class="math">${esc(s.math)}</div>
      ${s.caveats.map((c) => `<div class="caveat">${esc(c)}</div>`).join('')}
    </div>
    <details class="ev-group" ${strongFor.length ? 'open' : ''}><summary>Strong evidence for (${strongFor.length})</summary>${strongFor.map(evCard).join('') || '<p class="muted">None.</p>'}</details>
    <details class="ev-group" ${strongAgainst.length ? 'open' : ''}><summary>Strong evidence against (${strongAgainst.length})</summary>${strongAgainst.map(evCard).join('') || '<p class="muted">None found. Did you ask questions that could have produced any?</p>'}</details>
    <details class="ev-group"><summary>Discounted: compliments, hypotheticals, requests (${zero.length})</summary>${zero.map(evCard).join('') || '<p class="muted">None.</p>'}</details>
  </div>`;
}

function viewBoard(): string {
  const an = S.analysis!;
  const sc = scores();
  const surprises = S.evidence.filter((e) => !e.assumptionId);
  return `
  ${an.mode === 'rules' ? `<div class="note warn" style="margin-bottom:14px">${an.fallbackReason ? `The AI model was unavailable (${esc(an.fallbackReason)}), so ` : ''}This board was built by <b>keyword rules only</b>. It's rougher: check the assumption links and stances, and use "Challenge this" freely.</div>` : ''}
  <div class="board">
    <div>
      <div class="row" style="margin-bottom:12px"><h2 style="flex:1">The evidence board</h2><button class="btn primary" data-act="go" data-step="4">Next: decide →</button></div>
      ${S.assumptions.map((a, i) => assumptionCard(a, sc[i])).join('')}
      ${surprises.length ? `<div class="card ass"><div class="ass-head"><div class="t">Surprises: things you didn't have an assumption for</div><p class="muted" style="margin:0">Unknown unknowns are often the most valuable thing an interview gives you.</p></div><div class="ev-group">${surprises.map(evCard).join('')}</div></div>` : ''}
    </div>
    <div class="side">
      ${mirrorHtml()}
      ${traceHtml()}
    </div>
  </div>`;
}

function mirrorHtml(): string {
  return `<div class="card"><h3>🪞 Interviewer mirror</h3><p class="muted" style="margin:0 0 6px">How you asked shapes what you heard. Line marks the 30% talk-time rule of thumb.</p>
    ${S.interviews.map((iv) => {
      const share = talkShare(iv);
      const flags = flagQuestions(iv).filter((f) => f.kind !== 'good');
      const good = flagQuestions(iv).filter((f) => f.kind === 'good').length;
      return `<div class="mirror-iv">
        <div class="row" style="justify-content:space-between"><b style="font-size:13.5px">${esc(iv.title)}</b><button class="linkish" data-act="openTurn" data-iv="${iv.id}">transcript</button></div>
        <div class="talk"><span>You talked</span><span class="bar ${share > 0.3 ? 'over' : ''}"><i style="width:${Math.round(share * 100)}%"></i></span><span>${Math.round(share * 100)}%</span></div>
        ${flags.map((f) => {
          const t = iv.turns.find((x) => x.id === f.turnId)!;
          return `<div class="qflag ${f.kind}"><b>${f.kind}</b>: “${esc(t.text.length > 90 ? t.text.slice(0, 90) + '…' : t.text)}”<br><span class="muted">${esc(f.tip)}</span></div>`;
        }).join('')}
        ${good ? `<div class="muted" style="margin-top:4px">✓ ${good} past-focused, open question${good > 1 ? 's' : ''}</div>` : ''}
      </div>`;
    }).join('')}
  </div>`;
}

function traceHtml(): string {
  const an = S.analysis!;
  const tokens = S.trace.reduce((n, t) => n + (t.tokens ?? 0), 0);
  const calls = S.trace.filter((t) => t.model).length;
  return `<div class="card"><h3>🔎 What the agent did</h3>
    <div class="trace">${S.trace.map((t) => `<div class="s ${t.status}"><div><b>${esc(t.label)}</b>${t.ms > 50 ? ` <span class="muted">${(t.ms / 1000).toFixed(1)}s</span>` : ''}<div class="d">${esc(t.detail)}${t.model ? ` · ${esc(t.model)}${t.tokens ? `, ${t.tokens} tokens` : ''}` : ''}</div></div></div>`).join('')}</div>
    ${calls ? `<p class="muted mt" style="margin-bottom:0">${calls} free model calls · ${tokens.toLocaleString()} tokens · €0</p>` : ''}
    ${an.rejected.length ? `<details class="mt"><summary class="muted" style="cursor:pointer">Thrown out by the grounding check (${an.rejected.length})</summary>
      ${an.rejected.slice(0, 30).map((r) => `<div class="rej"><b>${r.reason}</b>: <s>${esc(String(r.item.quote ?? '').slice(0, 140))}</s></div>`).join('')}</details>` : ''}
    ${an.downgrades.length ? `<details class="mt"><summary class="muted" style="cursor:pointer">Downgraded by rules (${an.downgrades.length})</summary>
      ${an.downgrades.map((d) => `<div class="qflag"><b>${TYPE_LABEL[d.from]} → ${TYPE_LABEL[d.to]}</b>: matched “${esc(d.match)}”</div>`).join('')}</details>` : ''}
  </div>`;
}

// ---------- step 4: decide ----------
function viewDecide(): string {
  const sc = scores();
  const order = S.assumptions.map((a, i) => ({ a, s: sc[i], g: gap(S.gut[a.id], sc[i].verdict) }))
    .sort((x, y) => ({ hard: 0, soft: 1, agree: 2 })[x.g] - ({ hard: 0, soft: 1, agree: 2 })[y.g]);
  const done = order.every(({ a }) => decisionValid(S.decisions[a.id]));
  return `<div class="card decide">
    <h2>🧑‍⚖️ Checkpoint 2: you make the call</h2>
    <p class="sub">Hearsay found the evidence; deciding what it means is your job. Clashes between your gut and the evidence come first. Overriding is allowed, but you'll have to write down why: that sentence goes in your decision log.</p>
    ${order.map(({ a, s, g }) => {
      const d = S.decisions[a.id] ?? { reason: '' };
      return `<div class="a ${g}">
        <div class="row"><b style="flex:1;font-family:var(--serif);font-size:16.5px">${esc(a.text)}</b><span class="gap ${g}">${g === 'agree' ? 'agrees' : g === 'soft' ? 'differs' : 'clashes'}</span></div>
        <div class="calls"><span>Gut: ${vBadge(S.gut[a.id], GUT_LABEL[S.gut[a.id]])}</span><span>Evidence: ${vBadge(s.verdict)}</span><span class="math">${esc(s.math)}</span>
          <button class="linkish" data-act="jump" data-a="${a.id}">review evidence</button></div>
        <div class="choice" role="radiogroup">
          <label><input type="radio" name="d-${a.id}" data-act="decide" data-a="${a.id}" value="accept" ${d.choice === 'accept' ? 'checked' : ''}/> Accept: ${esc(V_LABEL[s.verdict].toLowerCase())}</label>
          <label><input type="radio" name="d-${a.id}" data-act="decide" data-a="${a.id}" value="override" ${d.choice === 'override' ? 'checked' : ''}/> Override</label>
          <label><input type="radio" name="d-${a.id}" data-act="decide" data-a="${a.id}" value="more" ${d.choice === 'more' ? 'checked' : ''}/> Needs more interviews</label>
        </div>
        ${d.choice === 'override' ? `<div class="row">
          <select data-act="overrideTo" data-a="${a.id}" style="width:auto">${VERDICTS.filter((v) => v !== s.verdict).map((v) => `<option value="${v}" ${d.overrideTo === v ? 'selected' : ''}>I judge it: ${V_LABEL[v]}</option>`).join('')}</select>
          <input type="text" data-reason="${a.id}" value="${esc(d.reason)}" placeholder="Why? What do you know that the transcripts don't show? (min. 20 characters)" style="flex:1;min-width:240px" />
        </div>` : d.choice ? `<input type="text" data-reason="${a.id}" value="${esc(d.reason)}" placeholder="Optional note for your log" />` : ''}
      </div>`;
    }).join('')}
    <div class="row mt"><button class="btn ghost" data-act="go" data-step="3">← Back to evidence</button><span style="flex:1"></span>
      <span class="muted" id="decide-hint">${done ? '' : 'Decide every assumption to continue (overrides need a reason).'}</span>
      <button class="btn primary" data-act="finish" ${done ? '' : 'disabled'}>Log decisions and plan next interviews →</button></div>
  </div>`;
}

function decisionValid(d?: Decision): boolean {
  if (!d?.choice) return false;
  if (d.choice === 'override') return d.reason.trim().length >= 20;
  return true;
}

// ---------- step 5: log ----------
function viewLog(): string {
  const sc = scores();
  const md = buildLog({ S, scores: sc, V_LABEL, GUT_LABEL });
  const ts = timeSaved(S, sc);
  return `<div class="card">
    <h2>Your decision log and next interview</h2>
    <p class="sub">Everything you decided, why, and what the evidence was, ready to share with a co-founder or paste into Notion.</p>
    <div class="stats">
      <div class="stat"><b>${ts.manualMin} min</b><span>estimated manual synthesis (${ts.words.toLocaleString()} words read twice, ${ts.items} quotes tagged, write-up)</span></div>
      <div class="stat"><b>${ts.agentMin} min</b><span>with Hearsay: ${ts.agentSec}s agent run + ${ts.reviewMin} min of your review (measured)</span></div>
      <div class="stat"><b>${ts.savedPct}%</b><span>time saved on this batch</span></div>
      <div class="stat"><b>${ts.changed}</b><span>AI tags you challenged · ${ts.overrides} overrides with reasons</span></div>
    </div>
  </div>
  <div class="card">
    <div class="row"><h3 style="flex:1">Next interview: questions aimed at your weakest assumptions</h3>
      ${S.questions || S.questionsLoading ? '' : `<button class="btn primary" data-act="questions">Draft questions</button>`}</div>
    ${S.questionsLoading ? `<p class="bg-status mt"><span class="spin"></span>Drafting, then checking every question against the leading-question rules…</p>` : ''}
    ${S.questionsError ? `<div class="note err mt">${esc(S.questionsError)}</div>` : ''}
    ${S.questions ? `<p class="muted">Every question was checked by the same rules that flagged your own questions; any that still break them are marked.</p><ol class="qs">${S.questions.map((q) => `<li><div class="q">${esc(q.question)}</div><div class="lf">${q.assumptionId ? `<b>${esc(aText(q.assumptionId).slice(0, 60))}</b> · ` : ''}Listen for: ${esc(q.listenFor)}</div>${q.flag ? `<div class="flag">⚠ ${esc(q.flag)}: consider rewording</div>` : ''}</li>`).join('')}</ol>` : ''}
  </div>
  <div class="card">
    <div class="row"><h3 style="flex:1">Decision log (Markdown)</h3>
      <button class="btn small" data-act="copy">Copy</button><button class="btn small" data-act="download">Download .md</button></div>
    <pre class="log mt" id="log">${esc(md)}</pre>
    <div class="row mt"><button class="btn ghost" data-act="go" data-step="4">← Back</button><span style="flex:1"></span><button class="btn" data-act="restart">Start a new batch</button></div>
  </div>`;
}

// ---------- drawer ----------
function drawerHtml(): string {
  if (!S.drawer) return '';
  const iv = S.interviews.find((i) => i.id === S.drawer!.interviewId);
  if (!iv) return '';
  const flags = new Map(flagQuestions(iv).map((f) => [f.turnId, f]));
  const q = S.drawer.quote;
  const mark = (text: string) => {
    if (!q) return esc(text);
    const at = text.toLowerCase().indexOf(q.toLowerCase());
    return at < 0 ? esc(text) : esc(text.slice(0, at)) + '<mark>' + esc(text.slice(at, at + q.length)) + '</mark>' + esc(text.slice(at + q.length));
  };
  return `<div class="drawer-bg" data-act="closeDrawer"></div>
  <aside class="drawer" role="dialog" aria-label="Transcript">
    <header><h3>${esc(iv.title)}</h3><button class="btn small" data-act="closeDrawer">Close</button></header>
    <div class="body">${iv.turns.map((t) => {
      const f = flags.get(t.id);
      return `<div class="turn ${t.role} ${t.id === S.drawer!.turnId ? 'focus' : ''}" id="turn-${t.id}">
        <div class="who">${esc(t.speaker)}${f && f.kind !== 'good' ? `<span class="type" style="background:var(--against-bg);color:var(--against)">${f.kind}</span>` : ''}</div>
        <div>${t.id === S.drawer!.turnId ? mark(t.text) : esc(t.text)}</div></div>`;
    }).join('')}</div>
  </aside>`;
}

// ---------- shell ----------
const STEPS: { n: Step; label: string; human?: boolean }[] = [
  { n: 1, label: 'Inputs' }, { n: 2, label: 'Blind call', human: true }, { n: 3, label: 'Evidence' }, { n: 4, label: 'Decide', human: true }, { n: 5, label: 'Log' },
];
let maxStep: Step = 1;

function render() {
  const app = document.getElementById('app')!;
  const body = S.step === 1 ? viewInputs() : S.step === 2 ? viewBlind() : S.step === 3 ? viewBoard() : S.step === 4 ? viewDecide() : viewLog();
  const aiOn = S.useAi;
  app.innerHTML = `<div class="wrap">
    <header class="top">
      <a class="brand" href="#" data-act="restart"><img src="/icon.svg" alt="" /><h1>Hearsay</h1></a>
      <span class="tag">your customer interviews, cross-examined</span>
      <span class="spacer"></span>
      <span class="pill ${aiOn ? 'on' : 'off'}">${aiOn ? 'Free open-weight AI: gpt-oss on Groq' : 'Rules only (offline)'}</span>
    </header>
    <nav class="steps" aria-label="Progress">${STEPS.map((s) => `<button class="${s.n === S.step ? 'cur' : s.n <= maxStep ? 'done' : ''}" ${s.n <= maxStep && s.n !== S.step ? `data-act="go" data-step="${s.n}"` : 'tabindex="-1"'}><span class="n">${s.n}</span>${s.label}${s.human ? '<span class="human">you</span>' : ''}</button>`).join('')}</nav>
    ${S.error ? `<div class="note err" style="margin-bottom:14px">${esc(S.error)}</div>` : ''}
    <main>${body}</main>
    <p class="foot">Hearsay runs only on free models and keeps your transcripts out of any database. <a href="https://github.com/shineyrbl-byte/hearsay" target="_blank" rel="noopener">Source & docs</a></p>
  </div>${drawerHtml()}`;
  if (S.drawer?.turnId) document.getElementById('turn-' + S.drawer.turnId)?.scrollIntoView({ block: 'center' });
}

function go(step: Step) {
  if (step > maxStep) return;
  S.step = step; S.error = '';
  render(); window.scrollTo({ top: 0 });
}

// ---------- actions ----------
function startAnalysis() {
  S.analysing = true; S.analysis = null; S.trace = []; S.t.start = Date.now();
  const assumptions = S.assumptions, interviews = S.interviews;
  S.analysisPromise = analyse(interviews, assumptions, { useAi: S.useAi, key: S.key || undefined, onStep: (s) => { S.trace.push(s); } })
    .then((a) => {
      S.analysis = a; S.trace = a.trace; S.evidence = a.evidence.map((e) => ({ ...e })); S.challenges = [];
      S.t.analysed = Date.now();
    })
    .catch((e) => { S.error = 'Analysis failed: ' + (e instanceof Error ? e.message : String(e)); })
    .finally(() => { S.analysing = false; if (S.step === 2) render(); });
}

function challenge(id: string, field: Challenge['field'], to: string) {
  const e = S.evidence.find((x) => x.id === id);
  if (!e) return;
  const from = field === 'type' ? e.type : field === 'stance' ? e.stance : field === 'assumption' ? (e.assumptionId ?? '') : e.quote;
  if (field === 'type') e.type = to as EvidenceType;
  if (field === 'stance') e.stance = to as Stance;
  if (field === 'assumption') e.assumptionId = to || null;
  if (field === 'reject') S.evidence = S.evidence.filter((x) => x.id !== id);
  S.challenges.push({ evidenceId: id, field, from, to, at: new Date().toISOString() });
}

async function draftQuestions() {
  S.questionsLoading = true; S.questionsError = ''; render();
  const sc = scores();
  const payload = S.assumptions.map((a, i) => ({
    ...a, verdict: S.decisions[a.id]?.choice === 'override' ? (S.decisions[a.id].overrideTo ?? sc[i].verdict) : sc[i].verdict,
    summary: `${sc[i].math}${S.decisions[a.id]?.choice === 'more' ? '; founder wants more data' : ''}`,
  }));
  try {
    if (!S.useAi) throw new Error('rules');
    S.questions = await nextQuestions(payload, { key: S.key || undefined, onStep: (s) => S.trace.push(s) });
  } catch (e) {
    S.questions = fallbackQuestions(payload);
    if (!(e instanceof Error && e.message === 'rules')) S.questionsError = `The model was unavailable (${e instanceof Error ? e.message : e}), so these are template questions.`;
  }
  S.questionsLoading = false; render();
}

function fallbackQuestions(as: (Assumption & { verdict: string })[]): NextQuestion[] {
  const weak = as.filter((a) => a.verdict !== 'supported');
  return (weak.length ? weak : as).flatMap((a) => [
    { assumptionId: a.id, question: `Tell me about the last time this came up for you: ${a.text.toLowerCase()}?`, listenFor: 'A specific, dated event with details.' },
    { assumptionId: a.id, question: 'What have you already tried to deal with it, and what did that cost you?', listenFor: 'Money or hours already spent, tools paid for, workarounds.' },
  ]).slice(0, 7);
}

function onClick(ev: MouseEvent) {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el || el.tagName === 'SELECT' || (el as HTMLInputElement).type === 'radio' || (el as HTMLInputElement).type === 'checkbox') return;
  const act = el.dataset.act!;
  if (el.tagName === 'A') ev.preventDefault();
  switch (act) {
    case 'sample':
      S.assumptionsText = SAMPLE_ASSUMPTIONS.join('\n'); S.transcriptsText = SAMPLE_TRANSCRIPTS; S.founderHint = ''; render(); break;
    case 'settings': S.showSettings = !S.showSettings; render(); break;
    case 'start':
      parseInputs(); S.gut = {}; S.decisions = {}; S.questions = null; S.questionsError = ''; S.gutLockedAt = '';
      maxStep = 2; startAnalysis(); go(2); break;
    case 'gut': S.gut[el.dataset.a!] = el.dataset.v as Verdict; render(); break;
    case 'lock':
      S.gutLockedAt = new Date().toISOString();
      if (S.analysing) { el.textContent = 'Waiting for the agent…'; (el as HTMLButtonElement).disabled = true; S.analysisPromise?.then(() => { if (S.analysis) { S.t.revealed = Date.now(); maxStep = 4; go(3); } }); }
      else if (S.analysis) { S.t.revealed = Date.now(); maxStep = 4; go(3); }
      break;
    case 'go': go(Number(el.dataset.step) as Step); break;
    case 'jump': go(3); document.getElementById('card-' + el.dataset.a)?.scrollIntoView({ block: 'start' }); break;
    case 'openTurn': S.drawer = { interviewId: el.dataset.iv!, turnId: el.dataset.turn, quote: el.dataset.q }; render(); break;
    case 'closeDrawer': S.drawer = null; render(); break;
    case 'edit': S.editing = S.editing === el.dataset.e ? '' : el.dataset.e!; render(); break;
    case 'reject': challenge(el.dataset.e!, 'reject', ''); S.editing = ''; render(); break;
    case 'finish': S.t.decided = Date.now(); maxStep = 5; go(5); if (!S.questions) draftQuestions(); break;
    case 'questions': draftQuestions(); break;
    case 'copy': navigator.clipboard?.writeText(document.getElementById('log')!.textContent ?? '').then(() => { el.textContent = 'Copied ✓'; }); break;
    case 'download': {
      const blob = new Blob([document.getElementById('log')!.textContent ?? ''], { type: 'text/markdown' });
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `hearsay-decision-log-${new Date().toISOString().slice(0, 10)}.md` });
      a.click(); URL.revokeObjectURL(a.href); break;
    }
    case 'restart': maxStep = 1; S.analysis = null; S.drawer = null; go(1); break;
  }
}

function onChange(ev: Event) {
  const el = ev.target as HTMLInputElement | HTMLSelectElement;
  const act = el.dataset.act;
  if (act === 'toggleAi') { S.useAi = (el as HTMLInputElement).checked; render(); return; }
  if (act === 'setType') { challenge(el.dataset.e!, 'type', el.value); render(); return; }
  if (act === 'setStance') { challenge(el.dataset.e!, 'stance', el.value); render(); return; }
  if (act === 'setAssumption') { challenge(el.dataset.e!, 'assumption', el.value); render(); return; }
  if (act === 'decide') {
    const id = el.dataset.a!;
    const d = S.decisions[id] ?? { reason: '' };
    d.choice = el.value as Choice;
    if (d.choice === 'override' && !d.overrideTo) {
      const s = scores().find((x) => x.assumptionId === id)!;
      d.overrideTo = VERDICTS.find((v) => v !== s.verdict && v === S.gut[id]) ?? VERDICTS.find((v) => v !== s.verdict);
    }
    S.decisions[id] = d; render(); return;
  }
  if (act === 'overrideTo') { S.decisions[el.dataset.a!].overrideTo = el.value as Verdict; return; }
}

function onInput(ev: Event) {
  const el = ev.target as HTMLInputElement | HTMLTextAreaElement;
  const bind = el.dataset.bind as 'assumptionsText' | 'transcriptsText' | 'founderHint' | 'key' | undefined;
  if (bind) {
    S[bind] = el.value;
    if (bind === 'key') store.set('hearsay.groqKey', el.value.trim());
    if (bind !== 'key') {
      parseInputs();
      const p = document.getElementById('preview'); if (p) p.innerHTML = previewHtml();
      const btn = document.querySelector<HTMLButtonElement>('[data-act="start"]');
      if (btn) btn.disabled = !(S.assumptions.length && S.interviews.some((i) => i.turns.some((t) => t.role === 'customer')));
    }
    return;
  }
  const rid = el.dataset.reason;
  if (rid) {
    S.decisions[rid] = { ...(S.decisions[rid] ?? {}), reason: el.value };
    const done = S.assumptions.every((a) => decisionValid(S.decisions[a.id]));
    const btn = document.querySelector<HTMLButtonElement>('[data-act="finish"]');
    if (btn) btn.disabled = !done;
    const hint = document.getElementById('decide-hint');
    if (hint) hint.textContent = done ? '' : 'Decide every assumption to continue (overrides need a reason).';
  }
}

document.addEventListener('click', onClick);
document.addEventListener('change', onChange);
document.addEventListener('input', onInput);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.drawer) { S.drawer = null; render(); } });
render();

export type AppState = typeof S;
