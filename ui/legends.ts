/** Heroes who left: some may return, others are legends of the guild. Pure rules. */
import type { Garb } from './garb.ts'
import { type Apprentice, apprenticesOf } from './mentors.ts'
import { type Agent, type HeroClass, type Journal, level, xpOf } from './model.ts'
import type { Guild } from './rpg.ts'
import type { Roster } from './roster.ts'

/** What is remembered of where a hero worked. `left` and `ended` are when it, and its workspace, were first missed. */
export type Trail = {
  place?: string
  clan?: string
  clanId?: string
  host?: string
  since?: number
  left?: number
  ended?: number
  /** When a long absence began, until the hero does something again. */
  asleep?: number
  /** The last return worth telling, and when that absence began. */
  back?: { at: number; left: number }
  /** The legend who teaches this hero, and when there was nothing left to learn. */
  mentor?: string
  graduated?: number
  /** The project was picked by hand. */
  chosen?: boolean
}

/** What one look at Orca showed of its workspaces. */
export type Sight = {
  rows: Map<string, { host: string; place: string; clan: string; clanId: string }>
  /** Listed, but nobody could tell which agents are there. */
  unseen: Set<string>
  /** False when Orca cut the list: a workspace missing from it may still exist. */
  whole: boolean
}

// An agent that restarts, or a list read halfway, is not a farewell.
export const GRACE_MS = 60_000
export const RETURN_MS = 30 * 60_000
// Counted in work and not in tasks: a dozen quick replies take a minute.
export const PORTRAIT_MS = 10 * 60_000
const MAX_GONE = 100
const MAX_APPRENTICES = 6

/** Keys are `workspace|agent|number`, and only the workspace may hold the separator. */
export function partsOf(key: string): { workspaceId: string; agent: string } {
  const [agent = '', ...rest] = key.split('|').slice(0, -1).reverse()
  return { workspaceId: rest.reverse().join('|'), agent }
}

/** Notes who is here, who left and whose workspace is no more. */
export function follow(roster: Roster, heroes: (Pick<Agent, 'state' | 'stateStartedAt'> & { key: string })[], sight: Sight, journal: Journal, now: number) {
  // When each of those present last did something.
  const acted = new Map(heroes.map((hero) => [hero.key, hero.state === 'working' ? now : hero.stateStartedAt]))
  const hosts = new Set([...sight.rows.values()].map((row) => row.host))
  const trails: Record<string, Trail> = {}
  for (const key of Object.keys(roster.heroes)) {
    const { workspaceId } = partsOf(key)
    const known = roster.trails?.[key]
    const row = sight.rows.get(workspaceId)
    const { left, ended, ...rest } = known ?? {}
    // Heroes from before trails were kept have a diary already: nobody knows when they came.
    const trail: Trail = { ...(known || journal[key] ? {} : { since: now }), ...rest, ...row }
    const last = acted.get(key)
    if (last !== undefined) {
      if (left !== undefined && now - left >= RETURN_MS) trail.asleep ??= left
      // One agent at work wakes its whole workspace: the others are not back until they do something.
      if (trail.asleep !== undefined && last >= trail.asleep) {
        trail.back = { at: now, left: trail.asleep }
        delete trail.asleep
      }
    } else {
      const host = trail.host ?? (workspaceId.includes(':local:') ? 'local' : '')
      if (left !== undefined) trail.left = left
      else if (!sight.unseen.has(workspaceId) && (row || sight.whole)) {
        trail.left = known ? now : (journal[key]?.seen ?? now)
      }
      // A machine that is away takes its workspaces off the list, which does not end them.
      if (!row && (ended !== undefined || (sight.whole && hosts.has(host)))) trail.ended = ended ?? (known ? now : (trail.left ?? now))
    }
    trails[key] = trail
  }
  const changed = JSON.stringify(trails) !== JSON.stringify(roster.trails ?? {})
  return { roster: changed ? { ...roster, trails } : roster, changed }
}

export type Gone = {
  key: string
  name: string
  heroClass: HeroClass
  garb?: Garb
  agent: string
  place?: string
  clan?: string
  since?: number
  left: number
  ended?: number
  quests: number
  xp: number
  workedMs: number
  chosen?: boolean
  /** How many learn from this legend now, how many are done, and some of them. */
  school?: { learning: number; graduated: number; some: Apprentice[] }
}

/** Everyone who left, the most experienced first. */
export function goneOf(roster: Roster, journal: Journal, guild: Guild, present: ReadonlySet<string>, now: number): Gone[] {
  const teachers = new Set(Object.values(roster.trails ?? {}).map((trail) => trail.mentor))
  return Object.entries(roster.heroes)
    .flatMap(([key, look]): Gone[] => {
      const { left, ended, place, clan, since, chosen } = roster.trails?.[key] ?? {}
      if (present.has(key) || left === undefined || now - left < GRACE_MS) return []
      return [{
        key, ...look, left,
        agent: partsOf(key).agent,
        ...(place && { place }),
        ...(clan && { clan }),
        ...(chosen && { chosen }),
        ...(since !== undefined && { since }),
        ...(ended !== undefined && now - ended >= GRACE_MS && { ended }),
        quests: journal[key]?.quests ?? 0,
        xp: xpOf(journal[key]),
        workedMs: guild.careers?.[key]?.workedMs ?? 0
      }]
    })
    .sort((a, b) => b.xp - a.xp || b.left - a.left)
    .slice(0, MAX_GONE)
    .map((one) => {
      const all = teachers.has(one.key) ? apprenticesOf(roster, one.key, present, journal) : []
      if (!all.length) return one
      const graduated = all.filter((other) => other.graduated !== undefined).length
      return { ...one, school: { learning: all.length - graduated, graduated, some: all.slice(0, MAX_APPRENTICES) } }
    })
}

export type Fate = 'legend' | 'away' | 'guest'
export const fateOf = (one: Pick<Gone, 'ended' | 'workedMs'>): Fate =>
  one.workedMs < PORTRAIT_MS ? 'guest' : one.ended !== undefined ? 'legend' : 'away'

export const FRAMES = [[10, 'gold'], [5, 'silver'], [3, 'bronze'], [1, 'wood']] as const
export const frameOf = (xp: number) => FRAMES.find(([from]) => level(xp).level >= from)![1]

export type TitleId = 'dragons' | 'giants' | 'tireless' | 'trusted' | HeroClass
/** What a hero is remembered for: the rarest thing it did, or its class. */
export function titleOf(one: Pick<Gone, 'key' | 'heroClass' | 'quests' | 'workedMs'>, guild: Guild): TitleId {
  const career = guild.careers?.[one.key]
  if ((career?.dragons ?? 0) >= 3) return 'dragons'
  if ((career?.bosses ?? 0) >= 3) return 'giants'
  if (one.workedMs >= 10 * 60 * 60_000) return 'tireless'
  return one.quests >= 50 ? 'trusted' : one.heroClass
}

export type Trip = { kind: 'legend' | 'away' | 'guest'; hero: Gone }

/** Farewells since the last state. Those who never finished a task leave without a word. */
export function newTrips(before: Gone[], after: Gone[]): Trip[] {
  const known = new Map(before.map((one) => [one.key, one]))
  return after.flatMap((hero): Trip[] => {
    if (!hero.quests) return []
    const old = known.get(hero.key)
    const legend = fateOf(hero) === 'legend'
    if (old) return legend && old.ended === undefined ? [{ kind: 'legend', hero }] : []
    return [{ kind: legend ? 'legend' : hero.ended !== undefined ? 'guest' : 'away', hero }]
  })
}
