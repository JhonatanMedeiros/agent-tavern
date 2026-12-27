# <img src="assets/plugin-icon.webp" alt="" width="56" height="56" align="absmiddle"> Agent Tavern

[![PR checks](https://github.com/JhonatanMedeiros/agent-tavern/actions/workflows/ci.yml/badge.svg?event=pull_request)](https://github.com/JhonatanMedeiros/agent-tavern/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Orca 1.4.320 or newer](https://img.shields.io/badge/Orca-%E2%89%A51.4.320-purple)](orca-plugin.json)
[![Latest release](https://img.shields.io/github/v/release/JhonatanMedeiros/agent-tavern)](https://github.com/JhonatanMedeiros/agent-tavern/releases/latest)

An [Orca](https://github.com/stablyai/orca) plugin that shows your AI agents as adventurers in a
guild tavern. You see at a glance who is working, who needs you and who is done, and the work they
finish turns into XP, gold and gear.

[View Agent Tavern on the Orca Marketplace](https://orca.dev/plugins/jhonatanmedeiros/agent-tavern) · [Installation instructions](#install)

![The tavern with three heroes](docs/catalog/hall.webp)

| While you were away | The yard | Battle |
| --- | --- | --- |
| ![The innkeeper's report](docs/catalog/away.webp) | ![Buildings in the yard](docs/catalog/yard-full.webp) | ![A hero fighting the lord of a region](docs/catalog/boss.webp) |

| Clans | Map | Shop |
| --- | --- | --- |
| ![A crowded guild in clans](docs/catalog/clans.webp) | ![The island map](docs/catalog/map.webp) | ![The tavern shop](https://raw.githubusercontent.com/JhonatanMedeiros/agent-tavern/66a03e616e8cb9d7867dc69d52bcaaf2c6d557d1/docs/images/shop.webp) |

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
- In a narrow sidebar, agents waiting for you appear above the hall. Keyboard focus follows the
  selected agent when the list changes.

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

Requires Orca 1.4.320 or newer. There is no build step and nothing to install from npm.

### From the community marketplace

1. In Orca, open **Settings → Plugins** and select **Turn on plugins** if prompted.
2. Search for **Agent Tavern** in **Orca Community Plugins**. Check that the publisher is
   `jhonatanmedeiros` and the source is [JhonatanMedeiros/agent-tavern](https://github.com/JhonatanMedeiros/agent-tavern).
3. Choose **Install**. Review the [requested access](#privacy-and-access) before enabling the
   plugin. Its worker runs with your user account's permissions.
4. Open **Agent Tavern** in the right sidebar. If no agents are running, choose **Show a demo**.

If the community catalog is missing, select **Add marketplace** in **Settings → Plugins**,
enter `https://github.com/stablyai/orca-community-plugins.git` with ref `main`, and search again.

### From source

For development or local testing, turn on plugins in Orca and load a checkout of the repository.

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

### The Great Adventure

- **Guild** — In a guild of more than 12 agents, when five members of a clan work simultaneously, they enter a shared dungeon.
  Five completed tasks defeat the boss and earn the guild 10 gold per participant.
  Unfinished encounters expire after seven inactive UTC days. [Retention limits](docs/GAME.md)
  can also remove encounters and their unpaid rewards.
- **Hero** — At level 8, switch between Champion (+5 attack) and Guardian (+5 defense).
  Prestige automatically awards 250, 500 and 1,000 gold at levels 10, 20 and 30 respectively.
  Existing heroes get credit for milestones already reached and keep their XP and equipment.
- **Gear** — Each boss victory has a 3% chance to drop a legendary item. Equip a pet to see it
  grow after three and ten tasks with at least one minute of work each.
- **Board** — A merchant, visitor or invasion gives you 30 minutes to participate or pass.
  Participation has a 70% chance to earn 50 gold. Ignoring the offer costs nothing.

### Read the Guild Record Book

Open **Records** to filter activity by period, agent and project. Compare completed tasks,
working time and waiting time across projects, or check the daily report for today or yesterday.
The weekly chronicle compares matching weekdays through yesterday and flags gaps.

The book keeps observations from this week and the previous week, starting on Monday in local
time. Earlier activity cannot be reconstructed from the diary. A waiting hero counts once at
their latest observation. If a hero changed projects on the same day, their waiting status may
be unknown. Counts can lag behind live activity.

Activity stays local unless you export your guild. To preserve game progress, the plugin can
omit activity records when storage or message limits are reached.

### Make the guild your own

Open the gear menu to name your guild, choose an emblem or select **Review the tutorial**.
The demo uses temporary progress. Skipping or finishing the tutorial keeps it from opening
automatically next time.

On a hero’s page, choose the pencil to set a nickname. It stays with the hero across sessions.
Leave the nickname blank to show the original name again.

### Move progress between installations

1. In the source guild, open the gear menu and choose **Prepare export**, then **Save export**.
   If the save dialog is unavailable, copy the JSON shown in the text box and keep it in a
   private file. It can include task titles, project names, identifiers and diary entries.
2. In the destination guild, open **Import progress** in the gear menu. Choose the JSON file
   or paste its contents and select **Preview pasted JSON**.
3. Check the hero count and gold balance. **Confirm import** replaces the current guild and
   keeps a recovery copy under **Safety copies**. Choose **Cancel** to leave progress unchanged.

The sidebar and editor can preview different files independently. Preview again if the guild
changes or the preview sits idle for five minutes. The export includes current progress only.
Safety copies, visit history and tutorial preferences stay on the original installation.

## Privacy and access

The plugin has a worker, which Orca treats as **full access**: it is not sandboxed. Its code uses
Orca's plugin API without network requests or external processes. The interface reads the import
file you select and asks Orca to save exports through its file dialog.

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

### Package size and marketplace limits

Agent Tavern's [CI checks](.github/workflows/checks.yml) keep the total size of all tracked files
**below 5 MiB**. We chose this budget after the marketplace flagged v0.27.1 (8.98 MiB) for size
review and listed v0.27.2 (4.75 MiB). Orca does not document an automatic listing threshold.

| What Orca checks | Limit |
| --- | --- |
| Plugin folder | 50 MiB total, up to 2,000 files |
| Panel or custom editor entry file | 10 MiB each |
| Files Orca transpiles (`.ts`, `.tsx`, `.mts`, `.jsx`) | 1 MiB each |
| Marketplace cover | At least 800 × 500 px, up to 1 MiB |
| Marketplace screenshots | Up to 6, each at least 1280 × 800 px and up to 1.5 MiB |
| Cover and screenshots combined | 8 MiB |

See Orca's [plugin authoring guide](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-authoring.md)
and [manifest reference](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-manifest.md).

## Documentation

- [Game rules](docs/GAME.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Contributing](CONTRIBUTING.md)
- [Guide for AI agents](AGENTS.md)
- [Changelog](CHANGELOG.md)
- [Security](SECURITY.md)

## Art

The game art was generated with Google Antigravity. The marketplace icon was generated with ChatGPT.

## License

[MIT](LICENSE)
