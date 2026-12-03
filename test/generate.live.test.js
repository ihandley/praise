import { test } from 'vitest';
import assert from 'node:assert/strict';
import { generateMessage, FALLBACK_MESSAGES } from '../src/generate.js';

// Hits the real Pollinations endpoint. Excluded from `npm test`; run it with
// `npm run test:live` or the play button. Keep it to ONE request: the free tier
// allows 1 reply per 45 seconds per IP and answers 402 after that.

test('live: Pollinations returns a generated message, not a fallback', { timeout: 40_000 }, async () => {
  let seen;
  const started = Date.now();
  const recordingFetch = async (url, init) => {
    const res = await globalThis.fetch(url, init);
    seen = { status: res.status, body: await res.clone().text(), ms: Date.now() - started };
    return res;
  };

  const msg = await generateMessage({ fetch: recordingFetch, random: Math.random, timeoutMs: 30_000 });

  console.log(`live reply: ${JSON.stringify(seen)}`);
  assert.ok(
    !FALLBACK_MESSAGES.includes(msg),
    `got a fallback message. Pollinations replied: ${JSON.stringify(seen)}`,
  );
});
