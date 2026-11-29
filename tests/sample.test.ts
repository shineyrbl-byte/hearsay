// The demo should showcase the point of Hearsay even in rules-only mode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTranscripts, talkShare } from '../src/parse.ts';
import { flagQuestions } from '../src/rules.ts';
import { SAMPLE_TRANSCRIPTS } from '../src/sample.ts';

const ivs = parseTranscripts(SAMPLE_TRANSCRIPTS);

test('sample parses into 5 interviews with "Me" as founder', () => {
  assert.equal(ivs.length, 5);
  assert.ok(ivs.every((iv) => iv.founderLabel === 'Me'));
  assert.equal(ivs[4].title, 'Aïcha, UX freelancer');
});

test('Tom interview is caught leading; Lucas interview is caught pitching', () => {
  const tom = flagQuestions(ivs[1]).map((f) => f.kind);
  assert.ok(tom.includes('leading') && tom.includes('hypothetical'));
  assert.ok(flagQuestions(ivs[3]).some((f) => f.kind === 'pitching'));
});

test('founder talks more in the pitch interview than the good ones', () => {
  assert.ok(talkShare(ivs[3]) > talkShare(ivs[0]));
});
