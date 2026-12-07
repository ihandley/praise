# Multiple text providers in priority order

Status: accepted. Extends 0001.

## Context

0001 generates Messages with Pollinations alone. Its anonymous tier allows one reply per IP every 45 seconds and answers 402 after that, so most clicks ended in a Fallback message.

## Decision

`generateMessage` takes a `providers` list and tries each in order until one returns a usable reply. Supported names are `pollinations` and `horde` (AI Horde, anonymous key `0000000000`, OpenAI-compatible chat endpoint). The extension sets the list in `src/background.js`. It currently uses `['pollinations', 'horde']`. The library default is `['pollinations']`.

All providers share one timeout, so the worst case does not grow with the number of providers. A provider that fails fast, such as a 402, leaves the remaining time to the next one. Every reply goes through the same validation as before. If no provider returns a usable reply, a Fallback message is used. An unknown provider name throws, so a typo does not silently produce only Fallback messages.

The prompt stays static and never contains PR content, code, repo names or user data, for every provider.

## Consequences

- Horde needs no key, has no published fixed rate limit, and replied in about 1 to 3 seconds in testing. Anonymous requests have the lowest queue priority and can be restricted under load, and replies come from volunteer-run models.
- Horde rejects the whole request with 404 if any id in its `models` list is unknown to it, so the list in `src/generate.js` needs maintenance.
- Adding a provider means adding one function to `src/generate.js` and a name to `PROVIDERS`.
