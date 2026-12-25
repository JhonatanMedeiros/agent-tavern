/** What a hero wears to be seen in: finer clothes at some levels. They change no number. Pure rules. */
import { level } from './model.ts'

/** What everyone starts in, then trimmed in silver, then in gold. */
export type Garb = 1 | 2 | 3
export const GARBS: readonly Garb[] = [1, 2, 3]
/** The level that earns each. The last two are those of the silver and gold frames of the legends. */
export const GARB_LEVELS: Record<Garb, number> = { 1: 1, 2: 5, 3: 10 }

/** The finest garb that this much XP has earned. */
export function finest(xp: number): Garb {
  const now = level(xp).level
  return now >= GARB_LEVELS[3] ? 3 : now >= GARB_LEVELS[2] ? 2 : 1
}

/** What a hero has on: the one picked by hand, else the finest it has earned. */
export function garbOf(hero: { garb?: Garb }, xp: number): Garb {
  const best = finest(xp)
  return hero.garb && hero.garb < best ? hero.garb : best
}

/** Puts on a garb already earned. The finest leaves nothing to remember, so the next one comes by itself. */
export function putOn<T extends { garb?: Garb }>(hero: T, garb: Garb, xp: number): T | null {
  const best = finest(xp)
  if (!GARBS.includes(garb) || garb > best) return null
  const { garb: _, ...bare } = hero
  return { ...bare, ...(garb < best && { garb }) } as T
}
