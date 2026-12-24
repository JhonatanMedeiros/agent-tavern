# Agent Tavern

An [Orca](https://github.com/stablyai/orca) plugin that shows your agents as adventurers in a guild tavern.

- Every agent Orca detects, in every workspace, is a hero: on a quest, asking for your help, or resting.
- Heroes of agents running in an Orca terminal show what they are doing (reading, forging, exploring).
- Heroes last: one per agent in each workspace, whichever session is playing, with its name, class, level and gear.
- A diary per hero, written even while the tavern is closed, and a level that grows with each quest.
- Heroes walk between places, and a victory shows the monster falling, the gold and any level or skill gained. Sounds are off until you turn them on.
- Battle tab: while an agent works, its hero fights a monster; finishing the task wins gold and XP by the time worked, and sometimes an item. Replies under a minute do not count for missions.
- Map tab: each workspace takes a region of the island, with its own arena. Ruins and swamp open at hero levels 5 and 10.
- Skills: each class learns a new one at levels 2, 4 and 8, each with a bonus.
- Each region breeds its own monsters; a task of 20 minutes or more faces a boss, for double gold and a sure item.
- Board tab: three daily missions and ten achievements, each paying gold once.
- A relic for each class, and six decorations to buy for the tavern.
- Hero tab: rename a hero, pick the class, see deeds and history, or erase all progress.
- Safety copies: the start of each day, and whatever was there before erasing or restoring, can be brought back.
- Backpack and shop: buy gear and hand it to heroes. Gear changes attack, defense, luck and gold.
- Go to a hero's terminal (or workspace, for native chats); the status bar counter jumps to one that needs you.
- Optional notification when an agent needs you (off by default).
- Right sidebar panel, or a full tab: create a **New Agent Tavern** file (`.tavern`).
- English and Portuguese, following Orca's language.

## Privacy and access

The plugin has a worker, which Orca treats as **full access**: it is not sandboxed. Its code uses
only Orca's plugin API, with no network, processes or file access. It reads agents and workspaces,
focuses terminals when you ask, and stores its diary (task titles included) in its own storage.
From tool calls it keeps only the category of the tool, never its input or output. Orca consults
it before each tool call of a terminal agent, a point where a plugin may refuse; this one never does.

## Limits

- At most 40 active workspaces and 12 heroes on stage (all of them appear in the list).
- Agents running outside Orca are not seen.
- The fight is decoration driven by time: only the agent finishing its task ends it.

## Develop

```sh
orca plugin dev watch .   # on Linux outside Orca's terminals the command is orca-ide
npm test
npm run e2e               # clicks through the panel in headless Chrome, with a pretend Orca
orca plugin check .
python3 tools/sprites.py  # rebuilds assets/ from the source art (needs Pillow)
```

## Art

The art was generated with an AI image tool (Google Antigravity).

## License

[MIT](LICENSE)
