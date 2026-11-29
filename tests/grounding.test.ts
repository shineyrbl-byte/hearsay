import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTranscripts } from '../src/parse.ts';
import { appearsIn, ground } from '../src/grounding.ts';
import { gap, scoreAssumption } from '../src/score.ts';
import type { Evidence } from '../src/types.ts';

const ivs = parseTranscripts(`Me: How do you get paid?
Jo: Last month I chased four invoices, it took me about three hours. I’d pay for something that does it.
Me: Would you use it?
Jo: Love the idea!`);
const as = [{ id: 'a1', text: 'Freelancers lose hours chasing invoices' }];

test('appearsIn tolerates case, punctuation, curly quotes and ellipses', () => {
  assert.ok(appearsIn('last month I chased four invoices', ivs[0].turns[1].text));
  assert.ok(appearsIn("I'd pay for something", ivs[0].turns[1].text));
  assert.ok(appearsIn('Last month … three hours', ivs[0].turns[1].text));
  assert.ok(!appearsIn('three hours … last month', ivs[0].turns[1].text));
});

test('rejects invented quotes and founder words, keeps verbatim ones', () => {
  const r = ground([
    { turnId: 'i1-t2', quote: 'Last month I chased four invoices', type: 'past_behavior', assumptionId: 'a1', stance: 'supports' },
    { turnId: 'i1-t2', quote: 'I chase invoices every single day', type: 'past_behavior', assumptionId: 'a1', stance: 'supports' },
    { quote: 'Would you use it?', type: 'hypothetical', assumptionId: 'a1', stance: 'supports' },
    { quote: 'Love the idea', type: 'nonsense' },
  ], ivs, as);
  assert.equal(r.evidence.length, 1);
  assert.deepEqual(r.rejected.map((x) => x.reason), ['not-verbatim', 'founder-words', 'bad-schema']);
});

test('finds the right turn even if the model names the wrong one', () => {
  const r = ground([{ turnId: 'i1-t1', quote: 'Love the idea!', type: 'compliment', assumptionId: 'a1', stance: 'supports' }], ivs, as);
  assert.equal(r.evidence[0].turnId, 'i1-t4');
});

test('guard downgrades a hypothetical the model called strong', () => {
  const r = ground([{ quote: "I'd pay for something that does it", type: 'spent', assumptionId: 'a1', stance: 'supports' }], ivs, as);
  assert.equal(r.evidence[0].type, 'hypothetical');
  assert.equal(r.downgrades[0].from, 'spent');
});

const ev = (type: Evidence['type'], stance: Evidence['stance'], interviewId = 'i1'): Evidence =>
  ({ id: 'x', turnId: 't', interviewId, quote: 'q', type, assumptionId: 'a1', stance, why: '', source: 'ai' });

test('compliments and hypotheticals never make an assumption "supported"', () => {
  const s = scoreAssumption(as[0], [ev('compliment', 'supports'), ev('hypothetical', 'supports'), ev('compliment', 'supports')], 3);
  assert.equal(s.verdict, 'untested');
  assert.equal(s.discounted, 3);
});

test('verdict thresholds and single-source caveat', () => {
  assert.equal(scoreAssumption(as[0], [ev('past_behavior', 'supports'), ev('spent', 'supports', 'i2')], 3).verdict, 'supported');
  assert.equal(scoreAssumption(as[0], [ev('past_behavior', 'supports'), ev('past_behavior', 'contradicts', 'i2')], 3).verdict, 'mixed');
  assert.equal(scoreAssumption(as[0], [ev('past_behavior', 'contradicts'), ev('workaround', 'contradicts', 'i2')], 3).verdict, 'refuted');
  const one = scoreAssumption(as[0], [ev('past_behavior', 'supports'), ev('spent', 'supports')], 4);
  assert.match(one.caveats[0], /single interviewee/);
});

test('gap: opposite calls and confident-gut-no-evidence are hard', () => {
  assert.equal(gap('supported', 'supported'), 'agree');
  assert.equal(gap('supported', 'refuted'), 'hard');
  assert.equal(gap('supported', 'untested'), 'hard');
  assert.equal(gap('supported', 'mixed'), 'soft');
});
