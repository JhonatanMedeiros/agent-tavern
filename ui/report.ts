/** What the innkeeper has to tell: the time away from the tavern, and the diary of the whole guild. Pure rules. */
import { type Gone, type Trip, newTrips } from './legends.ts'
import { type Entry, type Hero, type Journal, MIN_TASK_MS, moodOf } from './model.ts'
import type { Guild, Loot } from './rpg.ts'
import type { Built } from './works.ts'

/** `seen`: the last sign of someone at a screen. `from` and `until`: an absence whose report is still open. */
export type Visit = { seen: number; from?: number; until?: number }
export type Span = { from: number; until: number }
type Known = { heroes: Hero[]; journal: Journal; guild: Guild }

// Shorter absences are not worth a report.
export const AWAY_MS = 30 * 60_000

/** The absence to tell about. While nobody is back it goes on until now. */
export function absence(visit: Visit | undefined, now: number): Span | null {
  if (!visit) return null
  if (now - visit.seen >= AWAY_MS) return { from: visit.from ?? visit.seen, until: now }
  return visit.from !== undefined && visit.until !== undefined ? { from: visit.from, until: visit.until } : null
}

/** Someone is at a screen. `untold` says whether an earlier report, not closed yet, still has news. */
export function arrive(visit: Visit | undefined, now: number, untold: (span: Span) => boolean): Visit {
  if (!visit) return { seen: now }
  if (now - visit.seen < AWAY_MS) return { ...visit, seen: now }
  const { seen, from, until } = visit
  const waiting = from !== undefined && until !== undefined && untold({ from, until })
  return { seen: now, from: waiting ? from : seen, until: now }
}

export type Report = {
  /** Who is still calling, the longest wait first. */
  calls: Hero[]
  /** Those who won and are here, the latest first, each with its victories in order. */
  winners: { hero: Hero; loots: Loot[] }[]
  /** Victories of heroes who have left. */
  others: number
  wins: number
  gold: number
  /** Works finished meanwhile. */
  built: Built[]
  /** Farewells and returns: they are told, but are not news enough for a report of their own. */
  trips: Trip[]
  returns: Hero[]
}

/** Null when nothing happened: a call from before does not count as news. */
export function reportOf({ heroes, guild, gone = [] }: Pick<Known, 'heroes' | 'guild'> & { gone?: Gone[] }, { from, until }: Span): Report | null {
  const calls = heroes
    .filter((hero) => moodOf(hero.state) === 'help' && hero.stateStartedAt <= until)
    .sort((a, b) => a.stateStartedAt - b.stateStartedAt)
  const loots = guild.log.filter((loot) => loot.at > from && loot.at <= until)
  const built = (guild.built ?? []).filter((one) => one.at > from && one.at <= until)
  if (!loots.length && !built.length && !calls.some((hero) => hero.stateStartedAt > from)) return null
  const winners = heroes
    .map((hero) => ({ hero, loots: loots.filter((loot) => loot.hero === hero.key) }))
    .filter((one) => one.loots.length)
    .sort((a, b) => b.loots.at(-1)!.at - a.loots.at(-1)!.at)
  return {
    calls,
    winners,
    others: loots.length - winners.reduce((sum, one) => sum + one.loots.length, 0),
    wins: loots.length,
    gold: loots.reduce((sum, loot) => sum + loot.gold, 0),
    built,
    trips: newTrips(gone.filter((one) => one.left <= from).map((one) => ({ ...one, ended: one.ended! <= from ? one.ended : undefined })), gone.filter((one) => one.left <= until))
      .sort((a, b) => Number(b.kind === 'legend') - Number(a.kind === 'legend')),
    returns: heroes.filter(({ back }) => back && back.at > from && back.at <= until)
  }
}

/** The line a hero's diary has for a victory: its last return before the prize was paid. */
export const entryOf = (journal: Journal, loot: Loot): Entry | undefined =>
  journal[loot.hero]?.entries.filter((entry) => entry.mood === 'rest' && entry.at <= loot.at).at(-1)

/** `quick` counts the short requests told in one line; `entry` is then the last of them. */
export type Line = { hero: Hero; entry: Entry; won: boolean; gold: number; loot?: Loot; quick?: number }
export type Filter = 'all' | 'one' | 'wins'

// Short requests this close to each other share a line.
const TOGETHER_MS = 60 * 60_000

/** One hero's diary in order, with each run of short requests as one line instead of two for each. */
function told(hero: Hero, entries: Entry[], won: Map<Entry | undefined, Loot>): Line[] {
  const lines: Line[] = []
  let task: Entry[] = []
  const line = (entry: Entry): Line => {
    const loot = won.get(entry)
    return { hero, entry, won: !!loot, gold: loot?.gold ?? 0, ...(loot && { loot }) }
  }
  for (const entry of entries) {
    if (entry.mood !== 'rest') {
      task.push(entry)
      continue
    }
    const quick = task.length > 0 && task.every((one) => one.mood === 'adventure') && entry.at - task[0]!.at < MIN_TASK_MS
    const end = line(entry)
    const last = lines.at(-1)
    if (!quick) lines.push(...task.map(line), end)
    else if (last?.quick && entry.at - last.entry.at < TOGETHER_MS) {
      lines[lines.length - 1] = { hero, entry, won: last.won || end.won, gold: last.gold + end.gold, quick: last.quick + 1 }
    } else lines.push({ hero, entry, won: end.won, gold: end.gold, quick: 1 })
    task = []
  }
  return [...lines, ...task.map(line)]
}

/** The diaries of those present as one, the latest first. */
export function linesOf({ heroes, journal, guild }: Known, filter: Filter, selected: string | null, limit: number): Line[] {
  const won = new Map(guild.log.map((loot) => [entryOf(journal, loot), loot]))
  return heroes
    .filter((hero) => filter !== 'one' || hero.key === selected)
    .flatMap((hero) => told(hero, journal[hero.key]?.entries ?? [], won))
    .filter((line) => filter !== 'wins' || line.won)
    .sort((a, b) => b.entry.at - a.entry.at)
    .slice(0, limit)
}
