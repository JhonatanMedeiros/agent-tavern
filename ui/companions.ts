/** Companion progression stays with a hero and species when equipment or sessions change. */
import { MIN_TASK_MS } from './model.ts'
import { ITEMS, type Guild, type ItemId } from './rpg.ts'

export const PET_IDS = ['rabbit', 'cat', 'owl', 'fox', 'wolf', 'drake'] as const
export type PetId = (typeof PET_IDS)[number]
export const isPet = (id: ItemId | undefined): id is PetId => !!id && ITEMS[id].slot === 'pet'
export const PET_STEPS = [3, 10] as const
export function companionProgress(guild: Guild, hero: string, id: PetId) {
  const wins = guild.companions?.[hero]?.[id] ?? 0
  const stage = wins >= PET_STEPS[1] ? 3 : wins >= PET_STEPS[0] ? 2 : 1
  return { wins, stage, next: PET_STEPS.find(step => wins < step) ?? null }
}
export const companionStage = (guild: Guild, hero: string) => {
  const id = guild.equipped[hero]?.pet
  return isPet(id) ? companionProgress(guild, hero, id).stage : 1
}
export function advanceCompanion(guild: Guild, hero: string, workedMs: number): Guild {
  const id = guild.equipped[hero]?.pet
  if (!isPet(id) || workedMs < MIN_TASK_MS) return guild
  const wins = companionProgress(guild, hero, id).wins
  if (wins >= PET_STEPS[1]) return guild
  return { ...guild, companions: { ...guild.companions, [hero]: { ...guild.companions?.[hero], [id]: wins + 1 } } }
}
