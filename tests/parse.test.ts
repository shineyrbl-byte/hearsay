import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTranscripts, splitInterviews, talkShare } from '../src/parse.ts';

const two = `=== Interview: Maya (designer) ===
Me: How do you get paid today?
Maya: Mostly bank transfer. Last month I chased four invoices.
It took ages.
Me: How long?
Maya: Maybe three hours total.

=== Interview: Tom ===
[00:00:05] Q: Walk me through your last invoice.
[00:00:09] Tom: I send a PDF from Word.`;

test('splits interviews on === headers and strips "Interview:" prefix', () => {
  const s = splitInterviews(two);
  assert.equal(s.length, 2);
  assert.equal(s[0].title, 'Maya (designer)');
  assert.equal(s[1].title, 'Tom');
});

test('parses turns, continuation lines and timestamps', () => {
  const [a, b] = parseTranscripts(two);
  assert.equal(a.turns.length, 4);
  assert.equal(a.turns[1].text, 'Mostly bank transfer. Last month I chased four invoices. It took ages.');
  assert.equal(b.turns[1].speaker, 'Tom');
  assert.equal(b.turns[1].text, 'I send a PDF from Word.');
});

test('detects founder by label hint words, then by question rate', () => {
  const [a, b] = parseTranscripts(two);
  assert.equal(a.founderLabel, 'Me');
  assert.equal(b.founderLabel, 'Q');
  const [c] = parseTranscripts('Avi: What do you use now?\nJo: Excel.\nAvi: Why Excel?\nJo: Free.');
  assert.equal(c.founderLabel, 'Avi');
  assert.equal(c.turns[1].role, 'customer');
});

test('explicit founder hint wins', () => {
  const [c] = parseTranscripts('Avi: What do you use now?\nJo: Excel?', 'jo');
  assert.equal(c.founderLabel, 'Jo');
});

test('talk share counts founder words', () => {
  const [c] = parseTranscripts('A: one two?\nB: three four five six seven eight');
  assert.equal(talkShare(c), 0.25);
});

test('accented speaker names are speakers, not continuation lines', () => {
  const [c] = parseTranscripts('Me: Last late payment?\nAïcha: September, six weeks late.\nJosé María: Same here.');
  assert.deepEqual(c.turns.map((t) => t.speaker), ['Me', 'Aïcha', 'José María']);
});
