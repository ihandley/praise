import { test } from 'vitest';
import assert from 'node:assert/strict';
import { generateMessage, FALLBACK_MESSAGES } from '../src/generate.js';

// Hits the real endpoints. Excluded from `npm test`; run it with
// `npm run test:live` or the play button. Each provider gets ONE request:
// Pollinations' free tier allows 1 reply per 45 seconds per IP and answers 402
// after that, so re-running within 45 seconds fails the Pollinations test.

for (const provider of ['pollinations', 'horde']) {
  test(`live: ${provider} returns a generated message, not a fallback`, { timeout: 40_000 }, async () => {
    let seen;
    const started = Date.now();
    const recordingFetch = async (url, init) => {
      const res = await globalThis.fetch(url, init);
      seen = { status: res.status, body: await res.clone().text(), ms: Date.now() - started };
      return res;
    };

    const msg = await generateMessage({
      fetch: recordingFetch,
      random: Math.random,
      timeoutMs: 30_000,
      providers: [provider],
    });

    console.log(`${provider} reply: ${JSON.stringify(seen)}`);
    assert.ok(
      !msg.startsWith('Generic approval message No.'),
      `got a fallback message. ${provider} replied: ${JSON.stringify(seen)}`,
    );
  });
}
