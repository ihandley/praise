<p align="center"><img src="icons/128.png" alt="PRaise icon" width="128" height="128"></p>

# PRaise

Positive PR affirmations. Right-click in a text box on a github.com pull request page, choose "PRaise", and a short, friendly, humorous Message is inserted at the cursor. The comment is never submitted.

Messages come from [Pollinations](https://text.pollinations.ai) and [AI Horde](https://aihorde.net), tried in that order, sharing one 10 second timeout. If neither returns a usable reply, a Fallback message from a built-in list is used instead. The prompt is static and never contains PR or code content (see `docs/adr/`). Terms are defined in `GLOSSARY.md`.

To use one provider or change the order, edit `PROVIDERS` in `src/background.js`. It takes `'pollinations'` and `'horde'`, for example `['horde']` or `['horde', 'pollinations']`.

## Install from a release

1. Download `praise-<version>.zip` from the [Releases](../../releases) page and unzip it.
2. Open `chrome://extensions` and turn on Developer mode.
3. Click "Load unpacked" and choose the unzipped folder.

Chrome will show a developer-mode warning and will not auto-update; install each new release the same way.

## Install from source (unpacked)

1. Open `chrome://extensions` and turn on Developer mode.
2. Click "Load unpacked" and choose this folder.

## Test

    npm test          # unit tests, no network
    npm run test:live # calls the real Pollinations endpoint

The live test is limited to one request at a time because the free Pollinations tier allows one reply every 45 seconds per IP.

## Cut a release

Releases are automated by [release-please](https://github.com/googleapis/release-please).

1. Use Conventional Commit titles on PRs (`feat:`, `fix:`, `feat!:` for breaking changes). Other types (`chore`, `docs`, and so on) do not trigger a release on their own.
2. After a releasable change lands on `main`, release-please opens or updates a Release PR that bumps `version` in `manifest.json` and `package.json` and updates `CHANGELOG.md`.
3. Merge the Release PR. The workflow tags `vX.Y.Z`, publishes the GitHub Release, runs the tests, and attaches `praise-X.Y.Z.zip`.

Do not hand-edit `version` in `manifest.json` or `package.json`. Build the zip locally with `scripts/package.sh` (output in `dist/`).
