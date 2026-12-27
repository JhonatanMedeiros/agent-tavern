# Architecture

## Pieces

```
Orca ──events, hooks──▶ worker (src/) ──'tavern.changed'──▶ panel or editor (ui/)
                          │    ▲                                │
                          │    └──────── requests ──────────────┘
                          ▼
                     plugin storage
```

- **Worker** (`src/worker.ts`): the only part that talks to Orca and the only one that writes. It
  lists workspaces and agents, applies the rules, saves, and sends the result to the screens.
- **Screens** (`panel/`, `editor/`): two entry points that both call `mount` in `ui/app.ts`. They
  keep no progress of their own; they draw what the worker sends and ask it for changes.
- **Rules** (`ui/model.ts`, `garb.ts`, `rpg.ts`, `gear.ts`, `roster.ts`, `goals.ts`, `skills.ts`, `clans.ts`, `dungeon.ts`, `events.ts`, `prestige.ts`, `specialization.ts`, `companions.ts`,
  `legendary-gear.ts`,
  `legends.ts`, `world.ts`): pure functions with no DOM and no Orca calls, shared by worker and screens and
  covered by unit tests.

## Files

| Path | Holds |
| --- | --- |
| `orca-plugin.json` | Manifest: contributions, capabilities, version |
| `src/store.ts` | The single writer of storage, size trimming and safety copies |
| `src/protocol.ts` | Types of the requests and events between worker and screens |
| `ui/app.ts` | The page: tabs, tavern stage, list of heroes, demo |
| `ui/{head,battle,map,camp,bag,board,sheet,victory}.ts` | The parts of each page; `bag.ts` has the gear and the shop, `sheet.ts` a hero's past and the safety copies |
| `ui/garb.ts`, `ui/wardrobe.ts` | The outfits of a hero: rules and view |
| `ui/works.ts`, `ui/yard.ts` | The buildings of the guild: rules and view |
| `ui/gear.ts`, `ui/bench.ts` | Dressing everyone and the smith's better pieces: rules, and the view of the smith |
| `ui/report.ts`, `ui/keeper.ts` | The report of an absence and the diary of the guild: rules and views |
| `ui/legends.ts`, `ui/mentors.ts`, `ui/gallery.ts` | Heroes who left and those they teach: rules and view |
| `ui/chronicle.ts`, `ui/press.ts` | The weekly chronicle: rules and view |
| `ui/i18n.ts` | All visible text, English and Portuguese |
| `ui/style.css` | All styling |
| `assets/` | Images used at run time |
| `tools/` | End to end test and art slicing |
| `test/` | Unit and worker tests |

## One refresh

The worker refreshes on `agent.status.changed`, every 10 seconds, and when a screen asks. Only one
refresh runs at a time, with at most one more waiting.

1. List up to 40 active workspaces and their agents. With more, keep those that need someone, then
   those at work.
2. `enrol`: give each agent its lasting hero (`ui/roster.ts`).
   `follow` then notes who left and whose workspace is gone (`ui/legends.ts`).
3. `record`: follow each hero's task and diary, and report the tasks that just ended.
4. `turn`: when a week is over, print its chronicle, before any victory of the new one.
5. `reward`, `count`, `raise`, `settle`, `brew`: pay victories, move the work under way, pay missions
   and achievements, give the potions of the day. `outfit` then dresses whoever arrived, if asked to.
6. Trim to the size limit, replace the data in memory in one step, then write and publish.

Between steps 2 and 6 there is no `await`, so nothing sees half-done progress.

## Activity

The `agent.tool.before` and `agent.tool.after` hooks tell what a terminal agent is doing. Only a
category is kept (`read`, `forge`, `run`, `search`, `other`), in memory. Orca **waits** on the
`before` hook: its handler returns nothing and defers the redraw.

## Storage

One key, `save`, holds `{ journal, guild, roster, activity?, dungeons? }`, so a write keeps all of it or none. Orca limits
a value to 256 KiB; `fit` targets 220 KiB by trimming diary lines first, then dungeons without a present member, then the oldest activity
rows and their checkpoints, and only then dropping the heroes unseen the longest. Completion
receipts are retained until the activity rows have been removed.

`roster.heroes` holds the name and class of each hero, and `garb` only when an outfit was picked by hand:
the finest one follows from the XP.

`roster.trails` remembers where each hero worked and when it left. A workspace counts as removed only
when Orca's list is complete and has others of the same host.

`visit` holds when someone was last at a screen and the absence still to be told (`ui/report.ts`). It
is not progress, so copies and restores leave it alone.

Safety copies are kept under `backup.daily`, `backup.reset`, `backup.earlier`, `backup.restore` and
`backup.upgrade`.

Old saves must keep loading. Add fields as optional, or migrate in `openStore`.

## Screens

Orca refuses a message with a field set to `undefined`: leave the field out.

Messages to a screen are limited to 256 KiB, so the worker sends diary lines only for heroes on
screen, and fewer of them when needed.

Views rebuild only when their data changes, and card and sprite elements are reused: replacing a
button under the pointer loses the click.

Past 12 heroes (`CROWD` in `ui/clans.ts`) the list, the hall and the map gather them in clans. Worker
and screens use the same functions, so a victory names the region and the raid that were on screen.

Under 766 px everything is one column: the list follows the hall, and a line in it opens the hero's
page. Under 421 px (the sidebar) the hall is also zoomed in.

Positions in the tavern and on the map are percentages of the background picture.

Every hero is drawn through `heroArt` in `ui/dom.ts`, or `garbArt` when the outfit is known. A finer outfit
can be taller than the first, by a plume or a halo: `TALL` says by how much, so that where heroes stand
together the body keeps its size. `tools/sprites.py` prints its values.
