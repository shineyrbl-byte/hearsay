// The model endpoint, with fetch stubbed: fallback chain, JSON repair retry, key handling, size cap.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import handler, { chooseModels, parseJsonLoose } from '../api/llm.ts';

let calls: { model: string }[] = [];
let script: ((model: string) => Response)[] = [];
beforeEach(() => {
  calls = []; script = [];
  process.env.GROQ_API_KEY = 'test-key';
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    if (String(url).endsWith('/models')) return new Response('{}', { status: 500 }); // discovery unavailable → configured list
    const model = JSON.parse(String(init.body)).model;
    calls.push({ model });
    const next = script.shift();
    if (!next) throw new Error('unexpected call');
    return next(model);
  }) as typeof fetch;
});
const ok = (content: string) => () => new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { total_tokens: 1234 } }), { status: 200 });
const status = (n: number) => () => new Response('nope', { status: n });
const req = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://x/api/llm', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const extract = { task: 'extract', assumptions: [{ id: 'a1', text: 'x' }], interview: { title: 't', customerTurns: [{ id: 'i1-t2', speaker: 'Jo', text: 'hi' }] } };

test('happy path returns model, usage and data', async () => {
  script = [ok('{"items":[]}')];
  const r = await handler(req(extract));
  const d = await r.json();
  assert.equal(r.status, 200);
  assert.equal(d.model, 'llama-3.3-70b-versatile');
  assert.equal(d.usage.total_tokens, 1234);
});

test('rate limit on primary falls back to the next free model', async () => {
  script = [status(429), ok('{"items":[]}')];
  const d = await (await handler(req(extract))).json();
  assert.equal(d.model, 'llama-3.1-8b-instant');
  assert.deepEqual(calls.map((c) => c.model), ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant']);
});

test('invalid JSON gets one retry on the same model', async () => {
  script = [ok('Sure! Here you go: not json'), ok('{"items":[{"quote":"hi"}]}')];
  const d = await (await handler(req(extract))).json();
  assert.equal(d.attempts, 2);
  assert.equal(calls[0].model, calls[1].model);
});

test('bad key stops immediately with a clear error', async () => {
  script = [status(401)];
  const r = await handler(req(extract, { 'x-groq-key': 'gsk_wrong' }));
  assert.equal(r.status, 401);
  assert.equal((await r.json()).code, 'bad-key');
});

test('all models down returns 502 with what was tried', async () => {
  script = [status(503), status(503)];
  const d = await (await handler(req(extract))).json();
  assert.equal(d.code, 'models-down');
  assert.equal(d.tried.length, 2);
});

test('no key configured → 503 no-key; unknown task and oversize rejected', async () => {
  delete process.env.GROQ_API_KEY;
  assert.equal((await (await handler(req(extract))).json()).code, 'no-key');
  process.env.GROQ_API_KEY = 'k';
  assert.equal((await handler(req({ task: 'chat' }))).status, 400);
  assert.equal((await handler(req({ task: 'extract', pad: 'x'.repeat(70_000) }))).status, 413);
});

test('parseJsonLoose pulls JSON out of chatty output', () => {
  assert.deepEqual(parseJsonLoose('Here:\n```json\n{"a":1}\n```'), { a: 1 });
  assert.equal(parseJsonLoose('nothing'), null);
});

test('short retry-after on 429 waits and retries the same model', async () => {
  script = [() => new Response('slow down', { status: 429, headers: { 'retry-after': '0.01' } }), ok('{"items":[]}')];
  const d = await (await handler(req(extract))).json();
  assert.equal(d.model, 'llama-3.3-70b-versatile');
  assert.equal(calls.length, 2);
});

test('chooseModels keeps live configured models, then adds the best discovered ones', () => {
  const avail = ['whisper-large-v3', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'llama-3.1-8b-instant', 'meta-llama/llama-guard-4-12b'];
  assert.deepEqual(chooseModels(['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'], avail),
    ['llama-3.1-8b-instant', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b']);
  assert.deepEqual(chooseModels(['a', 'b'], null), ['a', 'b']);
});
