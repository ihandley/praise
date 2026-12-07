const MAX_LENGTH = 120;
const PROMPT =
  'Write one short humorous friendly code review approval, max 12 words, no quotes, no emoji';

const POLLINATIONS_ENDPOINT = 'https://text.pollinations.ai/';

const HORDE_ENDPOINT = 'https://oai.aihorde.net/v1/chat/completions';
const HORDE_ANONYMOUS_KEY = '0000000000';
// Horde serves the request with whichever listed model has an online worker.
// Every id must be known to Horde or the whole request is rejected with 404.
const HORDE_MODELS = ['koboldcpp/Apertus-v1.5-8B', 'Qwen/Qwen3.8-Flash-Next'];

// A provider takes { fetch, random, signal } and resolves to the raw reply text.
// It throws, or resolves to something unusable, on any failure.
async function pollinations({ fetch, random, signal }) {
  // Pollinations caches identical prompts, so a random seed varies the reply.
  const seed = Math.floor(random() * 1e9);
  const res = await fetch(`${POLLINATIONS_ENDPOINT}${encodeURIComponent(PROMPT)}?seed=${seed}`, { signal });
  if (!res.ok) throw new Error(`pollinations responded ${res.status}`);
  return res.text();
}

async function horde({ fetch, signal }) {
  const res = await fetch(HORDE_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${HORDE_ANONYMOUS_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      models: HORDE_MODELS,
      messages: [{ role: 'user', content: PROMPT }],
      max_tokens: 60,
    }),
    signal,
  });
  if (!res.ok) throw new Error(`horde responded ${res.status}`);
  const reply = JSON.parse(await res.text());
  return reply.choices?.[0]?.message?.content ?? '';
}

const PROVIDERS = { pollinations, horde };

/**
 * Generate a Message, trying each provider in `providers` order. If none
 * returns a usable reply, resolves to a placeholder (see `isPlaceholder`) and
 * calls `warn` once with why each provider failed.
 *
 * `timeoutMs` is one deadline shared by all providers, so the worst case stays
 * `timeoutMs` however many providers are listed. A provider that fails fast
 * (for example a 402 rate limit) leaves the rest of the time to the next one.
 *
 * @param {object} options
 * @param {string[]} [options.providers] Provider names in priority order:
 *   'pollinations' and/or 'horde'. An empty list always yields the placeholder.
 * @param {(message: string) => void} [options.warn] Receives the failure report.
 */
export async function generateMessage({
  fetch,
  random,
  timeoutMs,
  providers = ['pollinations'],
  warn = () => {},
}) {
  const unknown = providers.filter((name) => !Object.hasOwn(PROVIDERS, name));
  if (unknown.length > 0) throw new Error(`Unknown provider: ${unknown.join(', ')}`);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const failures = [];
  try {
    for (const name of providers) {
      if (controller.signal.aborted) {
        failures.push(`${name}: not tried, timed out`);
        continue;
      }
      try {
        const text = clean(await PROVIDERS[name]({ fetch, random, signal: controller.signal }));
        if (isUsable(text)) return text;
        failures.push(`${name}: unusable reply ${JSON.stringify(text.slice(0, 60))}`);
      } catch (err) {
        failures.push(`${name}: ${err.message}`);
      }
    }
    warn(`PRaise: no usable message (${failures.join('; ') || 'no providers configured'}), inserting a placeholder.`);
    return placeholder(random);
  } finally {
    clearTimeout(timer);
  }
}

const PLACEHOLDER_PREFIX = 'Generic approval message No.';

/** True when `text` is the placeholder returned because generation failed. */
export function isPlaceholder(text) {
  return text.startsWith(PLACEHOLDER_PREFIX);
}

function placeholder(random) {
  return PLACEHOLDER_PREFIX + Math.floor(random() * 1000);
}

function isUsable(text) {
  return text.length > 0 && text.length <= MAX_LENGTH && !text.startsWith('{');
}

function clean(text) {
  return text
    .trim()
    .replace(/^["'\u201c\u2018]+|["'\u201d\u2019]+$/g, '')
    .trim()
    .replace(/[\u2013\u2014]/g, '-');
}