/**
 * The guild's works: what the gold is for once the shop is empty. Gold starts one and finished tasks
 * raise it. Pure rules, below rpg.ts and goals.ts, which ask here for the bonuses.
 */
import type { Guild } from './rpg.ts'

export const WORK_IDS = ['forge', 'library', 'stable', 'garden', 'bell'] as const
export type WorkId = (typeof WORK_IDS)[number]
export const isWork = (id: unknown): id is WorkId => WORK_IDS.includes(id as WorkId)

// Per level: percent of gold, percent of XP, luck beside a pet, potions a day, percent on the daily missions.
export const EFFECTS: Record<WorkId, readonly [number, number, number]> = {
  forge: [5, 10, 15],
  library: [5, 10, 15],
  stable: [3, 6, 10],
  garden: [1, 2, 3],
  bell: [25, 50, 100]
}
export const STAGES = [{ price: 800, wins: 5 }, { price: 2000, wins: 12 }, { price: 5000, wins: 25 }] as const
export const MAX_LEVEL = STAGES.length

export type Building = { id: WorkId; wins: number }
export type Built = { id: WorkId; level: number; at: number }
type Works = Pick<Guild, 'works' | 'building'>

export const levelOf = (guild: Works, id: WorkId) => guild.works?.[id] ?? 0
export const effectAt = (id: WorkId, level: number) => EFFECTS[id][level - 1] ?? 0
export const effectOf = (guild: Works, id: WorkId) => effectAt(id, levelOf(guild, id))
/** What the next level asks for; undefined when there is none. */
export const stageOf = (guild: Works, id: WorkId): (typeof STAGES)[number] | undefined => STAGES[levelOf(guild, id)]

/** One work at a time, so that choosing it matters. */
export function build(guild: Guild, id: WorkId): Guild | null {
  const stage = stageOf(guild, id)
  if (!stage || guild.building || guild.gold < stage.price) return null
  return { ...guild, gold: guild.gold - stage.price, building: { id, wins: 0 } }
}

/** One more finished task for the work under way. */
export function raise(guild: Guild, at: number): Guild {
  if (!guild.building) return guild
  const { building, ...rest } = guild
  const wins = building.wins + 1
  if (wins < (stageOf(guild, building.id)?.wins ?? 0)) return { ...guild, building: { ...building, wins } }
  const level = Math.min(MAX_LEVEL, levelOf(guild, building.id) + 1)
  return {
    ...rest,
    works: { ...guild.works, [building.id]: level },
    built: [...(guild.built ?? []), { id: building.id, level, at }]
  }
}

/** The potions of the day, once each day. */
export function brew(guild: Guild, day: string): Guild {
  const potions = effectOf(guild, 'garden')
  if (!potions || guild.brewed === day) return guild
  return { ...guild, brewed: day, owned: { ...guild.owned, hp: (guild.owned.hp ?? 0) + potions } }
}
