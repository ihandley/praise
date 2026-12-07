# Multiple text providers, no canned fallback list

Status: accepted. Supersedes parts of 0001.

## Context

0001 generates Messages with Pollinations alone and falls back to a built-in list of canned Messages. Pollinations' anonymous tier allows one reply per IP every 45 seconds and answers 402 after that, so most clicks ended in a canned Message. The canned list also hid failures: a Message was inserted either way, so it was hard to tell whether generation worked.

## Decision

**Providers.** `generateMessage` takes a `providers` list and tries each in order until one returns a usable reply. Supported names are `pollinations` and `horde` (AI Horde, anonymous key `0000000000`, OpenAI-compatible chat endpoint). The extension sets the list as `PROVIDER_ORDER` in `src/background.js`. It currently uses `['horde']`, to test Horde on its own, and the Pollinations code stays in place so it can be switched back on. The library default is `['pollinations']`.

**Timeout.** All providers share one timeout of 10 seconds (0001 said about 3), so the worst case does not grow with the number of providers. A provider that fails fast, such as a 402, leaves the remaining time to the next one.

**No canned list.** The built-in Fallback messages from 0001 are removed. If no provider returns a usable reply, `generateMessage` returns a placeholder (`Generic approval message No.<n>`), so a failed generation is obvious when it happens. It also calls an optional `warn` callback once with why each provider failed. The extension passes `console.warn`, so the reasons show in the service worker console. `isPlaceholder` identifies the placeholder in tests.

**Validation and privacy** are unchanged. Every reply is trimmed, length-capped, rejected if it is an error body, and has en/em dashes replaced with `-`. The prompt stays static and never contains PR content, code, repo names or user data, for every provider.

An unknown provider name throws, so a typo does not silently produce only placeholders.

## Consequences

- When generation fails the user sees a placeholder, not a pleasant canned Message. That is the intent. Failures are visible, and the cause is in the console.
- The extension no longer produces a good-looking Message when offline or when every provider is down.
- Horde needs no key, has no published fixed rate limit, and replied in about 1 to 3 seconds in testing. Anonymous requests have the lowest queue priority and can be restricted under load, and replies come from volunteer-run models.
- Horde rejects the whole request with 404 if any id in its `models` list is unknown to it, so the list in `src/generate.js` needs maintenance.
- Adding a provider means adding one function to `src/generate.js` and a name to `PROVIDERS` there.
