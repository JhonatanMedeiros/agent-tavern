/** Daily missions and achievements. Pure rules; the worker settles them after each victory. */
import { type Journal, MIN_TASK_MS, level, xpOf } from './model.ts'
import { type Best, type Guild, type ItemId, type Loot, ITEMS } from './rpg.ts'
import { effectOf } from './works.ts'

export type Tally = { wins: number; bosses: number; dragons: number; earned: number }
export type Daily = { day: string; wins: number; workedMs: number; heroes: string[]; claimed: string[] }

export const MISSIONS = [
  { id: 'wins', target: 5, gold: 60, value: (day: Daily) => day.wins },
  { id: 'minutes', target: 30, gold: 60, value: (day: Daily) => Math.floor(day.workedMs / 60_000) },
  { id: 'heroes', target: 2, gold: 40, value: (day: Daily) => day.heroes.length }
] as const
/** What a daily mission pays, with the help of the bell tower. */
export const missionGold = (guild: Guild, gold: number) => Math.round((gold * (100 + effectOf(guild, 'bell'))) / 100)
export type MissionId = (typeof MISSIONS)[number]['id']

type Feats = { tally: Tally; top: number; heroes: number; items: number }

export const ACHIEVEMENTS = [
  { id: 'first', gold: 25, target: 1, value: (f: Feats) => f.tally.wins },
  { id: 'veteran', gold: 100, target: 25, value: (f: Feats) => f.tally.wins },
  { id: 'legend', gold: 300, target: 100, value: (f: Feats) => f.tally.wins },
  { id: 'boss', gold: 50, target: 1, value: (f: Feats) => f.tally.bosses },
  { id: 'dragon', gold: 50, target: 1, value: (f: Feats) => f.tally.dragons },
  { id: 'adept', gold: 80, target: 4, start: 1, value: (f: Feats) => f.top },
  { id: 'master', gold: 200, target: 8, start: 1, value: (f: Feats) => f.top },
  { id: 'company', gold: 100, target: 4, value: (f: Feats) => f.heroes },
  { id: 'collector', gold: 100, target: 5, value: (f: Feats) => f.items },
  { id: 'rich', gold: 150, target: 1000, value: (f: Feats) => f.tally.earned }
] as const
export type AchievementId = (typeof ACHIEVEMENTS)[number]['id']

export function dayOf(at: number): string {
  const date = new Date(at)
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

export function today(guild: Guild, now: number): Daily {
  const day = dayOf(now)
  return guild.daily?.day === day ? guild.daily : { day, wins: 0, workedMs: 0, heroes: [], claimed: [] }
}

/** A guild from before the tally starts from the quests its heroes already finished. */
export function tally(guild: Guild, journal: Journal): Tally {
  if (guild.tally) return guild.tally
  const wins = Object.values(journal).reduce((sum, hero) => sum + hero.quests, 0)
  return { wins, bosses: 0, dragons: 0, earned: 0 }
}

/** A boss before anything else, then the longest. */
export const greater = (best: Best, one: Best) =>
  (Number(!!one.boss) - Number(!!best.boss) || (one.workedMs ?? 0) - (best.workedMs ?? 0)) > 0 ? one : best

/** The greatest fight of a hero. Careers from before it was kept have only what the log remembers. */
export function bestOf(guild: Guild, hero: string): Best | undefined {
  const kept = guild.careers?.[hero]?.best
  const fights: Best[] = [...(kept ? [kept] : []), ...guild.log.filter((loot) => loot.hero === hero)]
  return fights.length ? fights.reduce(greater) : undefined
}

/** Counts one victory. `journal` already includes it. */
export function count(guild: Guild, journal: Journal, loot: Loot, workedMs: number): Guild {
  const before = tally(guild, journal)
  // A quick reply pays gold and XP but moves no mission or achievement.
  const real = workedMs >= MIN_TASK_MS
  // A boss or a raid is against the lord of the region, whatever monster was drawn for the task.
  const dragon = loot.monster === 'dragon' && !loot.boss && !loot.raid
  const total = {
    wins: before.wins + (guild.tally && real ? 1 : 0),
    bosses: before.bosses + (loot.boss ? 1 : 0),
    dragons: before.dragons + (dragon && real ? 1 : 0),
    earned: before.earned + loot.gold
  }
  const day = today(guild, loot.at)
  const heroes = !real || day.heroes.includes(loot.hero) ? day.heroes : [...day.heroes, loot.hero]
  const past = guild.careers?.[loot.hero] ?? { gold: 0, bosses: 0, dragons: 0, workedMs: 0 }
  const title = journal[loot.hero]?.entries.at(-1)?.quest
  const won: Best = { ...loot, workedMs, ...(title && { quest: title }) }
  // The log has this very fight already: the one with its title goes first, and a tie keeps it.
  const { at, monster, region, boss, raid, quest, workedMs: lasted } = greater(won, bestOf(guild, loot.hero) ?? won)
  const career = {
    gold: past.gold + loot.gold,
    bosses: past.bosses + (loot.boss ? 1 : 0),
    dragons: past.dragons + (dragon ? 1 : 0),
    workedMs: past.workedMs + workedMs,
    best: {
      at, monster, workedMs: lasted ?? 0,
      ...(region && { region }), ...(boss && { boss }), ...(raid && { raid }), ...(quest && { quest })
    }
  }
  const careers = { ...guild.careers, [loot.hero]: career }
  return { ...guild, careers, tally: total, daily: { ...day, wins: day.wins + (real ? 1 : 0), workedMs: day.workedMs + workedMs, heroes } }
}

export function featsOf(guild: Guild, journal: Journal): Feats {
  return {
    tally: tally(guild, journal),
    top: Math.max(1, ...Object.values(journal).map((hero) => level(xpOf(hero)).level)),
    heroes: Object.values(journal).filter((hero) => hero.quests > 0).length,
    items: Object.entries(guild.owned).filter(([id, copies]) => copies! > 0 && ITEMS[id as ItemId]?.slot !== 'pet').length
  }
}

/** Pays, once each, the missions and achievements that are now met. */
export function settle(guild: Guild, journal: Journal, now: number): Guild {
  const day = today(guild, now)
  const feats = featsOf(guild, journal)
  const missions = MISSIONS.filter((one) => !day.claimed.includes(one.id) && one.value(day) >= one.target)
  const have = guild.done ?? []
  const feats_ = ACHIEVEMENTS.filter((one) => !have.includes(one.id) && one.value(feats) >= one.target)
  const gold = missions.reduce((sum, one) => sum + missionGold(guild, one.gold), 0) + feats_.reduce((sum, one) => sum + one.gold, 0)
  if (!gold) return guild
  return {
    ...guild,
    gold: guild.gold + gold,
    tally: feats.tally,
    daily: { ...day, claimed: [...day.claimed, ...missions.map((one) => one.id)] },
    done: [...have, ...feats_.map((one) => one.id)]
  }
}
