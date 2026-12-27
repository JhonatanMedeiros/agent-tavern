/** Cooperative encounters use completed task identities, never task contents. */
import { type Hero, type Journal, openQuest } from './model.ts'
import { clanOf, clansOf } from './clans.ts'

export const DUNGEON_GOAL = 5
export const DUNGEON_GOLD = 10
export const DUNGEON_DAYS = 7
export const DUNGEON_BYTES = 48 * 1024
const DAY = 86_400_000
const MAX_DUNGEONS = 40
const MAX_MEMBERS = 200

type Assignment = { hero: string; seed: string }
// The optional fields admit saves made by the first version of this feature.
export type Dungeon = { clan: string; members: string[]; contributions: number; defeated: boolean; receipts: string[]; day?: number; tasks?: Assignment[] }
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length
const taskOf = (journal: Journal, key: string, now: number) => {
  const quest = openQuest(journal[key], now)
  return quest ? `${key}:${quest.id}` : null
}

/** A task stays with the encounter it joined, even if its hero changes project.
 * Departed participants keep a share while the encounter is retained. */
export function advanceDungeons(previous: Dungeon[], heroes: Hero[], journal: Journal, finished: { key: string; seed: string }[], now = Date.now(), earlier: Journal = journal) {
  const day = Math.floor(now / DAY)
  const active = clansOf(heroes, journal).filter(c => c.raid)
  const working = new Set(heroes.filter(h => h.state === 'working').map(h => clanOf(h).id))
  let dungeons = previous.map(d => ({ ...d, day: Math.min(d.day ?? day, day), members: d.members.slice(0, MAX_MEMBERS), receipts: [...d.receipts], tasks: (d.tasks ?? []).filter(t => d.members.slice(0, MAX_MEMBERS).includes(t.hero)) }))
  // Defeated encounters have already paid; old inactive encounters eventually leave room for others.
  for (const dungeon of dungeons) if (working.has(dungeon.clan)) dungeon.day = day
  dungeons = dungeons.filter(d => d.defeated ? working.has(d.clan) : working.has(d.clan) || day - d.day < DUNGEON_DAYS)
  let used = new Set(dungeons.flatMap(d => [...d.receipts, ...d.tasks.map(t => t.seed)]))
  // Upgrade old in-progress encounters only when the observed hero is still in that project.
  for (const old of previous.filter(d => d.tasks === undefined)) {
    const dungeon = dungeons.find(d => d.clan === old.clan && !d.defeated)
    if (!dungeon) continue
    for (const hero of heroes) {
      if (clanOf(hero).id !== dungeon.clan || !dungeon.members.includes(hero.key)) continue
      const seed = taskOf(earlier, hero.key, now)
      if (seed && !used.has(seed)) { dungeon.tasks.push({ hero: hero.key, seed }); used.add(seed) }
    }
  }
  const paid: string[] = []
  for (const quest of finished) {
    const dungeon = dungeons.find(d => !d.defeated && d.tasks.some(t => t.hero === quest.key && t.seed === quest.seed))
    if (!dungeon) continue
    dungeon.tasks = dungeon.tasks.filter(t => t.seed !== quest.seed)
    dungeon.receipts.push(quest.seed)
    dungeon.contributions++
    dungeon.day = day
    if (dungeon.contributions === DUNGEON_GOAL) {
      dungeon.defeated = true
      dungeon.tasks = []
      paid.push(...dungeon.members)
    }
  }
  // A replaced session can abandon its old task without reporting a completion.
  // Drop that assignment only when the same lasting hero is observed again.
  for (const hero of heroes) {
    const current = taskOf(journal, hero.key, now)
    for (const dungeon of dungeons) dungeon.tasks = dungeon.tasks.filter(t => t.hero !== hero.key || t.seed === current)
  }
  used = new Set(dungeons.flatMap(d => [...d.receipts, ...d.tasks.map(t => t.seed)]))
  for (const clan of active) {
    let dungeon = dungeons.find(d => d.clan === clan.id)
    if (!dungeon) {
      dungeon = { clan: clan.id, members: [], contributions: 0, defeated: false, receipts: [], day, tasks: [] }
      dungeons.push(dungeon)
    }
    dungeon.day = day
    if (dungeon.defeated) continue
    for (const hero of clan.members) {
      if (hero.state !== 'working') continue
      if (!dungeon.members.includes(hero.key) && dungeon.members.length < MAX_MEMBERS) dungeon.members.push(hero.key)
      if (!dungeon.members.includes(hero.key)) continue
      const seed = taskOf(journal, hero.key, now)
      if (seed && !used.has(seed)) { dungeon.tasks.push({ hero: hero.key, seed }); used.add(seed) }
    }
  }
  dungeons = dungeons.filter(d => d.members.length > 0)
  // Prefer active encounters; a hard byte limit also covers unusually long host identifiers.
  while (dungeons.length > MAX_DUNGEONS || bytes(dungeons) > DUNGEON_BYTES) {
    let oldest = 0
    for (let i = 1; i < dungeons.length; i++) {
      const a = dungeons[i]!, b = dungeons[oldest]!
      if (Number(working.has(a.clan)) < Number(working.has(b.clan)) || (working.has(a.clan) === working.has(b.clan) && a.day < b.day)) oldest = i
    }
    dungeons.splice(oldest, 1)
  }
  return { dungeons, paid }
}

/** The encounter this very task counts for; a cleared one has no tasks left. */
export const dungeonOf = (dungeons: Dungeon[], key: string, seed: string) => dungeons.find(d => d.tasks?.some(t => t.hero === key && t.seed === seed))

export const clearedOf = (dungeons: Dungeon[], hero: Hero) => dungeons.find(d => d.defeated && d.clan === clanOf(hero).id && d.members.includes(hero.key))

export function validDungeons(value: unknown): value is Dungeon[] {
  if (!Array.isArray(value) || value.length > MAX_DUNGEONS || bytes(value) > DUNGEON_BYTES) return false
  const clans = new Set<string>(), used = new Set<string>()
  return value.every(d => {
    if (!d || typeof d !== 'object' || Array.isArray(d) || Object.keys(d).some(k => !['clan', 'members', 'contributions', 'defeated', 'receipts', 'day', 'tasks'].includes(k)) || typeof d.clan !== 'string' || !d.clan || clans.has(d.clan) || !Array.isArray(d.members) || !d.members.length || d.members.length > MAX_MEMBERS || new Set(d.members).size !== d.members.length || !d.members.every((key: unknown) => typeof key === 'string' && !!key) || !Array.isArray(d.receipts) || d.receipts.length !== d.contributions || !Number.isInteger(d.contributions) || d.contributions < 0 || d.contributions > DUNGEON_GOAL || typeof d.defeated !== 'boolean' || d.defeated !== (d.contributions === DUNGEON_GOAL)) return false
    if ((d.day === undefined) !== (d.tasks === undefined) || (d.day !== undefined && (!Number.isSafeInteger(d.day) || d.day < 0)) || (d.tasks !== undefined && (!Array.isArray(d.tasks) || d.tasks.length > d.members.length || (d.defeated && d.tasks.length)))) return false
    clans.add(d.clan)
    for (const seed of d.receipts) { if (typeof seed !== 'string' || !seed || used.has(seed)) return false; used.add(seed) }
    const taskHeroes = new Set<string>()
    for (const task of d.tasks ?? []) {
      if (!task || typeof task !== 'object' || Array.isArray(task) || Object.keys(task).sort().join(',') !== 'hero,seed' || typeof task.hero !== 'string' || !d.members.includes(task.hero) || taskHeroes.has(task.hero) || typeof task.seed !== 'string' || !task.seed.startsWith(`${task.hero}:`) || task.seed.length === task.hero.length + 1 || used.has(task.seed)) return false
      taskHeroes.add(task.hero); used.add(task.seed)
    }
    return true
  })
}
