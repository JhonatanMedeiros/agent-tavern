/** Heroes of one project form a clan. How a large guild is told apart. Pure rules, like model.ts. */
import { type Hero, type Journal, type Mood, hash, moodOf, xpOf } from './model.ts'
import { type RegionId, assign } from './world.ts'

/** Up to this many heroes everyone fits in the hall and the list; past it the guild gathers in clans. */
export const CROWD = 12
export const crowded = (heroes: unknown[]) => heroes.length > CROWD

/** This many of one clan at work at once, in a crowded guild, face the lord of their region together. */
export const RAID = 5

export const COLORS = ['#2f5f9e', '#8f3322', '#3f6f3a', '#6b4596', '#a06a1c', '#1f7274', '#97406b', '#5b5f6b'] as const
export const CRESTS = ['owl', 'drake', 'wolf', 'fox', 'cat', 'rabbit'] as const
export type Crest = { color: (typeof COLORS)[number]; animal: (typeof CRESTS)[number] }

export type Clan = {
  id: string
  name: string
  crest: Crest
  /** The one with the most experience. */
  leader: Hero
  /** The leader first, then those at work, then the rest. */
  members: Hero[]
  count: Record<Mood, number>
  raid: boolean
}

/** A hero from before clans is a clan of its workspace. */
export const clanOf = (hero: Hero) => hero.clan ?? { id: hero.workspaceId, name: hero.workspace }

/** The workspace without the project in front, which its clan already says. */
export function placeOf(hero: Hero): string {
  const project = `${clanOf(hero).name} · `
  return hero.workspace.startsWith(project) ? hero.workspace.slice(project.length) : hero.workspace
}

const ORDER: Mood[] = ['help', 'adventure', 'rest']

/** Those who need you first, whoever has waited longest at the front; then the busy; then the rest. */
export function byNeed(a: Hero, b: Hero): number {
  const mood = moodOf(a.state)
  return ORDER.indexOf(mood) - ORDER.indexOf(moodOf(b.state)) || (mood === 'help' ? a.stateStartedAt - b.stateStartedAt : 0)
}

/** How long a call has waited: a candle, a signal fire, an alarm. */
export type Urgency = 1 | 2 | 3
export const urgency = (waitedMs: number): Urgency => (waitedMs < 5 * 60_000 ? 1 : waitedMs < 15 * 60_000 ? 2 : 3)

/** The clans of these heroes, largest first. No two share a crest while there are crests left. */
export function clansOf(heroes: Hero[], journal: Journal): Clan[] {
  const groups = new Map<string, Hero[]>()
  for (const hero of heroes) {
    const { id } = clanOf(hero)
    groups.set(id, [...(groups.get(id) ?? []), hero])
  }
  const total = COLORS.length * CRESTS.length
  const taken = new Set<number>()
  const clans = [...groups].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, all]): Clan => {
    if (taken.size === total) taken.clear()
    let i = hash(id) % total
    while (taken.has(i)) i = (i + 1) % total
    taken.add(i)
    const xp = (hero: Hero) => xpOf(journal[hero.key])
    const leader = all.reduce((best, hero) => (xp(hero) > xp(best) || (xp(hero) === xp(best) && hero.key < best.key) ? hero : best))
    const count = { help: 0, adventure: 0, rest: 0 }
    for (const hero of all) count[moodOf(hero.state)]++
    return {
      id,
      name: clanOf(all[0]!).name,
      crest: { color: COLORS[i % COLORS.length]!, animal: CRESTS[Math.floor(i / COLORS.length)]! },
      leader,
      members: [leader, ...all.filter((hero) => hero !== leader).sort(byNeed)],
      count,
      raid: crowded(heroes) && count.adventure >= RAID
    }
  })
  return clans.sort((a, b) => b.members.length - a.members.length || (a.name < b.name ? -1 : 1))
}

/** Who gets a place where there is not room for all: the callers, the leaders, then whoever is busy. */
export function byRank(heroes: Hero[], clans: Clan[]): Hero[] {
  const leaders = new Set(clans.map((clan) => clan.leader.key))
  const rank = (hero: Hero) => (moodOf(hero.state) === 'help' ? 0 : leaders.has(hero.key) ? 1 : 2)
  return [...heroes].sort((a, b) => rank(a) - rank(b) || byNeed(a, b))
}

/** The clan this hero is raiding with, if any. */
export const raidOf = (clans: Clan[], key: string) =>
  clans.find((clan) => clan.raid && clan.members.some((hero) => hero.key === key && hero.state === 'working'))

/** The region of each hero, by key: one per workspace, or per clan in a crowded guild. */
export function regionsOf(heroes: Hero[], top: number): Map<string, RegionId> {
  const crowd = crowded(heroes)
  const id = (hero: Hero) => (crowd ? clanOf(hero).id : hero.workspaceId)
  const regions = assign(heroes.map(id), top)
  return new Map(heroes.map((hero) => [hero.key, regions.get(id(hero))!]))
}

/** What to call each hero. Only those whose name repeats need their clan's too. */
export function callNames(heroes: Hero[], full: (name: string, clan: string) => string): Map<string, string> {
  const times = new Map<string, number>()
  for (const { name } of heroes) times.set(name, (times.get(name) ?? 0) + 1)
  return new Map(heroes.map((hero) => [hero.key, times.get(hero.name)! > 1 ? full(hero.name, clanOf(hero).name) : hero.name]))
}
