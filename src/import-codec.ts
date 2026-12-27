import { PET_IDS, PET_STEPS } from '../ui/companions.ts'
/** Validation for untrusted portable saves. The input is never merged into application objects. */
import { validDungeons } from '../ui/dungeon.ts'
import { SPECIALIZATIONS } from '../ui/specialization.ts'
import { EVENT_DURATION, EVENT_KINDS } from '../ui/events.ts'
import { validActivityLedger } from '../ui/activity.ts'
import type { Save } from './store.ts'
import { CLASSES } from '../ui/model.ts'
import { ITEM_IDS, DECOR_IDS, SLOTS } from '../ui/rpg.ts'
import { WORK_IDS } from '../ui/works.ts'
import { PRESTIGE } from '../ui/prestige.ts'

const CHUNK = 32 * 1024
export const IMPORT_CHUNK = CHUNK
export const IMPORT_MAX = 256 * 1024
const obj = (x: any): x is Record<string, any> => x !== null && typeof x === 'object' && !Array.isArray(x)
type Check = (x: any) => boolean
const str: Check = x => typeof x === 'string'
const num: Check = x => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= Number.MAX_SAFE_INTEGER
const bool: Check = x => typeof x === 'boolean'
const one = (values: readonly (string | number)[]): Check => x => values.includes(x)
const maybe = (c: Check): Check => x => x === undefined || c(x)
const nullable = (c: Check): Check => x => x === null || c(x)
const array = (c: Check): Check => x => Array.isArray(x) && x.every(c)
const map = (c: Check): Check => x => obj(x) && Object.values(x).every(c)
const shape = (required: Record<string, Check>, optional: Record<string, Check> = {}): Check => x => obj(x) && Object.entries(required).every(([k, c]) => Object.hasOwn(x, k) && c(x[k])) && Object.entries(optional).every(([k, c]) => maybe(c)(x[k])) && Object.keys(x).every(k => Object.hasOwn(required, k) || Object.hasOwn(optional, k))
const ids = (values: readonly string[]): Check => x => obj(x) && Object.keys(x).every(k => values.includes(k))
const strArray = array(str)
const heroClass = one(CLASSES)
const garb = one([1, 2, 3])
const monster = one(['slime', 'goblin', 'golem', 'dragon'])
const region = one(['forest', 'mine', 'tower', 'ruins', 'swamp'])
const work = one(WORK_IDS)
const entry = shape({ id: str, at: num, mood: one(['adventure', 'help', 'rest']), quest: nullable(str) }, { session: nullable(str) })
const quest = shape({ id: str, session: str, startedAt: num, worked: num, since: nullable(num), seenAt: num })
const journal = map(shape({ entries: array(entry), quests: num, seen: num }, { xp: num, open: nullable(quest) }))
const bestRequired = { at: num, monster }
const bestOptional = { region, boss: bool, raid: bool, workedMs: num, quest: str }
const best = shape(bestRequired, bestOptional)
const career = shape({ gold: num, bosses: num, dragons: num, workedMs: num }, { best })
const loot = shape({ at: num, hero: str, monster, gold: num, item: nullable(one(ITEM_IDS)), potion: bool }, { boss: bool, region, raid: bool, workedMs: num })
const building = shape({ id: work, wins: num })
const built = shape({ id: work, level: num, at: num })
const doerRequired = { name: str, heroClass, wins: num, workedMs: num, xp: num, levels: num }
const doer = shape(doerRequired)
const fight = shape({ ...bestRequired, name: str, heroClass }, bestOptional)
const totals = { start: num, wins: num, workedMs: num, gold: num, days: array(num) }
const totalsOpt = { from: num, best: fight }
const face = { name: str, heroClass, at: num }
const crowd = shape({ count: num, names: strArray })
const week = shape({ ...totals, told: num, heroes: map(doer) }, totalsOpt)
const edition = shape({ ...totals, n: num, legends: array(shape({ ...face, quests: num, xp: num }, { garb, clan: str })), graduates: array(shape(face, { garb, mentor: str })), works: array(built), arrived: crowd, left: crowd }, { ...totalsOpt, hero: shape({ ...doerRequired, key: str }, { garb }) })
const gear: Check = x => ids(SLOTS)(x) && Object.values(x).every(one(ITEM_IDS))
const owned: Check = x => ids(ITEM_IDS)(x) && Object.values(x).every(num)
const works: Check = x => ids(WORK_IDS)(x) && Object.values(x).every(num)
const emblem = shape({ symbol: one(['⚔', '★', '✦', '♜']), color: one(['#572c30', '#173d50', '#24452d', '#48345c']) })
const guild = shape({ gold: num, owned, equipped: map(gear), log: array(loot) }, {
  specializations: map(one(SPECIALIZATIONS)),
  companions: map(x => ids(PET_IDS)(x) && Object.values(x).every(n => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= PET_STEPS[1])),
  auto: bool, sound: bool, tally: shape({ wins: num, bosses: num, dragons: num, earned: num }),
  daily: shape({ day: str, wins: num, workedMs: num, heroes: strArray, claimed: strArray }), done: strArray,
  careers: map(career), prestige: map(x => Number.isInteger(x) && x >= 1 && x <= PRESTIGE.length), decor: array(one(DECOR_IDS)), works, building, built: array(built), brewed: str,
  event: x => shape({ next: num }, { active: shape({ kind: one(EVENT_KINDS), start: num, success: bool }), result: one(['won', 'lost', 'skipped']) })(x) && (!x.active || (x.next === x.active.start + EVENT_DURATION && x.result === undefined)),
  week, editions: array(edition), read: num, name: str, nicknames: map(str), emblem
})
const trail = shape({}, { place: str, clan: str, clanId: str, host: str, since: num, left: num, ended: num, asleep: num, back: shape({ at: num, left: num }), mentor: str, graduated: num, chosen: bool })
const roster = shape({ heroes: map(shape({ name: str, heroClass }, { garb })), sessions: map(str) }, { trails: map(trail) })
const activityRow = shape({ day: str, heroKey: str, projectKey: str, projectName: str, completed: num, workedMs: num, waitedMs: num, pending: num })
const activity = shape({ rows: array(activityRow), completions: array(shape({ day: str, heroKey: str, id: str })), pending: array(shape({ day: str, heroKey: str, projectKey: str, at: num })) })
const saveCheck = shape({ journal, guild, roster }, { activity, dungeons: validDungeons })
function safeKeys(value: unknown): boolean {
  if (!value || typeof value !== 'object') return true
  return Object.entries(value).every(([key, child]) => !['__proto__', 'prototype', 'constructor'].includes(key) && safeKeys(child))
}
export function decodeImport(text: string): Save | null {
  if (new TextEncoder().encode(text).length > IMPORT_MAX) return null
  try {
    const value: unknown = JSON.parse(text)
    if (!safeKeys(value) || !obj(value) || value.format !== 'agent-tavern' || value.version !== 1 || Object.keys(value).some(k => !['format', 'version', 'save'].includes(k)) || !saveCheck(value.save) || (value.save.activity !== undefined && !validActivityLedger(value.save.activity)) || new TextEncoder().encode(JSON.stringify(value.save)).length > 220 * 1024) return null
    return value.save as Save
  } catch { return null }
}
