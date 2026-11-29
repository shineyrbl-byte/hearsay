import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTranscripts } from '../src/parse.ts';
import { classifySentence, flagQuestions, matchAssumption, ruleStance, ruleTag } from '../src/rules.ts';

test('flags leading, hypothetical, pitching and good questions', () => {
  const [iv] = parseTranscripts(`Me: Don't you think invoicing is a pain?
Jo: I guess.
Me: Would you pay for an app that chases invoices?
Jo: Sure.
Me: We're building a tool for that. Thoughts?
Jo: Cool.
Me: When was the last time a client paid late?
Jo: March.`);
  assert.deepEqual(flagQuestions(iv).map((f) => f.kind), ['leading', 'hypothetical', 'pitching', 'good']);
});

test('hypothetical beats money: "I\'d pay €10" is not money spent', () => {
  assert.equal(classifySentence("I'd pay €10 a month for that.")?.type, 'hypothetical');
  assert.equal(classifySentence('We pay €30 a month for FreshBooks.')?.type, 'spent');
});

test('classifies compliments, past behaviour, workarounds, pain', () => {
  assert.equal(classifySentence('Honestly I love the idea.')?.type, 'compliment');
  assert.equal(classifySentence('Last month I chased four invoices.')?.type, 'past_behavior');
  assert.equal(classifySentence('I keep a spreadsheet of who owes me.')?.type, 'workaround');
  assert.equal(classifySentence('It is so frustrating.')?.type, 'pain');
  assert.equal(classifySentence('The weather was nice.'), null);
});

test('negation flips stance; compliments are neutral', () => {
  assert.equal(ruleStance("Chasing invoices isn't a problem for me, it's fine.", 'pain'), 'contradicts');
  assert.equal(ruleStance('I spent hours chasing them.', 'spent'), 'supports');
  assert.equal(ruleStance('Love it!', 'compliment'), 'neutral');
});

test('matches assumptions by content words', () => {
  const as = [{ id: 'a1', text: 'Freelancers lose hours chasing late invoices' }, { id: 'a2', text: 'They would pay for automation' }];
  assert.equal(matchAssumption('I chased three invoices last week', as), 'a1');
  assert.equal(matchAssumption('Nice weather', as), null);
});

test('ruleTag only tags customer turns', () => {
  const ivs = parseTranscripts('Me: Last time you were frustrated?\nJo: Last month I chased four invoices. Love the idea though!');
  const tags = ruleTag(ivs, []);
  assert.deepEqual(tags.map((t) => t.type), ['past_behavior', 'compliment']);
});

test('"never paid" is not a negation of the pain; "pay on time" is', () => {
  assert.equal(ruleStance('One client never paid at all and we lost €2,400.', 'spent'), 'supports');
  assert.equal(ruleStance('Most of my clients pay on time.', 'past_behavior'), 'contradicts');
  assert.equal(ruleStance("I don't mind at all.", 'pain'), 'contradicts');
});
