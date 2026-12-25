# Agent Tavern

[![PR checks](https://github.com/JhonatanMedeiros/agent-tavern/actions/workflows/ci.yml/badge.svg?event=pull_request)](https://github.com/JhonatanMedeiros/agent-tavern/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Orca 1.4.320 or newer](https://img.shields.io/badge/Orca-%E2%89%A51.4.320-purple)](orca-plugin.json)
[![Latest release](https://img.shields.io/github/v/release/JhonatanMedeiros/agent-tavern)](https://github.com/JhonatanMedeiros/agent-tavern/releases/latest)

An [Orca](https://github.com/stablyai/orca) plugin that shows your AI agents as adventurers in a
guild tavern. You see at a glance who is working, who needs you and who is done, and the work they
finish turns into XP, gold and gear.

![The tavern with three heroes](docs/catalog/hall.webp)

| While you were away | The yard | Battle |
| --- | --- | --- |
| ![The innkeeper's report](docs/catalog/away.webp) | ![Buildings in the yard](docs/catalog/yard-full.webp) | ![A hero fighting the lord of a region](docs/catalog/boss.webp) |

| Clans | Map | Shop |
| --- | --- | --- |
| ![A crowded guild in clans](docs/catalog/clans.webp) | ![The island map](docs/catalog/map.webp) | ![The tavern shop](docs/images/shop.webp) |

_Screenshots come from the automated test, with simulated agents._

## Features

**Following your agents**

- Every agent Orca detects, in every workspace, is a hero: on a quest, asking for your help, or
  resting.
- Heroes of agents running in an Orca terminal show what they are doing (reading, forging,
  exploring) while the tool runs.
- Jump to a hero's terminal, or to its workspace for native chats. The status bar counter jumps to
  one that needs you.
- Optional notification when an agent needs you (off by default).
- After 30 minutes away, the innkeeper tells who is calling, who finished and what they won.
- A diary of the whole guild, written even while the tavern is closed.
- With more than 12 agents, those of the same project gather in clans, and whoever has waited longest
  comes first.

**The game**

- Heroes last: one per agent in each workspace, whichever session is playing, with its name, class,
  level and gear.
- While an agent works its hero fights a monster. Finishing the task wins XP and gold by the time
  worked, and sometimes an item.
- Six classes with skills and finer outfits unlocked by level, gear, relics, potions, pets and tavern
  decorations.
- Gear pays in gold and XP. One button dresses the whole guild, and a smith turns three equal pieces into
  a better one.
- A hall that grows with the guild and turns to night in the evening.
- A yard with five buildings, paid in gold and raised by finished tasks, each with a small bonus.
- A hall of legends for the heroes who left: portraits, stories and a guest book. They teach the
  newcomers of their project.
- A weekly chronicle, with the hero of the week and the greatest deed.
- An island map with a region per workspace, each with its own monsters and lord, daily missions and
  achievements.

The exact numbers are in [docs/GAME.md](docs/GAME.md).

**Keeping progress**

- Safety copies of the start of each day, and of what was there before erasing or restoring.

## Install

Requires Orca 1.4.320 or newer with plugins turned on (Settings → Plugins). There is no build step
and nothing to install from npm.

### From the community marketplace

Once the plugin is listed, search for **Agent Tavern** in **Settings → Plugins** and check that
the publisher is **JhonatanMedeiros**. Choose **Install** and review the [access it requests](#privacy-and-access)
before approving. The worker runs with your user account's permissions.

### From source

For development or testing before the first release, use a checkout of the repository.

```sh
git clone https://github.com/JhonatanMedeiros/agent-tavern.git
orca plugin dev load ./agent-tavern
```

On Linux, outside Orca's own terminals, the command is `orca-ide`. A bare `orca` there is usually
the GNOME screen reader.

The first load fails with `approval_required` and prints what the plugin asks for, together with the
command to approve it. Read it before approving.

## Use

- Open **Agent Tavern** in the right sidebar, or create a **New Agent Tavern** file (`.tavern`) for
  a full tab.
- Start an agent in any workspace and its hero walks in.
- **Show a demo** appears when no agent is running.
- The interface follows Orca's language: English or Portuguese.

## Privacy and access

The plugin has a worker, which Orca treats as **full access**: it is not sandboxed. Its code uses
only Orca's plugin API, with no network, processes or file access.

| It can | Why |
| --- | --- |
| Read agents and workspaces | To draw the heroes |
| Show a terminal or workspace | Only when you click "Go to" or run the command |
| Store data in its own storage | Progress and diaries, task titles included, the names of the workspaces, and when you last used the tavern |
| Read its setting and show notifications | For the optional notification |

From tool calls it keeps only the category of the tool, never its input or output. Orca consults the
plugin before each tool call of a terminal agent, a point where a plugin may refuse; this one never
does.

## Limits

- At most 40 active workspaces, those that need you first, and 12 heroes on stage. Past 12 heroes the
  list and the map gather them in clans, one per project.
- Agents running outside Orca are not seen.
- What a hero is doing is only known for agents in Orca terminals, not native chats.
- The fight is decoration driven by time: only the agent finishing its task ends it.

## Documentation

- [Game rules](docs/GAME.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Contributing](CONTRIBUTING.md)
- [Guide for AI agents](AGENTS.md)
- [Changelog](CHANGELOG.md)
- [Security](SECURITY.md)

## Art

The art was generated with an AI image tool (Google Antigravity).

## License

[MIT](LICENSE)
