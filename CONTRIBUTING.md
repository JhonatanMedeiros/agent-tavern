# Contributing

Thanks for helping. Bug reports, ideas and pull requests are welcome. Write them in English.

## Before you start

For anything larger than a small fix, open an issue first. For a visual change, attach a mockup or a
screenshot so the direction can be agreed before the work.

## Setup

You need:

- Node 22.18 or newer (TypeScript runs without a build step)
- Orca 1.4.320 or newer, to run the plugin
- Google Chrome, for the end to end test (set `CHROME` if it is elsewhere)
- Python 3 with Pillow, only to rebuild art

There are no npm dependencies.

```sh
orca plugin dev watch .     # loads the folder and streams its logs; asks for approval once
orca plugin types .         # writes .orca/types for your editor and the type check
```

On Linux, outside Orca's own terminals, use `orca-ide` instead of `orca`.

## Checks

Run all of these before opening a pull request:

```sh
npm test
npm run e2e                                  # headless Chrome with a pretend Orca
npx -y -p typescript tsc --noEmit -p .       # after `orca plugin types .`
orca plugin check .
```

`npm run e2e` prints the folder with its screenshots. Look at them when you change the interface,
including the `narrow-*` ones, which show the sidebar.

## Guidelines

- **Game rules stay pure**: no DOM and no Orca calls, with a unit test.
- **A bug fix comes with a test** that fails without it.
- **All visible text** goes in `ui/i18n.ts`, in both English and Portuguese.
- **Saves stay compatible**: new fields are optional, or migrated.
- **Privacy**: never store or send tool input or output.
- **No new dependencies or network access** without discussing it first.
- **Style**: follow the code around you. Comments say why, not what. New interface pieces reuse the
  wood and gold variables at the top of `ui/style.css`.
- **Numbers**: if you change a rule, update [docs/GAME.md](docs/GAME.md).

## Art

`assets/` is built from source pictures by `tools/sprites.py`. The source pictures are not in the
repository, so you can add new images to `assets/` directly; say in the pull request how they were
made. Only contribute art you have the right to release under this project's license, and do not
copy characters or art from existing games.

## Commits and pull requests

- [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `style:`, `docs:`.
- One topic per pull request.
- Add a line to [CHANGELOG.md](CHANGELOG.md) and raise the version in `orca-plugin.json` for changes
  people will notice.

Contributions are released under the [MIT license](LICENSE).

## Automation

CI runs on pull requests. It scans the history with Gitleaks, checks the plugin against Orca
1.4.320, runs TypeScript and both test suites, and keeps Chrome screenshots for seven days.
When raising the minimum Orca version, update the CLI archive checksum and matching source
commit in `tools/check-orca.sh` and the README badge.

To preview release notes before tagging, run `node tools/release-notes.mjs vX.Y.Z` with the
manifest version. Pushing a new version tag runs the same checks and creates a GitHub Release
from the matching changelog entry. The Orca community catalog can pick up tags independently
of GitHub Releases, so verify the PR checks before pushing a tag.
