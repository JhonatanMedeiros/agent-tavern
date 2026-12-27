/** Dressing everyone at once, and the better pieces the smith makes. Pure rules, above rpg.ts. */
import { isLegendary } from './legendary-gear.ts'
import { type Hero, type HeroClass, type Journal, xpOf } from './model.ts'
import { type Guild, type Item, type ItemId, type Slot, ITEMS, ITEM_IDS, equip, recall, spare } from './rpg.ts'
import { levelOf } from './works.ts'

export type Wearer = { key: string; heroClass: HeroClass; xp: number }
export const wearersOf = (heroes: Pick<Hero, 'key' | 'heroClass'>[], journal: Journal): Wearer[] =>
  heroes.map(({ key, heroClass }) => ({ key, heroClass, xp: xpOf(journal[key]) }))

/** The points of a piece added up. Pets have none, and are left for a person to give. */
function worth(id: ItemId): number {
  const { attack = 0, defense = 0, luck = 0, gold = 0 }: Item = ITEMS[id]
  return attack + defense + luck + gold
}
/** More points must not cost the defense or gold the worn piece gave. */
const keeps = (worn: ItemId, id: ItemId) =>
  (['defense', 'gold'] as const).every((stat) => ((ITEMS[id] as Item)[stat] ?? 0) >= ((ITEMS[worn] as Item)[stat] ?? 0))
const BEST_FIRST = ITEM_IDS.filter((id) => worth(id) > 0).sort((a, b) => worth(b) - worth(a))

export const hasPieces = (guild: Guild) => BEST_FIRST.some((id) => guild.owned[id])

/** Pieces that nobody present wears. */
export const idle = (guild: Guild, present: string[]) => BEST_FIRST.reduce((sum, id) => sum + spare(guild, id, present), 0)

/** Gives these heroes the best spare pieces, the most experienced first. Nobody ends up with a worse one. */
export function outfit(guild: Guild, heroes: Wearer[], present: string[]): Guild {
  const order = [...heroes].sort((a, b) => b.xp - a.xp)
  const pieces = BEST_FIRST.filter((id) => guild.owned[id])
  let before
  // Again while someone changed: what one hero leaves may serve another.
  do {
    before = guild
    for (const { key, heroClass } of order) {
      for (const id of pieces) {
        const worn = guild.equipped[key]?.[ITEMS[id].slot as Slot]
        if (!worn || (worth(worn) < worth(id) && keeps(worn, id))) guild = equip(guild, key, id, present, heroClass) ?? guild
      }
    }
  } while (guild !== before)
  return guild
}

/** Equal pieces that make a better one. */
export const MELT = 3
/** What the smith makes, from what, and at which level of the forge. */
export const RECIPES = {
  steelsword: { from: 'sword', level: 1 },
  steelboots: { from: 'boots', level: 1 },
  steelhelm: { from: 'helmet', level: 1 },
  runesword: { from: 'steelsword', level: 2 },
  runeboots: { from: 'steelboots', level: 2 },
  runehelm: { from: 'steelhelm', level: 2 }
} as const satisfies Partial<Record<ItemId, { from: ItemId; level: number }>>
export type ForgedId = keyof typeof RECIPES
export const FORGED_IDS = Object.keys(RECIPES) as ForgedId[]
export const isForged = (id: unknown): id is ForgedId => typeof id === 'string' && Object.hasOwn(RECIPES, id)
export const qualityOf = (id: ItemId) => (isLegendary(id) ? 'legendary' : !isForged(id) ? '' : RECIPES[id].level > 1 ? 'rune' : 'steel')

/** How many of a piece the smith could make right now. */
export const makeable = (guild: Guild, id: ForgedId, present: string[]) =>
  levelOf(guild, 'forge') < RECIPES[id].level ? 0 : Math.floor(spare(guild, RECIPES[id].from, present) / MELT)

/** Three spare and equal pieces become a better one, for good. */
export function smith(guild: Guild, id: ForgedId, present: string[]): Guild | null {
  if (!makeable(guild, id, present)) return null
  const { from } = RECIPES[id]
  const owned = { ...guild.owned, [from]: guild.owned[from]! - MELT, [id]: (guild.owned[id] ?? 0) + 1 }
  return recall({ ...guild, owned }, from, present)
}
