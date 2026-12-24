/** Daily missions and achievements. Pure rules; the worker settles them after each victory. */
import { type Journal, MIN_TASK_MS, level, xpOf } from './model.ts'
import type { Guild, Loot } from './rpg.ts'

export type Tally = { wins: number; bosses: number; dragons: number; earned: number }
export type Daily = { day: string; wins: number; workedMs: number; heroes: string[]; claimed: string[] }

export const MISSIONS = [
  { id: 'wins', target: 5, gold: 60, value: (day: Daily) => day.wins },
  { id: 'minutes', target: 30, gold: 60, value: (day: Daily) => Math.floor(day.workedMs / 60_000) },
  { id: 'heroes', target: 2, gold: 40, value: (day: Daily) => day.heroes.length }
] as const
export type MissionId = (typeof MISSIONS)[number]['id']

type Feats = { tally: Tally; top: number; heroes: number; items: number }

export const ACHIEVEMENTS = [
  { id: 'first', gold: 25, done: (f: Feats) => f.tally.wins >= 1 },
  { id: 'veteran', gold: 100, done: (f: Feats) => f.tally.wins >= 25 },
  { id: 'legend', gold: 300, done: (f: Feats) => f.tally.wins >= 100 },
  { id: 'boss', gold: 50, done: (f: Feats) => f.tally.bosses >= 1 },
  { id: 'dragon', gold: 50, done: (f: Feats) => f.tally.dragons >= 1 },
  { id: 'adept', gold: 80, done: (f: Feats) => f.top >= 4 },
  { id: 'master', gold: 200, done: (f: Feats) => f.top >= 8 },
  { id: 'company', gold: 100, done: (f: Feats) => f.heroes >= 4 },
  { id: 'collector', gold: 100, done: (f: Feats) => f.items >= 5 },
  { id: 'rich', gold: 150, done: (f: Feats) => f.tally.earned >= 1000 }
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

/** Counts one victory. `journal` already includes it. */
export function count(guild: Guild, journal: Journal, loot: Loot, workedMs: number): Guild {
  const before = tally(guild, journal)
  // A quick reply pays gold and XP but moves no mission or achievement.
  const real = workedMs >= MIN_TASK_MS
  const total = {
    wins: before.wins + (guild.tally && real ? 1 : 0),
    bosses: before.bosses + (loot.boss ? 1 : 0),
    dragons: before.dragons + (loot.monster === 'dragon' && real ? 1 : 0),
    earned: before.earned + loot.gold
  }
  const day = today(guild, loot.at)
  const heroes = !real || day.heroes.includes(loot.hero) ? day.heroes : [...day.heroes, loot.hero]
  const past = guild.careers?.[loot.hero] ?? { gold: 0, bosses: 0, dragons: 0, workedMs: 0 }
  const career = {
    gold: past.gold + loot.gold,
    bosses: past.bosses + (loot.boss ? 1 : 0),
    dragons: past.dragons + (loot.monster === 'dragon' ? 1 : 0),
    workedMs: past.workedMs + workedMs
  }
  const careers = { ...guild.careers, [loot.hero]: career }
  return { ...guild, careers, tally: total, daily: { ...day, wins: day.wins + (real ? 1 : 0), workedMs: day.workedMs + workedMs, heroes } }
}

/** Pays, once each, the missions and achievements that are now met. */
export function settle(guild: Guild, journal: Journal, now: number): Guild {
  const day = today(guild, now)
  const total = tally(guild, journal)
  const feats: Feats = {
    tally: total,
    top: Math.max(1, ...Object.values(journal).map((hero) => level(xpOf(hero)).level)),
    heroes: Object.values(journal).filter((hero) => hero.quests > 0).length,
    items: Object.values(guild.owned).filter((copies) => copies! > 0).length
  }
  const missions = MISSIONS.filter((one) => !day.claimed.includes(one.id) && one.value(day) >= one.target)
  const have = guild.done ?? []
  const feats_ = ACHIEVEMENTS.filter((one) => !have.includes(one.id) && one.done(feats))
  const gold = [...missions, ...feats_].reduce((sum, one) => sum + one.gold, 0)
  if (!gold) return guild
  return {
    ...guild,
    gold: guild.gold + gold,
    tally: total,
    daily: { ...day, claimed: [...day.claimed, ...missions.map((one) => one.id)] },
    done: [...have, ...feats_.map((one) => one.id)]
  }
}
