import { specializationBonus, type Specialization } from './specialization.ts'
/** Gold, items and monsters. Pure rules, like model.ts, which it builds on. */
import { LEGENDARY, legendaryDrop } from './legendary-gear.ts'
import type { Edition, Week } from './chronicle.ts'
import type { AchievementId, Daily, Tally } from './goals.ts'
import { type HeroClass, FULL_TASK_MS, MIN_TASK_MS, effort, hash } from './model.ts'
import type { RegionId } from './world.ts'
import { type Bonus, TIERS } from './skills.ts'
import { type Building, type Built, type WorkId, effectOf } from './works.ts'

export const SLOTS = ['head', 'body', 'weapon', 'feet', 'ring', 'book', 'pet'] as const
export type Slot = (typeof SLOTS)[number]

export type Item = {
  slot: Slot | 'potion'
  /** Left out of what the shop does not sell. */
  price?: number
  attack?: number
  defense?: number
  luck?: number
  gold?: number
  only?: HeroClass
}

export const ITEMS = {
  sword: { slot: 'weapon', price: 120, attack: 6 },
  bow: { slot: 'weapon', price: 350, attack: 9 },
  hammer: { slot: 'weapon', price: 600, attack: 11 },
  staff: { slot: 'weapon', price: 1000, attack: 14 },
  boots: { slot: 'feet', price: 90, defense: 3 },
  helmet: { slot: 'head', price: 150, defense: 4 },
  armor: { slot: 'body', price: 220, defense: 6 },
  ring: { slot: 'ring', price: 250, luck: 5 },
  book: { slot: 'book', price: 300, gold: 10 },
  // Made by the smith from three equal pieces, see gear.ts.
  steelsword: { slot: 'weapon', attack: 10 },
  steelboots: { slot: 'feet', defense: 5 },
  steelhelm: { slot: 'head', defense: 7 },
  runesword: { slot: 'weapon', attack: 15 },
  runeboots: { slot: 'feet', defense: 8 },
  runehelm: { slot: 'head', defense: 11 },
  ...LEGENDARY,
  hp: { slot: 'potion', price: 40 },
  // Relics: one per class, the best each can carry.
  archstaff: { slot: 'weapon', price: 2500, attack: 18, only: 'mage' },
  anvil: { slot: 'weapon', price: 2500, attack: 14, defense: 6, only: 'smith' },
  windbow: { slot: 'weapon', price: 2500, attack: 16, luck: 5, only: 'ranger' },
  oathblade: { slot: 'weapon', price: 2500, attack: 15, defense: 5, only: 'knight' },
  psalter: { slot: 'book', price: 2500, defense: 8, gold: 20, only: 'healer' },
  signet: { slot: 'ring', price: 2500, attack: 6, luck: 15, only: 'rogue' },
  // Companions: they follow whoever has them, and bring luck once the guild has a stable.
  rabbit: { slot: 'pet', price: 400 },
  cat: { slot: 'pet', price: 500 },
  owl: { slot: 'pet', price: 600 },
  fox: { slot: 'pet', price: 800 },
  wolf: { slot: 'pet', price: 1000 },
  drake: { slot: 'pet', price: 3000 }
} satisfies Record<string, Item>

export type ItemId = keyof typeof ITEMS
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[]
export const isItem = (id: unknown): id is ItemId => typeof id === 'string' && Object.hasOwn(ITEMS, id)

// Things for the tavern itself: bought once, shown from then on, no effect on fights.
export const DECOR = { rug: 200, plant: 150, trophy: 500, suit: 800, aquarium: 1200, dog: 1500 }
export type DecorId = keyof typeof DECOR
export const DECOR_IDS = Object.keys(DECOR) as DecorId[]
export const isDecor = (id: unknown): id is DecorId => typeof id === 'string' && Object.hasOwn(DECOR, id)

export const MONSTERS = { slime: 20, goblin: 25, golem: 35, dragon: 60 }
export type MonsterId = keyof typeof MONSTERS
// Repeats are the odds: a dragon is rare.
const ODDS: MonsterId[] = ['slime', 'slime', 'slime', 'goblin', 'goblin', 'goblin', 'golem', 'golem', 'dragon']
const DROPS: ItemId[] = ['hp', 'hp', 'hp', 'boots', 'sword', 'helmet']
const DROP_PERCENT = 20
const POTION_PERCENT = 50
// Enough for a night's work, which the innkeeper tells in the morning.
const MAX_LOG = 60
// A task this long faces a boss: double gold and a sure item.
export const BOSS_MS = 20 * 60_000

export type Best = Pick<Loot, 'at' | 'monster' | 'region' | 'boss' | 'raid' | 'workedMs'> & { quest?: string }
/** `best` is the greatest fight; it outlasts the log. */
export type Career = { gold: number; bosses: number; dragons: number; workedMs: number; best?: Best }
export type Gear = Partial<Record<Slot, ItemId>>
export type Loot = {
  at: number
  hero: string
  monster: MonsterId
  gold: number
  item: ItemId | null
  potion: boolean
  boss?: boolean
  region?: RegionId
  /** Won beside the clan, against the lord of the region. Pays like any other fight. */
  raid?: boolean
  workedMs?: number
}
export const facesLord = (loot: Pick<Loot, 'boss' | 'raid'>) => !!(loot.boss || loot.raid)
export type Guild = {
  event?: import('./events.ts').TavernEvent
  name?: string
  emblem?: import('./emblem.ts').Emblem
  gold: number
  nicknames?: Record<string, string>
  specializations?: Record<string, Specialization>
  owned: Partial<Record<ItemId, number>>
  equipped: { [heroKey: string]: Gear }
  /** Eligible tasks completed alongside each companion. */
  companions?: Record<string, Partial<Record<import('./companions.ts').PetId, number>>>
  /** Whoever arrives is given the best spare pieces. */
  auto?: boolean
  log: Loot[]
  sound?: boolean
  tally?: Tally
  daily?: Daily
  done?: AchievementId[]
  careers?: { [heroKey: string]: Career }
  /** Number of prestige milestones already paid to each lasting hero. */
  prestige?: Record<string, number>
  decor?: DecorId[]
  /** The level of each building in the yard, the work under way, and those finished. */
  works?: Partial<Record<WorkId, number>>
  building?: Building
  built?: Built[]
  /** The last day the garden gave its potions. */
  brewed?: string
  /** The week under way, the last chronicles, and the number of the last one read. */
  week?: Week
  editions?: Edition[]
  read?: number
}

export const newGuild = (): Guild => ({ gold: 100, owned: {}, equipped: {}, log: [] })

export const monsterFor = (seed: string): MonsterId => ODDS[hash(seed) % ODDS.length]!

export const wornBy = (guild: Guild, hero: string) => Object.values(guild.equipped[hero] ?? {}).map((id) => ITEMS[id] as Bonus)

/** What these pieces add to each task of who wears them, in percent: attack brings gold, defense XP. */
export function gainsOf(pieces: Bonus[]) {
  const gains = { gold: 0, xp: 0 }
  for (const { attack = 0, defense = 0, gold = 0 } of pieces) {
    gains.gold += attack + gold
    gains.xp += defense
  }
  return gains
}

export function stats(guild: Guild, hero: string, heroLevel: number) {
  const worn = wornBy(guild, hero)
  const total = { attack: 5 + heroLevel * 2, defense: 2 + heroLevel, luck: 0, gold: gainsOf(worn).gold }
  const path = specializationBonus(guild.specializations?.[hero])
  total.attack += path.attack
  total.defense += path.defense
  const learned = TIERS.filter((tier) => heroLevel >= tier.level).map((tier) => tier.bonus)
  for (const item of [...worn, ...learned]) {
    total.attack += item.attack ?? 0
    total.defense += item.defense ?? 0
    total.luck += item.luck ?? 0
  }
  for (const skill of learned) total.gold += skill.gold ?? 0
  if (guild.equipped[hero]?.pet) total.luck += effectOf(guild, 'stable')
  return total
}

/** How the fight looks after so long. Only finishing the task ends it, so neither side drops to zero. */
export function fight(elapsedMs: number, power: { attack: number; defense: number }) {
  const minutes = Math.max(0, elapsedMs) / 60_000
  return {
    monster: Math.max(8, Math.round(100 * Math.exp((-minutes * power.attack) / 150))),
    hero: Math.max(25, Math.round(100 - (minutes * 60) / (10 + power.defense)))
  }
}

export function reward(guild: Guild, hero: string, seed: string, at: number, heroLevel = 1, workedMs = FULL_TASK_MS, region?: RegionId, raid = false): Guild {
  const boss = workedMs >= BOSS_MS
  const power = stats(guild, hero, heroLevel)
  const monster = monsterFor(seed)
  // A potion is not spent on a quick reply, which pays too little to be worth it.
  const potion = workedMs >= MIN_TASK_MS && (guild.owned.hp ?? 0) > 0
  const percent = 100 + power.gold + effectOf(guild, 'forge') + (potion ? POTION_PERCENT : 0)
  const share = effort(workedMs)
  const gold = Math.round((MONSTERS[monster] * percent * share * (boss ? 2 : 1)) / 100)
  const lucky = boss || hash(`${seed}:drop`) % 100 < (DROP_PERCENT + power.luck * 2) * Math.min(1, share)
  const item = legendaryDrop(seed, boss) ?? (lucky ? DROPS[hash(`${seed}:item`) % DROPS.length]! : null)
  const owned = { ...guild.owned }
  if (potion) owned.hp = owned.hp! - 1
  if (item) owned[item] = (owned[item] ?? 0) + 1
  const log = [...guild.log, { at, hero, monster, gold, item, potion, boss, region, workedMs, ...(raid && { raid }) }].slice(-MAX_LOG)
  return { ...guild, gold: guild.gold + gold, owned, log }
}

export function buy(guild: Guild, id: ItemId): Guild | null {
  const { price }: Item = ITEMS[id]
  if (price === undefined || guild.gold < price) return null
  return { ...guild, gold: guild.gold - price, owned: { ...guild.owned, [id]: (guild.owned[id] ?? 0) + 1 } }
}

export function furnish(guild: Guild, id: DecorId): Guild | null {
  if (guild.gold < DECOR[id] || guild.decor?.includes(id)) return null
  return { ...guild, gold: guild.gold - DECOR[id], decor: [...(guild.decor ?? []), id] }
}

/** Copies in the backpack: those not worn by any hero still around. */
export function spare(guild: Guild, id: ItemId, present: string[]): number {
  const worn = present.filter((key) => Object.values(guild.equipped[key] ?? {}).includes(id)).length
  return (guild.owned[id] ?? 0) - worn
}

export function equip(guild: Guild, hero: string, id: ItemId, present: string[], heroClass?: HeroClass): Guild | null {
  const { slot, only }: Item = ITEMS[id]
  if ((only && only !== heroClass) || slot === 'potion' || !present.includes(hero) || spare(guild, id, present) < 1) return null
  // Gear of heroes who left goes back to the backpack.
  return recall({ ...guild, equipped: { ...guild.equipped, [hero]: { ...guild.equipped[hero], [slot]: id } } }, id, present)
}

/** Heroes keep their gear while away, unless there are not enough copies left for them. */
export function recall(guild: Guild, id: ItemId, present: string[]): Guild {
  const wearers = Object.keys(guild.equipped).filter((key) => Object.values(guild.equipped[key]!).includes(id))
  const short = wearers.length - (guild.owned[id] ?? 0)
  if (short <= 0) return guild
  const equipped = { ...guild.equipped }
  for (const key of wearers.filter((key) => !present.includes(key)).slice(0, short)) {
    equipped[key] = Object.fromEntries(Object.entries(equipped[key]!).filter(([, worn]) => worn !== id))
  }
  return { ...guild, equipped }
}

/** A relic of another class goes back to the backpack when a hero changes class. */
export function reclass(guild: Guild, hero: string, heroClass: HeroClass): Guild {
  const worn = guild.equipped[hero]
  if (!worn) return guild
  const gear = Object.fromEntries(
    Object.entries(worn).filter(([, id]) => {
      const { only }: Item = ITEMS[id]
      return !only || only === heroClass
    })
  )
  return { ...guild, equipped: { ...guild.equipped, [hero]: gear } }
}

export function unequip(guild: Guild, hero: string, slot: Slot): Guild | null {
  if (!guild.equipped[hero]?.[slot]) return null
  const gear = { ...guild.equipped[hero] }
  delete gear[slot]
  return { ...guild, equipped: { ...guild.equipped, [hero]: gear } }
}
