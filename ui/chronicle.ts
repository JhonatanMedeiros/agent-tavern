/** The weekly chronicle: victories are added up as they come, the rest is read from its dates when the week ends. Pure rules. */
import { type Garb, garbOf } from './garb.ts'
import { greater } from './goals.ts'
import { fateOf } from './legends.ts'
import { type HeroClass, type Journal, XP_PER_QUEST, effort, xpOf } from './model.ts'
import { entryOf } from './report.ts'
import type { Look, Roster } from './roster.ts'
import type { Best, Guild, Loot } from './rpg.ts'
import type { WorkId } from './works.ts'

type Doer = { name: string; heroClass: HeroClass; wins: number; workedMs: number; xp: number; levels: number }
type Fight = Best & { name: string; heroClass: HeroClass }
type Totals = { start: number; from?: number; wins: number; workedMs: number; gold: number; days: number[]; best?: Fight }

/**
 * The week under way. `start` is its Monday; `from` is there when counting began later than that.
 * `told` is when the last victory counted was won.
 */
export type Week = Totals & { told: number; heroes: { [heroKey: string]: Doer } }

type Face = { name: string; heroClass: HeroClass; garb?: Garb; at: number }
type Crowd = { count: number; names: string[] }
export type Edition = Totals & {
  n: number
  /** In the clothes it had on when the week ended. */
  hero?: Doer & { key: string; garb?: Garb }
  legends: (Face & { clan?: string; quests: number; xp: number })[]
  graduates: (Face & { mentor?: string })[]
  works: { id: WorkId; level: number; at: number }[]
  arrived: Crowd
  left: Crowd
}

const MAX_EDITIONS = 8
const MAX_HEROES = 150
const MAX_EVENTS = 6
const MAX_NAMES = 5

/** The Monday of a week, at midnight here. */
export function weekOf(at: number): number {
  const date = new Date(at)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7)).getTime()
}
/** Weeks are not all as long: clocks change. */
export function nextWeek(start: number): number {
  const date = new Date(start)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 7).getTime()
}

/** One more victory. `xp` and `levels` are what the hero gained with it. */
export function tell(week: Week, loot: Loot, look: Look | undefined, xp: number, levels: number, quest?: string | null): Week {
  const workedMs = loot.workedMs ?? 0
  const days = [...week.days]
  days[(new Date(loot.at).getDay() + 6) % 7]! += 1
  const next: Week = { ...week, told: loot.at, days, wins: week.wins + 1, gold: week.gold + loot.gold, workedMs: week.workedMs + workedMs }
  if (!look) return next
  const { name, heroClass } = look
  const { at, monster, region, boss, raid } = loot
  const fight: Fight = {
    at, monster, workedMs, name, heroClass,
    ...(region && { region }), ...(boss && { boss }), ...(raid && { raid }), ...(quest && { quest })
  }
  const past = week.heroes[loot.hero]
  const doer = { name, heroClass, wins: (past?.wins ?? 0) + 1, workedMs: (past?.workedMs ?? 0) + workedMs, xp: (past?.xp ?? 0) + xp, levels: (past?.levels ?? 0) + levels }
  let heroes = { ...week.heroes, [loot.hero]: doer }
  const all = Object.entries(heroes)
  if (all.length > MAX_HEROES) heroes = Object.fromEntries(all.sort((a, b) => b[1].xp - a[1].xp).slice(0, MAX_HEROES))
  return { ...next, heroes, best: week.best ? (greater(week.best, fight) as Fight) : fight }
}

const blank = (start: number): Week => ({ start, told: start - 1, wins: 0, workedMs: 0, gold: 0, days: [0, 0, 0, 0, 0, 0, 0], heroes: {} })

/** Counts what the log remembers and the week does not, as after a while with an older version of the plugin. */
function catchUp(week: Week, guild: Guild, roster: Roster, journal: Journal): Week {
  const end = nextWeek(week.start)
  return guild.log
    .filter((loot) => loot.at > week.told && loot.at < end)
    .reduce(
      (sum, loot) => tell(sum, loot, roster.heroes[loot.hero], Math.round(XP_PER_QUEST * effort(loot.workedMs ?? 0)), 0, entryOf(journal, loot)?.quest),
      week
    )
}

/** A guild from before the chronicle begins with what the log remembers of this week. */
function begin(guild: Guild, roster: Roster, journal: Journal, now: number): Week {
  const week = catchUp(blank(weekOf(now)), guild, roster, journal)
  return guild.tally?.wins ? { ...week, from: guild.log.find((loot) => loot.at >= week.start)?.at ?? now } : week
}

const crowd = (names: string[]): Crowd => ({ count: names.length, names: names.slice(0, MAX_NAMES) })

function print(week: Week, n: number, guild: Guild, roster: Roster, journal: Journal): Edition {
  const end = nextWeek(week.start)
  const during = (at: number | undefined): at is number => at !== undefined && at >= week.start && at < end
  const known = Object.entries(roster.trails ?? {}).flatMap(([key, trail]) => {
    const look = roster.heroes[key]
    return look ? [{ key, trail, look, quests: journal[key]?.quests ?? 0 }] : []
  })
  const legends = known
    .filter(({ key, trail }) => during(trail.ended) && fateOf({ ended: trail.ended, workedMs: guild.careers?.[key]?.workedMs ?? 0 }) === 'legend')
    .map(({ key, trail, look, quests }) => ({ ...look, at: trail.ended!, quests, xp: xpOf(journal[key]), ...(trail.clan && { clan: trail.clan }) }))
    .sort((a, b) => b.xp - a.xp)
  const graduates = known
    .filter(({ trail }) => during(trail.graduated))
    .map(({ trail, look }) => {
      const mentor = roster.heroes[trail.mentor ?? '']?.name
      return { ...look, at: trail.graduated!, ...(mentor && { mentor }) }
    })
  const [best] = Object.entries(week.heroes).sort(([, a], [, b]) => b.xp - a.xp || b.wins - a.wins)
  const { heroes: _, told: _told, ...totals } = week
  const star = best && roster.heroes[best[0]]
  return {
    ...totals,
    n,
    ...(best && { hero: { key: best[0], ...best[1], ...(star && { garb: garbOf(star, xpOf(journal[best[0]])) }) } }),
    legends: legends.slice(0, MAX_EVENTS),
    graduates: graduates.slice(0, MAX_EVENTS),
    works: (guild.built ?? []).filter((one) => during(one.at)).slice(0, MAX_EVENTS),
    arrived: crowd(known.filter(({ trail }) => during(trail.since)).map(({ look }) => look.name)),
    left: crowd(known.filter(({ trail, quests }) => quests && trail.ended === undefined && during(trail.left)).map(({ look }) => look.name))
  }
}

/** Starts a new week when it is time, printing the one that ended. A week with nothing won has no edition. */
export function turn(guild: Guild, roster: Roster, journal: Journal, now: number): Guild {
  if (guild.week?.told === undefined) return { ...guild, week: begin(guild, roster, journal, now) }
  const week = catchUp(guild.week, guild, roster, journal)
  const start = weekOf(now)
  if (start <= week.start) return week === guild.week ? guild : { ...guild, week }
  const next = { ...guild, week: catchUp(blank(start), guild, roster, journal) }
  if (!week.wins) return next
  const past = guild.editions ?? []
  return { ...next, editions: [...past, print(week, (past.at(-1)?.n ?? 0) + 1, guild, roster, journal)].slice(-MAX_EDITIONS) }
}

/** The edition of the week before, if both were counted whole. */
export function comparable(editions: Edition[], edition: Edition): Edition | undefined {
  if (edition.from !== undefined) return undefined
  return editions.find((one) => one.from === undefined && nextWeek(one.start) === edition.start)
}

export type Lead = 'legend' | 'boss' | 'work' | 'graduate' | 'day'
/** What makes the headline: the rarest thing of the week. */
export const leadOf = (edition: Edition): Lead =>
  edition.legends.length ? 'legend' : edition.best?.boss ? 'boss' : edition.works.length ? 'work' : edition.graduates.length ? 'graduate' : 'day'

/** Who wears the crown until the next edition. */
export const crowned = (guild: Guild): string | undefined => guild.editions?.at(-1)?.hero?.key
export const unread = (guild: Guild): Edition | undefined => {
  const last = guild.editions?.at(-1)
  return last && last.n !== guild.read ? last : undefined
}
