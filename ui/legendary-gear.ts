/** Boss treasures and their deterministic draw, independent of ordinary drops. */
import { hash } from './model.ts'

export const LEGENDARY = {
  dawnblade: { slot: 'weapon', attack: 20, luck: 4 },
  starhelm: { slot: 'head', defense: 14, luck: 3 },
  swiftboots: { slot: 'feet', defense: 11, luck: 3 }
} as const
export const LEGENDARY_IDS = Object.keys(LEGENDARY) as (keyof typeof LEGENDARY)[]
export const isLegendary = (id: string): id is keyof typeof LEGENDARY => Object.hasOwn(LEGENDARY, id)
export const legendaryArt = { dawnblade: 'runesword', starhelm: 'runehelm', swiftboots: 'runeboots' } as const

/** Three percent per boss; each treasure has one third of successful draws. */
export function legendaryDrop(seed: string, boss: boolean): keyof typeof LEGENDARY | null {
  if (!boss || hash(`${seed}:legendary`) % 100 >= 3) return null
  return LEGENDARY_IDS[hash(`${seed}:legendary-item`) % LEGENDARY_IDS.length]!
}
