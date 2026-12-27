# Game rules

The rules live in `ui/model.ts`, `ui/garb.ts`, `ui/rpg.ts`, `ui/gear.ts`, `ui/skills.ts`, `ui/works.ts`,
`ui/goals.ts`, `ui/clans.ts`, `ui/legends.ts`, `ui/mentors.ts`, `ui/chronicle.ts` and `ui/world.ts`. If this
page and the code disagree, the code is right; please fix the page.

## Heroes

There is one hero per agent type in each workspace. A second agent of the same type, running at the
same time, gets a hero of its own. Names and classes are picked automatically and can be changed in
the Hero tab.

Classes: Mage, Smith, Ranger, Knight, Healer, Rogue.

| State in Orca | In the tavern |
| --- | --- |
| Working | On a quest |
| Waiting or blocked | Needs you |
| Done | Resting |

### Outfits

A hero wears finer clothes at two levels, and each class has its own. They change only its looks.

| Outfit | From level |
| --- | --- |
| The first | 1 |
| With silver | 5 |
| With gold | 10 |

They change by themselves, and a new one is announced. The hero's page also lets you go back to an earlier
one, which then stays on until you pick the finest again. Heroes who left keep what they wore.

## Tasks and time

A task starts when an agent starts working and ends when it is done. Only time working counts:
waiting for your answer does not, and neither does a stretch longer than 3 minutes that the plugin
did not see (Orca closed or asleep).

**Effort** is the time worked divided by 5 minutes, never below 0.2 or above 3.

## XP and levels

A finished task gives `20 × effort` XP, plus the percentages of the library, of a mentor and of the
hero's gear. Each level takes 100 XP.

## Fights

While a task is open the hero fights a monster. The health bars only show the passing of time; the
fight ends when the task does.

| Monster | Base gold | Chance |
| --- | --- | --- |
| Slime | 20 | 3 in 9 |
| Goblin | 25 | 3 in 9 |
| Golem | 35 | 2 in 9 |
| Dragon | 60 | 1 in 9 |

A task of **20 minutes or more** faces a boss: the lord of its region.

**Gold** = base × (100% + gold bonus + 50% if a potion is used) × effort, doubled for a boss. The bonus
adds up the forge, the hero's gear and its skills.

**Item drop**: (20 + 2 × luck)%, scaled down when effort is below 1. A boss always drops one. Drops
are a potion (3 in 6), boots, sword or helmet.

A **potion** is used on the next victory of at least 1 minute.

## Stats and skills

Attack starts at `5 + 2 × level`, defense at `2 + level`. Gear and skills add to them. The totals only
change how the fight looks, but gear also pays, whatever the level of who wears it:

- each point of attack on a piece adds 1% to the gold of a task;
- each point of defense adds 1% to its XP.

| Level | Skill slot | Bonus | Used while the agent |
| --- | --- | --- | --- |
| 1 | First | none | edits files (and by default) |
| 2 | Second | +2 defense | reads or searches |
| 4 | Third | +3 attack | runs commands |
| 8 | Fourth | +5 luck, +10% gold | |

Skill names differ per class; see `ui/skills.ts`.

## Shop

You start with 100 gold. Gear is shared by the guild: a copy can be worn by one hero at a time.
The shop asks before selling something the guild already has.

| Gear | Slot | Effect | Price |
| --- | --- | --- | --- |
| Leather boots | Feet | +3 defense | 90 |
| Iron sword | Weapon | +6 attack | 120 |
| Iron helmet | Head | +4 defense | 150 |
| Leather armor | Body | +6 defense | 220 |
| Ruby ring | Ring | +5 luck | 250 |
| Grimoire | Book | +10% gold | 300 |
| Hunting bow | Weapon | +9 attack | 350 |
| War hammer | Weapon | +11 attack | 600 |
| Old staff | Weapon | +14 attack | 1000 |
| Health potion | | +50% gold, once | 40 |

Relics cost 2500 each and only one class can wear each:

| Relic | Class | Effect |
| --- | --- | --- |
| Archmage staff | Mage | +18 attack |
| Anvil breaker | Smith | +14 attack, +6 defense |
| Wind bow | Ranger | +16 attack, +5 luck |
| Oath blade | Knight | +15 attack, +5 defense |
| Holy psalter | Healer | +8 defense, +20% gold |
| Shadow signet | Rogue | +6 attack, +15 luck |

A pet grows alongside its hero after 3 and 10 eligible tasks (at least one minute of work). Progress belongs to that hero and pet type, stays when equipment or sessions change, and stops at 10; pets of the same type share that hero’s progress. Only the pet equipped when a task ends advances. Growth changes its appearance, not its stats.

Pets fill a slot of their own and follow the hero who has them. They do not affect the
Collector achievement, and bring luck only once the guild has a stable: courier rabbit (400), tavern cat (500), wise owl (600), clever fox (800), wolf
pup (1000), baby dragon (3000).

Decorations are bought once, appear in the tavern and do not affect fights: potted fern (150), red
rug (200), golden trophy (500), suit of armor (800), aquarium (1200), tavern dog (1500).

## The backpack

Pieces that nobody present wears are spare. Heroes who are away keep theirs until someone needs them.

**Equip everyone** gives each hero present the best spare piece for each slot, the most experienced hero
first. Nobody loses a piece or gets a worse one, nor gives up defense or gold bonus for more points, and pets are left for you to give. The guild can also equip
whoever arrives or returns from then on; what you take off a hero stays off until it leaves.

## The smith

A guild with a forge has a smith, who turns three spare and equal pieces into a better one. It costs no
gold and cannot be undone. Pieces in use are never taken.

| | Common | Steel | Runic |
| --- | --- | --- | --- |
| Made of | found or bought | three common | three of steel |
| Forge | | level 1 | level 2 |
| Sword | +6 attack | +10 | +15 |
| Boots | +3 defense | +5 | +8 |
| Helmet | +4 defense | +7 | +11 |

## The hall

The highest hero level decides it: a hut at first, the tavern from level 3, a noble hall from level 8.
It is night from 18:00 to 06:00.

## The yard

Five plots, each with one building of three levels. A work is paid in gold when it starts and then
takes victories to finish; tasks shorter than 1 minute do not count. There is one work at a time, and
a building goes on working while it is improved. Each level looks different.

| Building | Gives | Level 1 | Level 2 | Level 3 |
| --- | --- | --- | --- | --- |
| Forge | Gold in fights | +5% | +10% | +15% |
| Library | XP per task | +5% | +10% | +15% |
| Stable | Luck of a hero with a pet | +3 | +6 | +10 |
| Garden | Health potions a day | 1 | 2 | 3 |
| Bell tower | Reward of the daily missions | +25% | +50% | +100% |
| | **Price** | 800 | 2000 | 5000 |
| | **Victories** | 5 | 12 | 25 |

## While you were away

The innkeeper reports an absence of 30 minutes or more, if a task ended or someone called meanwhile.
You are there when you move the mouse or press a key in a tavern screen; having it open is not enough.
Only what happened with Orca open counts, and only the last 60 victories are kept.

## Legends

A hero leaves when its agent closes. What happens next depends on its workspace and on its work:

| | Worked 10 minutes or more | Worked less |
| --- | --- | --- |
| The workspace still exists | Travelling | Guest book |
| The workspace was removed | Legend, with a portrait | Guest book |

- A hero who returns is the same: name, class, level and gear. A return is announced after 30 minutes away,
  once the hero does something: one agent at work brings back its whole workspace, idle heroes included.
- A farewell waits 1 minute, so that an agent that restarts does not cause one, and is announced only
  for heroes who finished a task.
- Workspaces of a machine that Orca cannot reach do not count as removed.
- The frame follows the level: wood, bronze from 3, silver from 5, gold from 10.
- The title comes from the first that fits: 3 dragons, 3 bosses, 10 hours of work, 50 tasks, or the class.
- The greatest deed is the longest fight, a boss before any other.

The hall lists up to 100 heroes, those with the most XP.

### Mentors

A hero below level 3 whose project has a legend becomes its apprentice. With several legends the one of
most XP teaches, and the mentor does not change afterwards. A legend can have any number of apprentices.

| Frame of the legend | XP per task |
| --- | --- |
| Wood | +5% |
| Bronze | +10% |
| Silver | +15% |
| Gold | +20% |

This adds to the library. The apprentice graduates at level 3, and the lessons end. A legend whose project
was not noted teaches nobody until you choose one in its story.

## The weekly chronicle

A week goes from Monday to Sunday by the clock of your computer. Its chronicle comes out with the first
refresh of the next one, and only if there was a victory. All victories count, quick replies included.

- The headline is the first there is of: a new legend, a boss beaten, a finished building, a graduation,
  the day with the most victories.
- The hero of the week is who gained the most XP. The crown changes nothing else.
- Numbers are compared only with the week right before, when both were counted from their first day. A
  guild from before the chronicle starts its first week with the last 60 victories at most.
- The last 8 editions are kept.

## Map

| Region | Opens at hero level |
| --- | --- |
| Forest, Mine, Tower | 1 |
| Ruins | 5 |
| Swamp | 10 |

Each workspace takes a region; in a crowded guild, each clan does. Every region has its own arena and its own four monsters.

## Clans

The heroes of one project are a clan. Clans show once the guild is **crowded**: more than 12 heroes.

- The **leader** is the member with the most XP.
- A **call** is a hero who needs you. It turns to a signal fire after 5 minutes and to an alarm after 15.
- A **raid** is 5 or more members working at once. They face the lord of their region together. The
  victory pays what it would alone, and does not count as a boss or a dragon.

A raid also opens a shared dungeon for its working members. Each completed task of at least one minute by a member deals one of five blows; joining is automatic while the raid is active. Members who leave keep their share. Once five tasks are completed, each participant earns 10 guild gold once, even after reconnecting. Each task remains assigned to the dungeon it joined, even if its hero changes project; the hero may join the new project and keep a share in both. A cleared dungeon closes when its clan stops working. An unfinished dungeon expires after seven UTC days without its clan working; at most 40 encounters and 48 KiB are kept, evicting the oldest inactive first (then the oldest active if needed). An encounter keeps at most 200 participants, so expired or evicted encounters lose their unpaid shares.

A crest is picked from the clans present, so it can change when others come and go.

## Daily missions

| Mission | Reward |
| --- | --- |
| Finish 5 tasks | 60 |
| Work for 30 minutes | 60 |
| Win with 2 different heroes | 40 |

Tasks shorter than 1 minute pay XP and gold but do not count towards finishing tasks or winning with
different heroes.

## Achievements

| Achievement | Goal | Reward |
| --- | --- | --- |
| First blood | Win a fight | 25 |
| Veteran guild | Win 25 fights | 100 |
| Living legend | Win 100 fights | 300 |
| Giant slayer | Beat a boss | 50 |
| Dragon slayer | Beat a dragon (a boss is not one) | 50 |
| Adept | Take a hero to level 4 | 80 |
| Master | Take a hero to level 8 | 200 |
| Full company | Win with 4 heroes | 100 |
| Collector | Own 5 different items | 100 |
| Deep coffers | Earn 1000 gold from fights | 150 |

## Specializations

Veterans at level 8 can choose Champion (+5 attack) or Guardian (+5 defense). They can switch paths at any time; their base class, identity and equipment remain unchanged.

## Legendary equipment

Each boss victory (a task of at least 20 minutes) independently rolls a 3% chance of a legendary
item, replacing its guaranteed ordinary drop. On success, the Dawn blade (+20 attack, +4 luck),
Star helm (+14 defense, +3 luck), or Swift boots (+11 defense, +3 luck) is chosen with equal
probability. The seed determines both rolls, so a victory cannot be rerolled. These items are not
sold or used in smithing; they can be equipped and automatically assigned like other gear.

## Tavern events

Every four hours after the previous event, a merchant, visitor or invasion is drawn with equal probability. The offer lasts 30 minutes from the next observation; missed offers award nothing. Participation is optional and has a 70% chance of earning 50 gold. Passing or failure earns nothing. The next interval starts when the offer is answered or observed expired; time away does not accumulate offers.

## Prestige

Each hero earns a one-time guild gold reward at levels 10, 20 and 30: 250, 500 and 1000 gold respectively. Earlier milestones are paid together when an existing hero already qualifies. Prestige does not reset XP, history or achievements; receipts follow the lasting hero key.
