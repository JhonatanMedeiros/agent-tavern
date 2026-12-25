/** Legends teach the newcomers of their project. Pure rules. */
import type { Garb } from './garb.ts'
import { GRACE_MS, type Trail, fateOf, frameOf, titleOf, type TitleId } from './legends.ts'
import { type HeroClass, type Journal, XP_PER_LEVEL, level, xpOf } from './model.ts'
import type { Roster } from './roster.ts'
import type { Guild } from './rpg.ts'

/** The level at which an apprentice has learned it all. */
export const GRADUATE_LEVEL = 3
/** Percent of XP added, by the frame of the legend. */
export const LESSONS = { wood: 5, bronze: 10, silver: 15, gold: 20 } as const

export type Mentor = { key: string; name: string; heroClass: HeroClass; garb?: Garb; xp: number; title: TitleId; percent: number }
export type Apprentice = { key: string; name: string; heroClass: HeroClass; garb?: Garb; xp: number; place?: string; graduated?: number }

const learning = (journal: Journal, key: string) => level(xpOf(journal[key])).level < GRADUATE_LEVEL
export const xpToGraduate = (xp: number) => (GRADUATE_LEVEL - 1) * XP_PER_LEVEL - xp

/** Names are compared only when one of the two was kept without its id. */
const sameProject = (a: Trail, b: Trail) => (a.clanId && b.clanId ? a.clanId === b.clanId : !!a.clan && a.clan === b.clan)

/** Gives a mentor to each newcomer whose project has a legend: the one of most XP, and for good. */
export function apprentice(roster: Roster, present: ReadonlySet<string>, journal: Journal, guild: Guild, now: number): Roster {
  const all = roster.trails ?? {}
  const legends = Object.keys(all)
    .filter((key) => {
      const { ended } = all[key]!
      return !present.has(key) && ended !== undefined && now - ended >= GRACE_MS && fateOf({ ended, workedMs: guild.careers?.[key]?.workedMs ?? 0 }) === 'legend'
    })
    .sort((a, b) => xpOf(journal[b]) - xpOf(journal[a]))
  const trails = { ...all }
  let changed = false
  for (const key of legends.length ? present : []) {
    const trail = all[key]
    if (!trail || (trail.mentor && roster.heroes[trail.mentor]) || trail.graduated !== undefined || !learning(journal, key)) continue
    const mentor = legends.find((legend) => sameProject(all[legend]!, trail))
    if (!mentor) continue
    trails[key] = { ...trail, mentor }
    changed = true
  }
  return changed ? { ...roster, trails } : roster
}

/** Who is teaching this hero now. */
export function mentorOf(roster: Roster, key: string, journal: Journal, guild: Guild): Mentor | undefined {
  const { mentor, graduated } = roster.trails?.[key] ?? {}
  const look = mentor ? roster.heroes[mentor] : undefined
  if (!mentor || !look || graduated !== undefined || !learning(journal, key)) return undefined
  const xp = xpOf(journal[mentor])
  const known = { key: mentor, heroClass: look.heroClass, quests: journal[mentor]?.quests ?? 0, workedMs: guild.careers?.[mentor]?.workedMs ?? 0 }
  return { key: mentor, ...look, xp, title: titleOf(known, guild), percent: LESSONS[frameOf(xp)] }
}

/** Notes who has just learned it all. `journal` already has the finished task. */
export function graduate(roster: Roster, journal: Journal, now: number): Roster {
  const done = Object.entries(roster.trails ?? {}).filter(([key, one]) => one.mentor && one.graduated === undefined && !learning(journal, key))
  if (!done.length) return roster
  return { ...roster, trails: { ...roster.trails, ...Object.fromEntries(done.map(([key, one]) => [key, { ...one, graduated: now }])) } }
}

/** Those a legend is teaching or has taught, the latter last. Whoever left halfway is not one of them. */
export function apprenticesOf(roster: Roster, mentor: string, present: ReadonlySet<string>, journal: Journal): Apprentice[] {
  return Object.entries(roster.trails ?? {})
    .filter(([key, one]) => one.mentor === mentor && roster.heroes[key] && (one.graduated !== undefined || present.has(key)))
    .map(([key, { place, graduated }]) => ({
      key, ...roster.heroes[key]!, xp: xpOf(journal[key]), ...(place && { place }), ...(graduated !== undefined && { graduated })
    }))
    .sort((a, b) => (a.graduated ? 1 : 0) - (b.graduated ? 1 : 0) || (b.graduated ?? 0) - (a.graduated ?? 0) || b.xp - a.xp)
}

/** Says where a legend came from, when nobody noted it. What Orca told is not up for change. */
export function settleIn(roster: Roster, key: string, project: { id: string; name: string }): Roster | null {
  const trail = roster.trails?.[key]
  if (!trail || trail.ended === undefined || (trail.clan && !trail.chosen)) return null
  return { ...roster, trails: { ...roster.trails, [key]: { ...trail, clan: project.name, clanId: project.id, chosen: true } } }
}
