import { test } from 'vitest';
import assert from 'node:assert/strict';
import { generateMessage, FALLBACK_MESSAGES } from '../src/generate.js';

const reply = (body, status = 200) => async () => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => body,
});

test('returns the generated reply, trimmed', async () => {
  const msg = await generateMessage({
    fetch: reply('  Ship it, this code is tidier than my desk.\n'),
    random: () => 0.5,
    timeoutMs: 100,
  });
  assert.equal(msg, 'Ship it, this code is tidier than my desk.');
});

test('replaces en and em dashes with a plain dash', async () => {
  const msg = await generateMessage({
    fetch: reply('Nice work \u2014 clean \u2013 tidy'),
    random: () => 0.5,
    timeoutMs: 100,
  });
  assert.equal(msg, 'Nice work - clean - tidy');
});

test('falls back when the reply is longer than 120 characters', async () => {
  const msg = await generateMessage({ fetch: reply('a'.repeat(121)), random: () => 0, timeoutMs: 100 });
  assert.ok(FALLBACK_MESSAGES.includes(msg));
});

test('falls back on an error JSON body', async () => {
  const body = '{"status":503,"success":false,"error":{"code":"SERVICE_UNAVAILABLE"}}';
  const msg = await generateMessage({ fetch: reply(body), random: () => 0, timeoutMs: 100 });
  assert.ok(FALLBACK_MESSAGES.includes(msg));
});

test('falls back on a non-2xx status', async () => {
  const msg = await generateMessage({ fetch: reply('Nice job', 503), random: () => 0, timeoutMs: 100 });
  assert.ok(FALLBACK_MESSAGES.includes(msg));
});

test('falls back on an empty reply', async () => {
  const msg = await generateMessage({ fetch: reply('   '), random: () => 0, timeoutMs: 100 });
  assert.ok(FALLBACK_MESSAGES.includes(msg));
});

test('falls back when fetch rejects', async () => {
  const msg = await generateMessage({
    fetch: async () => { throw new Error('offline'); },
    random: () => 0,
    timeoutMs: 100,
  });
  assert.ok(FALLBACK_MESSAGES.includes(msg));
});

test('falls back when the request exceeds the timeout', async () => {
  const hang = (url, { signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
  const started = Date.now();
  const msg = await generateMessage({ fetch: hang, random: () => 0, timeoutMs: 30 });
  assert.ok(FALLBACK_MESSAGES.includes(msg));
  assert.ok(Date.now() - started < 1000);
});

test('sends a different seed on each call', async () => {
  const urls = [];
  const capture = async (url) => { urls.push(url); return { ok: true, status: 200, text: async () => 'Nice work' }; };
  let n = 0;
  const random = () => [0.11, 0.22][n++ % 2];
  await generateMessage({ fetch: capture, random, timeoutMs: 100 });
  await generateMessage({ fetch: capture, random, timeoutMs: 100 });
  const seeds = urls.map((u) => new URL(u).searchParams.get('seed'));
  assert.equal(seeds.length, 2);
  assert.notEqual(seeds[0], seeds[1]);
});

test('requests the Pollinations text endpoint', async () => {
  let seen;
  const capture = async (url) => { seen = url; return { ok: true, status: 200, text: async () => 'Nice' }; };
  await generateMessage({ fetch: capture, random: () => 0.5, timeoutMs: 100 });
  assert.equal(new URL(seen).host, 'text.pollinations.ai');
});

test('fallback choice follows random', async () => {
  const fail = async () => { throw new Error('x'); };
  const first = await generateMessage({ fetch: fail, random: () => 0, timeoutMs: 100 });
  const last = await generateMessage({ fetch: fail, random: () => 0.999, timeoutMs: 100 });
  assert.equal(first, FALLBACK_MESSAGES[0]);
  assert.equal(last, FALLBACK_MESSAGES[FALLBACK_MESSAGES.length - 1]);
});

test('no fallback message contains an en or em dash', () => {
  for (const m of FALLBACK_MESSAGES) assert.doesNotMatch(m, /[\u2013\u2014]/);
});

test('strips quotes wrapped around the reply', async () => {
  const msg = await generateMessage({
    fetch: reply('"Ship it, this is tidy."'),
    random: () => 0.5,
    timeoutMs: 100,
  });
  assert.equal(msg, 'Ship it, this is tidy.');
});

test('strips curly quotes wrapped around the reply', async () => {
  const msg = await generateMessage({
    fetch: reply('\u201cNice work!\u201d'),
    random: () => 0.5,
    timeoutMs: 100,
  });
  assert.equal(msg, 'Nice work!');
});

// Providers

const POLLINATIONS = 'text.pollinations.ai';
const HORDE = 'oai.aihorde.net';

// Routes each request to a handler by host and records the hosts called, in order.
const router = (handlers) => {
  const calls = [];
  const fetch = async (url, init) => {
    const host = new URL(url).host;
    calls.push(host);
    return handlers[host](url, init);
  };
  return { fetch, calls };
};

const hordeReply = (content, status = 200) =>
  reply(JSON.stringify({ choices: [{ message: { content } }] }), status);

const options = (extra) => ({ random: () => 0, timeoutMs: 100, ...extra });

test('defaults to Pollinations only', async () => {
  const { fetch, calls } = router({
    [POLLINATIONS]: reply('Nice work', 503),
    [HORDE]: hordeReply('From Horde'),
  });
  const msg = await generateMessage(options({ fetch }));
  assert.deepEqual(calls, [POLLINATIONS]);
  assert.ok(FALLBACK_MESSAGES.includes(msg));
});

test('uses Horde alone when it is the only provider', async () => {
  let seen;
  const fetch = async (url, init) => {
    seen = { url, init };
    return hordeReply('Approved, this code is spotless.')();
  };
  const msg = await generateMessage(options({ fetch, providers: ['horde'] }));
  assert.equal(msg, 'Approved, this code is spotless.');
  assert.equal(new URL(seen.url).host, HORDE);
  assert.equal(seen.init.method, 'POST');
  assert.equal(seen.init.headers.Authorization, 'Bearer 0000000000');
  const body = JSON.parse(seen.init.body);
  assert.ok(Array.isArray(body.models) && body.models.length > 0);
  assert.equal(body.messages[0].role, 'user');
});

test('does not call Horde when Pollinations succeeds', async () => {
  const { fetch, calls } = router({
    [POLLINATIONS]: reply('From Pollinations'),
    [HORDE]: hordeReply('From Horde'),
  });
  const msg = await generateMessage(options({ fetch, providers: ['pollinations', 'horde'] }));
  assert.equal(msg, 'From Pollinations');
  assert.deepEqual(calls, [POLLINATIONS]);
});

test('falls through to Horde when Pollinations is rate limited', async () => {
  const { fetch, calls } = router({
    [POLLINATIONS]: reply('Free limit reached', 402),
    [HORDE]: hordeReply('From Horde'),
  });
  const msg = await generateMessage(options({ fetch, providers: ['pollinations', 'horde'] }));
  assert.equal(msg, 'From Horde');
  assert.deepEqual(calls, [POLLINATIONS, HORDE]);
});

test('falls through to Horde when Pollinations returns an unusable reply', async () => {
  const { fetch } = router({
    [POLLINATIONS]: reply('a'.repeat(121)),
    [HORDE]: hordeReply('From Horde'),
  });
  const msg = await generateMessage(options({ fetch, providers: ['pollinations', 'horde'] }));
  assert.equal(msg, 'From Horde');
});

test('falls through to Horde when Pollinations rejects', async () => {
  const { fetch } = router({
    [POLLINATIONS]: async () => { throw new Error('offline'); },
    [HORDE]: hordeReply('From Horde'),
  });
  const msg = await generateMessage(options({ fetch, providers: ['pollinations', 'horde'] }));
  assert.equal(msg, 'From Horde');
});

test('tries providers in the order given', async () => {
  const { fetch, calls } = router({
    [POLLINATIONS]: reply('From Pollinations'),
    [HORDE]: hordeReply('From Horde'),
  });
  const msg = await generateMessage(options({ fetch, providers: ['horde', 'pollinations'] }));
  assert.equal(msg, 'From Horde');
  assert.deepEqual(calls, [HORDE]);
});

test('falls back when every provider fails', async () => {
  const { fetch, calls } = router({
    [POLLINATIONS]: reply('Free limit reached', 402),
    [HORDE]: hordeReply('', 503),
  });
  const msg = await generateMessage(options({ fetch, providers: ['pollinations', 'horde'] }));
  assert.deepEqual(calls, [POLLINATIONS, HORDE]);
  assert.ok(FALLBACK_MESSAGES.includes(msg));
});

test('treats a Horde reply with no text as a failure', async () => {
  const { fetch } = router({ [HORDE]: hordeReply('') });
  const msg = await generateMessage(options({ fetch, providers: ['horde'] }));
  assert.ok(FALLBACK_MESSAGES.includes(msg));
});

test('treats a Horde reply that is not JSON as a failure', async () => {
  const { fetch } = router({ [HORDE]: reply('<html>bad gateway</html>') });
  const msg = await generateMessage(options({ fetch, providers: ['horde'] }));
  assert.ok(FALLBACK_MESSAGES.includes(msg));
});

test('cleans Horde replies the same way as Pollinations replies', async () => {
  const { fetch } = router({ [HORDE]: hordeReply('\n\n"Nice work \u2014 clean"') });
  const msg = await generateMessage(options({ fetch, providers: ['horde'] }));
  assert.equal(msg, 'Nice work - clean');
});

test('an empty provider list always returns a Fallback without calling fetch', async () => {
  const { fetch, calls } = router({});
  const msg = await generateMessage(options({ fetch, providers: [] }));
  assert.deepEqual(calls, []);
  assert.ok(FALLBACK_MESSAGES.includes(msg));
});

test('throws on an unknown provider name', async () => {
  await assert.rejects(
    generateMessage(options({ fetch: reply('Nice'), providers: ['pollinations', 'nope'] })),
    /Unknown provider: nope/,
  );
});

test('all providers share one timeout', async () => {
  const hang = (url, { signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
  const calls = [];
  const fetch = (url, init) => { calls.push(new URL(url).host); return hang(url, init); };
  const started = Date.now();
  const msg = await generateMessage(options({ fetch, timeoutMs: 30, providers: ['pollinations', 'horde'] }));
  assert.deepEqual(calls, [POLLINATIONS]);
  assert.ok(FALLBACK_MESSAGES.includes(msg));
  assert.ok(Date.now() - started < 1000);
});
