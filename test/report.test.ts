import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { deactivate } from '../src/worker.ts'
import type { Hero, Journal } from '../ui/model.ts'
import { AWAY_MS, absence, arrive, linesOf, reportOf } from '../ui/report.ts'
import { type Loot, newGuild } from '../ui/rpg.ts'
import { type World, start } from './fake-orca.ts'

after(deactivate)

const MIN = 60_000
const hero = (key: string, state: Hero['state'], stateStartedAt: number) => ({ key, name: key, state, stateStartedAt }) as Hero
const loot = (key: string, at: number, gold = 10): Loot => ({ at, hero: key, monster: 'slime', gold, item: null, potion: false })
const guild = (...log: Loot[]) => ({ ...newGuild(), log })

test('an absence is told once it is long enough, and until it is closed', () => {
  const H = AWAY_MS
  assert.equal(absence(undefined, H), null)
  assert.equal(absence({ seen: 0 }, H - 1), null)
  assert.deepEqual(absence({ seen: 0 }, 2 * H), { from: 0, until: 2 * H }, 'on its way before anyone is back')
  const back = arrive({ seen: 0 }, 2 * H, () => false)
  assert.deepEqual(back, { seen: 2 * H, from: 0, until: 2 * H })
  const still = arrive(back, 2 * H + 5, () => true)
  assert.deepEqual(absence(still, 2 * H + 10), { from: 0, until: 2 * H }, 'it does not grow while someone is there')
  assert.deepEqual(arrive(still, 4 * H, () => true), { seen: 4 * H, from: 0, until: 4 * H }, 'a report nobody closed is kept')
  assert.deepEqual(arrive(still, 4 * H, () => false), { seen: 4 * H, from: 2 * H + 5, until: 4 * H }, 'an empty one is not')
  assert.deepEqual(arrive(undefined, 7, () => true), { seen: 7 }, 'the first visit has nothing to tell')
})

test('the report has who calls and who won, and nothing when nothing happened', () => {
  const span = { from: 100, until: 200 }
  const heroes = [hero('a', 'done', 150), hero('b', 'waiting', 180), hero('c', 'waiting', 50), hero('d', 'waiting', 300)]
  const report = reportOf({ heroes, guild: guild(loot('a', 90), loot('a', 150), loot('a', 160, 5), loot('gone', 170), loot('a', 210)) }, span)!
  assert.deepEqual(report.calls.map((one) => one.key), ['c', 'b'])
  assert.deepEqual(report.winners.map((one) => [one.hero.key, one.loots.length]), [['a', 2]])
  assert.deepEqual([report.wins, report.gold, report.others], [3, 25, 1])
  assert.equal(reportOf({ heroes: [hero('c', 'waiting', 50)], guild: guild(loot('a', 90)) }, span), null)
})

test('the diary of the guild joins those present, with the victories in their place', () => {
  const entry = (id: string, at: number, mood: 'adventure' | 'rest') => ({ id, at, mood, quest: id })
  const journal: Journal = {
    a: { entries: [entry('a1', 1, 'adventure'), entry('a2', 5 + MIN, 'rest')], quests: 1, seen: 5 },
    b: { entries: [entry('b1', 3 + MIN, 'rest')], quests: 0, seen: 3 },
    gone: { entries: [entry('g1', 4, 'rest')], quests: 1, seen: 4 }
  }
  const known = { heroes: [hero('a', 'done', 5), hero('b', 'done', 3)], journal, guild: guild(loot('a', 6 + MIN)) }
  const ids = (...rest: ['all' | 'one' | 'wins', string | null, number]) => linesOf(known, ...rest).map((line) => line.entry.id)
  assert.deepEqual(ids('all', null, 9), ['a2', 'b1', 'a1'])
  assert.deepEqual(ids('all', null, 2), ['a2', 'b1'])
  assert.deepEqual(ids('one', 'b', 9), ['b1'])
  assert.deepEqual(ids('wins', null, 9), ['a2'])
})

test('short requests share a line, and real tasks and calls keep theirs', () => {
  const entry = (at: number, mood: 'adventure' | 'rest' | 'help') => ({ id: `${mood}${at}`, at, mood, quest: 'q' })
  const quick = (at: number) => [entry(at, 'adventure'), entry(at + 10_000, 'rest')]
  const lines = (...entries: ReturnType<typeof entry>[]) => {
    const log = [loot('a', 10_001, 5), loot('a', 5 * MIN + 10_001, 7)]
    const known = { heroes: [hero('a', 'done', 0)], journal: { a: { entries, quests: 0, seen: 0 } }, guild: guild(...log) }
    return linesOf(known, 'all', null, 9).map((line) => [line.entry.id, line.quick, line.gold])
  }
  assert.deepEqual(lines(...quick(0), ...quick(5 * MIN)), [[`rest${5 * MIN + 10_000}`, 2, 12]])
  assert.equal(lines(...quick(0), ...quick(90 * MIN)).length, 2, 'not hours apart')
  assert.deepEqual(lines(...quick(0), entry(MIN, 'adventure'), entry(3 * MIN, 'rest'), ...quick(5 * MIN)).map((one) => one[1]), [1, undefined, undefined, 1])
  assert.deepEqual(lines(entry(0, 'adventure'), entry(5_000, 'help'), entry(9_000, 'rest')).map((one) => one[1]), [undefined, undefined, undefined])
  assert.deepEqual(lines(...quick(0), entry(MIN, 'adventure')).map((one) => one[1]), [undefined, 1], 'the one under way is shown')
})

test('the worker remembers the absence apart from the progress', async () => {
  const now = Date.now()
  const world: World = { a: [{ sessionId: 's', terminalId: 't', title: 'Task', agent: 'claude', state: 'working', stateStartedAt: now - 60_000 }] }
  const stored: Record<string, unknown> = { visit: { seen: now - 2 * AWAY_MS } }
  const orca = await start(world, stored)
  await orca.state()
  world.a = [{ ...world.a![0], state: 'done', stateStartedAt: now }]
  await orca.state()
  await orca.call('tavern.visit')
  const { visit, guild } = await orca.state()
  assert.equal(visit.from, now - 2 * AWAY_MS)
  assert.ok(guild.log[0].workedMs >= 60_000)
  assert.deepEqual(stored.visit, visit)
  assert.ok(!JSON.stringify(stored.save).includes('"visit"'))
  await orca.call('tavern.visit', { close: true })
  assert.deepEqual(Object.keys((await orca.state()).visit), ['seen'])
})
