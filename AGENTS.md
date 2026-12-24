# Guide for AI agents

Agent Tavern is an Orca plugin that shows AI agents as heroes in a fantasy guild. TypeScript with no
build step, no npm dependencies.

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing the worker or storage, and
[CONTRIBUTING.md](CONTRIBUTING.md) for the guidelines, which apply to you too.

## Commands

```sh
npm test                                 # unit and worker tests
npm run e2e                              # clicks through the UI in headless Chrome
npx -y -p typescript tsc --noEmit -p .   # type check, after `orca plugin types .`
orca plugin check .
orca plugin dev reload "$PWD"            # reload into a running Orca
```

On Linux outside Orca's terminals use `orca-ide`; a bare `orca` there starts a screen reader.

## Rules

- Do not commit or push unless asked.
- Keep the game rules in `ui/` pure; only `src/` calls Orca, and only the worker writes.
- The `agent.tool.before` handler must return nothing and stay fast: Orca waits on it.
- Never store tool input or output.
- A person's progress is real data. Do not reset, restore or edit the plugin's storage to test
  something; use the demo, the tests or a pretend Orca (`test/fake-orca.ts`).
- Do not approve plugin access on someone's behalf. If a change needs new access, say so.
- Visible text goes in `ui/i18n.ts` in English and Portuguese. Documentation, code, comments and
  commit messages are in English.
- For a change of visual direction, show a mockup before writing the code.
- Report what you did not verify. The end to end test uses a pretend Orca: it does not show that
  something works inside Orca.

## Pitfalls

- Messages to a screen and storage values are limited to 256 KiB.
- Keep `await` out of the part of `load` that builds the new save.
- Do not rebuild a view on every refresh; it loses clicks.
- An item and a decoration must not share an id: one request buys both.
- Sessions change under a lasting hero; use the hero `key`, not the session, for progress.
