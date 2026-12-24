/** Where each workspace sits on the island. Pure rules, like model.ts. */
import { type Journal, hash, level, xpOf } from './model.ts'

// x and y are percentages of assets/worldmap.webp; unlock is the hero level that opens the road.
export const REGIONS = [
  { id: 'forest', x: 21, y: 66, unlock: 1 },
  { id: 'mine', x: 29, y: 33, unlock: 1 },
  { id: 'tower', x: 68, y: 30, unlock: 1 },
  { id: 'ruins', x: 82, y: 54, unlock: 5 },
  { id: 'swamp', x: 67, y: 79, unlock: 10 }
] as const

export type Region = (typeof REGIONS)[number]
export type RegionId = Region['id']
export const TAVERN = { x: 49, y: 56 }

/** The forest has the first drawings; every other region has its own breed. */
export const monsterArt = (region: RegionId, monster: string) =>
  `../assets/monster-${region === 'forest' ? '' : `${region}-`}${monster}.webp`

export const guildLevel = (journal: Journal) =>
  Math.max(1, ...Object.values(journal).map((hero) => level(xpOf(hero)).level))

/** Each workspace keeps its preferred region; a taken one moves on, and they share once all are taken. */
export function assign(workspaceIds: string[], top: number): Map<string, RegionId> {
  const open = REGIONS.filter((region) => top >= region.unlock)
  const taken = new Set<number>()
  const result = new Map<string, RegionId>()
  for (const id of [...new Set(workspaceIds)].sort()) {
    if (taken.size === open.length) taken.clear()
    let i = hash(id) % open.length
    while (taken.has(i)) i = (i + 1) % open.length
    taken.add(i)
    result.set(id, open[i]!.id)
  }
  return result
}
