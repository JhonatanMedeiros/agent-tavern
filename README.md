# Agent Tavern

An [Orca](https://github.com/stablyai/orca) plugin that shows your agents as adventurers in a guild tavern.

- Each agent in the focused workspace is a hero: on a quest, asking for your help, or resting.
- A diary per hero, and a level that grows with each finished quest.
- Right sidebar panel, or a full tab: create a **New Agent Tavern** file (`.tavern`).
- English and Portuguese, following Orca's language.

## Privacy and access

It runs sandboxed, with no worker process and no network. It asks to read agent status and
workspaces, and to store its diary (task titles included) in its own plugin storage.

## Limits

- Only the focused workspace is shown.
- The diary records what an open tavern sees; nothing is recorded while it is closed.

## Develop

```sh
orca plugin dev watch .   # on Linux outside Orca's terminals the command is orca-ide
npm test
orca plugin check .
python3 tools/sprites.py  # rebuilds assets/ from the source art (needs Pillow)
```

## Art

The tavern and heroes were generated with an AI image tool (Google Antigravity).

## License

[MIT](LICENSE)
