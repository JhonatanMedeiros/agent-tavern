import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advanceDungeons, clearedOf, dungeonOf, DUNGEON_BYTES, DUNGEON_DAYS, validDungeons, type Dungeon } from '../ui/dungeon.ts'
import type { Hero, Journal } from '../ui/model.ts'

const DAY = 86_400_000
const hero = (i: number, state: Hero['state'] = 'working', clan = i < 5 ? 'p' : 'q'): Hero => ({
  key: `h${i}`, session: `s${i}`, name: `h${i}`, heroClass: 'mage', terminalId: null, title: null,
  agent: 'agent', state, stateStartedAt: 0, workspaceId: `w${i}`, workspace: 'project',
  clan: { id: clan, name: clan }, activity: null
})
const journal = (heroes: Hero[], suffix = '1'): Journal => Object.fromEntries(heroes.map(h => [h.key, {
  entries: [], quests: 0, seen: 0, open: { id: suffix, session: h.session, startedAt: 0, worked: 0, since: 0, seenAt: 0 }
}]))
const seed = (i: number, suffix = '1') => `h${i}:${suffix}`

test('members retain their share through departure, restart and repeated completion', () => {
  const heroes = Array.from({ length: 13 }, (_, i) => hero(i, i < 5 ? 'working' : 'done'))
  const work = journal(heroes)
  const joined = advanceDungeons([], heroes, work, [], DAY)
  assert.equal(joined.dungeons[0]!.members.length, 5)
  const departed = heroes.map(h => h.key === 'h0' ? { ...h, state: 'done' as const } : h)
  const progress = advanceDungeons(joined.dungeons, departed, work, [{ key: 'h0', seed: seed(0) }], DAY)
  assert.equal(progress.dungeons[0]!.contributions, 1)
  const restored = JSON.parse(JSON.stringify(progress.dungeons))
  const completed = advanceDungeons(restored, departed, work, [0, 1, 2, 3, 4].map(i => ({ key: `h${i}`, seed: seed(i) })), DAY)
  assert.equal(completed.paid.length, 5)
  assert.ok(completed.paid.includes('h0'))
  assert.equal(completed.dungeons[0]!.contributions, 5)
  assert.deepEqual(advanceDungeons(JSON.parse(JSON.stringify(completed.dungeons)), departed, work, [{ key: 'h1', seed: seed(1) }], DAY).paid, [])
  assert.ok(validDungeons(completed.dungeons))
  assert.equal(validDungeons([{ ...completed.dungeons[0], contributions: 4 }]), false)
  assert.equal(validDungeons([{ ...completed.dungeons[0], extra: true }]), false)
})

test('a task belongs to its original project while a moved hero can join a new encounter', () => {
  const heroes = Array.from({ length: 13 }, (_, i) => hero(i, i < 10 ? 'working' : 'done'))
  const work = journal(heroes)
  const joined = advanceDungeons([], heroes, work, [], DAY)
  const moved = heroes.map(h => h.key === 'h0' ? hero(0, 'working', 'q') : h)
  const movedTurn = advanceDungeons(joined.dungeons, moved, work, [], DAY)
  assert.ok(movedTurn.dungeons.find(d => d.clan === 'p')!.members.includes('h0'))
  assert.ok(movedTurn.dungeons.find(d => d.clan === 'q')!.members.includes('h0'))
  assert.ok(validDungeons(movedTurn.dungeons))
  const finished = advanceDungeons(movedTurn.dungeons, moved, work, [{ key: 'h0', seed: seed(0) }], DAY)
  assert.equal(finished.dungeons.find(d => d.clan === 'p')!.contributions, 1)
  assert.equal(finished.dungeons.find(d => d.clan === 'q')!.contributions, 0)
  const nextWork = { ...work, h0: journal([moved[0]!], '2').h0! }
  const next = advanceDungeons(finished.dungeons, moved, nextWork, [], DAY)
  const nextDone = advanceDungeons(next.dungeons, moved, nextWork, [{ key: 'h0', seed: seed(0, '2') }], DAY)
  assert.equal(nextDone.dungeons.find(d => d.clan === 'q')!.contributions, 1)
  assert.equal(nextDone.dungeons.find(d => d.clan === 'p')!.contributions, 1)
  const finishBoth = [1, 2, 3, 4, 5, 6, 7, 8].map(i => ({ key: `h${i}`, seed: seed(i) }))
  const paid = advanceDungeons(nextDone.dungeons, moved, nextWork, finishBoth, DAY)
  assert.equal(paid.paid.filter(key => key === 'h0').length, 2) // One share from each distinct encounter.
  assert.equal(paid.paid.filter(key => key === 'h1').length, 1)
  assert.equal(paid.paid.filter(key => key === 'h5').length, 1)
  assert.deepEqual(advanceDungeons(JSON.parse(JSON.stringify(paid.dungeons)), moved, nextWork, finishBoth, DAY).paid, [])
})

test('inactive encounters expire, active encounters survive and stored state is bounded', () => {
  const heroes = Array.from({ length: 13 }, (_, i) => hero(i, i < 5 ? 'working' : 'done'))
  const work = journal(heroes)
  const joined = advanceDungeons([], heroes, work, [], DAY)
  const absent = heroes.map(h => ({ ...h, state: 'done' as const }))
  assert.equal(advanceDungeons(joined.dungeons, absent, work, [], (DUNGEON_DAYS + 1) * DAY).dungeons.length, 0)
  assert.equal(advanceDungeons(joined.dungeons, heroes, work, [], (DUNGEON_DAYS + 1) * DAY).dungeons.length, 1)
  const many: Dungeon[] = Array.from({ length: 80 }, (_, i) => ({ clan: `old${i}`, members: [`hero${i}`], contributions: 0, defeated: false, receipts: [], tasks: [], day: 1 }))
  const capped = advanceDungeons(many, heroes, work, [], DAY).dungeons
  assert.ok(capped.length <= 40)
  assert.ok(Buffer.byteLength(JSON.stringify(capped)) <= DUNGEON_BYTES)
  assert.ok(capped.some(d => d.clan === 'p'))
  assert.ok(validDungeons(capped))
  assert.equal(validDungeons(many), false)
  const oversized = [{ clan: 'p', members: ['x'.repeat(DUNGEON_BYTES)], contributions: 0, defeated: false, receipts: [], day: 1, tasks: [] }]
  assert.equal(validDungeons(oversized), false)
  assert.equal(advanceDungeons(oversized, [], {}, [], DAY).dungeons.length, 0)
})

test('portable state rejects duplicate or mismatched assignments and accepts legacy saves', () => {
  const old = { clan: 'p', members: ['h0'], contributions: 0, defeated: false, receipts: [] }
  assert.ok(validDungeons([old]))
  const valid = { ...old, day: 1, tasks: [{ hero: 'h0', seed: 'h0:1' }] }
  assert.ok(validDungeons([valid]))
  assert.equal(validDungeons([{ ...valid, tasks: [{ hero: 'other', seed: 'h0:1' }] }]), false)
  assert.equal(validDungeons([valid, { ...valid, clan: 'q' }]), false)
  assert.equal(validDungeons([{ ...valid, tasks: [{ hero: 'h0', seed: 'other:1' }] }]), false)
  assert.equal(validDungeons([{ ...valid, day: undefined }]), false)
  const h = hero(0)
  const upgraded = advanceDungeons([old], [h], journal([h]), [{ key: 'h0', seed: seed(0) }], DAY, journal([h]))
  assert.equal(upgraded.dungeons[0]!.contributions, 1)
})

test('a replaced session discards its unfinished assignment without a contribution', () => {
  const heroes = Array.from({ length: 13 }, (_, i) => hero(i, i < 5 ? 'working' : 'done'))
  const first = advanceDungeons([], heroes, journal(heroes), [], DAY)
  const next = { ...journal(heroes), h0: journal([heroes[0]!], 'replacement').h0! }
  const changed = advanceDungeons(first.dungeons, heroes, next, [], DAY)
  const dungeon = changed.dungeons[0]!
  assert.equal(dungeon.tasks!.filter(t => t.hero === 'h0').length, 1)
  assert.equal(dungeon.tasks!.find(t => t.hero === 'h0')!.seed, seed(0, 'replacement'))
  assert.equal(dungeon.contributions, 0)
  assert.ok(validDungeons(changed.dungeons))
  assert.equal(advanceDungeons(changed.dungeons, heroes, next, [{ key: 'h0', seed: seed(0) }], DAY).dungeons[0]!.contributions, 0)
})

test('last active day advances even when a clan falls below the raid threshold', () => {
  const heroes = Array.from({ length: 13 }, (_, i) => hero(i, i < 5 ? 'working' : 'done'))
  const work = journal(heroes)
  const first = advanceDungeons([], heroes, work, [], DAY)
  const lone = heroes.map(h => ({ ...h, state: h.key === 'h0' ? 'working' as const : 'done' as const }))
  const later = advanceDungeons(first.dungeons, lone, work, [], 20 * DAY)
  assert.equal(later.dungeons[0]!.day, 20)
  const quiet = lone.map(h => ({ ...h, state: 'done' as const }))
  assert.equal(advanceDungeons(later.dungeons, quiet, work, [], 21 * DAY).dungeons.length, 1)
})

test('portable imports accept bounded legacy and new encounters and reject forged assignments', async () => {
  const { decodeImport } = await import('../src/import-codec.ts')
  const { encodePortable } = await import('../src/portable.ts')
  const { newGuild } = await import('../ui/rpg.ts')
  const { newRoster } = await import('../ui/roster.ts')
  const legacy = { clan: 'p', members: ['h0'], contributions: 0, defeated: false, receipts: [] }
  const save = { journal: {}, guild: newGuild(), roster: newRoster(), dungeons: [legacy] }
  assert.deepEqual(decodeImport(encodePortable(save)), save)
  const dungeon = { ...legacy, day: 1, tasks: [{ hero: 'h0', seed: 'h0:1' }] }
  assert.ok(decodeImport(encodePortable({ ...save, dungeons: [dungeon] })))
  assert.equal(decodeImport(encodePortable({ ...save, dungeons: [{ ...dungeon, tasks: [{ hero: 'intruder', seed: 'h0:1' }] }] })), null)
})

test('only the tasks of an encounter show it, and a cleared one shows on no task', () => {
  const heroes = Array.from({ length: 13 }, (_, i) => hero(i, i < 5 ? 'working' : 'done'))
  const joined = advanceDungeons([], heroes, journal(heroes), [], DAY).dungeons
  assert.ok(dungeonOf(joined, 'h0', seed(0)))
  assert.equal(dungeonOf(joined, 'h0', seed(0, '2')), undefined)
  const finished = [0, 1, 2, 3, 4].map(i => ({ key: `h${i}`, seed: seed(i) }))
  const cleared = advanceDungeons(joined, heroes, journal(heroes, '2'), finished, DAY).dungeons
  assert.equal(dungeonOf(cleared, 'h0', seed(0, '2')), undefined)
  assert.ok(clearedOf(cleared, heroes[0]!))
})
