// One test per defect found in review; each failed before its fix.
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { type Agent, record, xpOf } from '../ui/model.ts'
import { newGuild, reward } from '../ui/rpg.ts'
import { enrol, newRoster, type Placed } from '../ui/roster.ts'
import { start, type World } from './fake-orca.ts'

after(deactivate)

const placed = (sessionId: string, state: Agent['state'], stateStartedAt: number, terminalId: string | null = null): Placed => ({
  sessionId, terminalId, title: null, agent: 'claude', workspaceId: 'w', state, stateStartedAt
})
const hero = (session: string, state: Agent['state'], at: number, terminalId: string | null = null) => ({
  ...placed(session, state, at, terminalId), key: 'w|claude|0', workspace: 'repo'
})
const MIN = 60_000
const play = (steps: [string, Agent['state'], number][], journal = {}) => {
  const finished: ReturnType<typeof record>['finished'] = []
  for (const [session, state, at] of steps) {
    const next = record(journal, [hero(session, state, at)], at)
    journal = next.journal
    finished.push(...next.finished)
  }
  return { journal: journal as ReturnType<typeof record>['journal'], finished }
}

test('1: a second agent does not take the hero of the one at work', () => {
  const first = enrol(newRoster(), [placed('a', 'working', 100)])
  const both = enrol(first.roster, [placed('a', 'working', 100), placed('b', 'working', 200)])
  assert.equal(both.roster.sessions.a, 'w|claude|0')
  assert.equal(both.roster.sessions.b, 'w|claude|1')
})

test('2: a task counts after another session takes the hero over', () => {
  const { finished } = play([['a', 'working', 1], ['b', 'working', MIN], ['b', 'done', 2 * MIN]])
  assert.equal(finished.length, 1)
  assert.equal(finished[0]!.workedMs, MIN)
})

test('2: a session id that arrives late is still the same session', () => {
  let journal = record({}, [{ ...hero('t', 'working', 1, 't'), sessionId: null }], 1).journal
  const done = record(journal, [hero('s', 'done', MIN, 't')], MIN)
  assert.equal(done.finished.length, 1)
})

test('3: many pauses keep the start of the quest', () => {
  const steps: [string, Agent['state'], number][] = []
  for (let i = 0; i < 40; i++) steps.push(['a', 'working', i * 2 * MIN], ['a', 'waiting', i * 2 * MIN + MIN])
  steps.push(['a', 'done', 80 * MIN])
  const { finished } = play(steps)
  assert.deepEqual([finished[0]!.seed, finished[0]!.workedMs], ['w|claude|0:working:0', 40 * MIN])
})

test('4: a failed write loses neither the victory nor its pay', async () => {
  const world: World = { w: [placed('a', 'working', Date.now() - 10 * MIN)] }
  const orca = await start(world)
  await orca.state()
  world.w = [placed('a', 'done', Date.now())]
  orca.faults.set = 1
  await orca.state()
  await orca.state()
  const reloaded = await start(world, orca.stored)
  const state = await reloaded.state()
  assert.equal(state.journal['w|claude|0'].quests, 1)
  assert.equal(state.guild.log.length, 1)
})

const crowd = (heroes: number) => {
  const entry = (i: number) => ({ id: `working:${i}`, at: i, mood: 'adventure', quest: 'a quest with quite a long title', session: 'x'.repeat(36) })
  return Object.fromEntries(
    Array.from({ length: heroes }, (_, n) => [`gone-${n}|claude|0`, { entries: Array.from({ length: 30 }, (_, i) => entry(i)), quests: 5, xp: 100, seen: n }])
  )
}

test('5: many heroes cost diary lines, never levels', async () => {
  const orca = await start({ w: [placed('a', 'working', Date.now())] }, { journal: crowd(130) })
  const state = await orca.state()
  assert.equal(Object.values(state.journal).filter((one: any) => xpOf(one) === 100).length, 130)
  assert.deepEqual(orca.logs, [])
  assert.ok(orca.stored.save)
})

test('6: what is sent to the panel stays under the limit', async () => {
  const world: World = {}
  for (let n = 0; n < 40; n++) world[`gone-${n}`] = [{ ...placed(`s${n}`, 'working', Date.now()), workspaceId: `gone-${n}` }]
  const orca = await start(world, { journal: crowd(80) })
  await orca.state()
  assert.ok(orca.posts.length > 0 && orca.posts.every((bytes) => bytes <= 256 * 1024), `${orca.posts}`)
})

test('7: time with Orca closed is not work', () => {
  let journal = record({}, [hero('a', 'working', 0)], 0).journal
  journal = record(journal, [hero('a', 'working', 0)], 2 * MIN).journal
  const done = record(journal, [hero('a', 'done', 24 * 60 * MIN)], 24 * 60 * MIN)
  assert.equal(done.finished[0]!.workedMs, 2 * MIN)
})

test('7: a long task watched throughout counts in full', () => {
  let journal = record({}, [hero('a', 'working', 0)], 0).journal
  for (let at = 10_000; at <= 30 * MIN; at += 10_000) journal = record(journal, [hero('a', 'working', 0)], at).journal
  assert.equal(record(journal, [hero('a', 'done', 30 * MIN)], 30 * MIN).finished[0]!.workedMs, 30 * MIN)
})

test('8: a quick reply does not drink a potion', () => {
  const guild = reward({ ...newGuild(), owned: { hp: 1 } }, 'a', 'seed', 1, 1, 5_000)
  assert.deepEqual([guild.log[0]!.potion, guild.owned.hp! >= 1], [false, true])
})

test('10: a failed erase does not stop later refreshes', async () => {
  const orca = await start({ w: [placed('a', 'working', Date.now())] })
  await orca.state()
  orca.faults.set = 5
  const erasing = orca.call('tavern.reset').catch(() => {})
  await new Promise((done) => setTimeout(done, 1))
  await Promise.all([erasing, orca.state().catch(() => {}), orca.state().catch(() => {})])
  orca.faults.set = 0
  // Two at once: the second waits in the queue, which must not hold the old failure.
  const both = await Promise.all([orca.state(), orca.state()])
  assert.deepEqual(both.map((state) => state.heroes.length), [1, 1])
})

test('keeps the save before erasing, and brings it back', async () => {
  const orca = await start({ w: [placed('a', 'working', Date.now())] })
  await orca.state()
  await orca.call('tavern.buy', { item: 'boots' })
  await orca.call('tavern.reset')
  let state = await orca.state()
  assert.equal(state.guild.owned.boots, undefined)
  const backup = state.backups.find((one: any) => one.slot === 'reset')
  assert.equal(backup.gold, 10)
  assert.deepEqual(await orca.call('tavern.restore', { slot: 'reset' }), { done: true })
  state = await orca.state()
  assert.equal(state.guild.owned.boots, 1)
  assert.deepEqual(await orca.call('tavern.restore', { slot: '../x' }), { done: false })
  assert.ok(state.backups.some((one: any) => one.slot === 'restore'))
})

test('moves the three old keys into one save, keeping a copy', async () => {
  const guild = { ...newGuild(), gold: 777 }
  const orca = await start({ w: [] }, { guild, journal: {}, roster: newRoster() })
  assert.equal((await orca.state()).guild.gold, 777)
  assert.equal((orca.stored.save as any).guild.gold, 777)
  assert.equal((orca.stored['backup.upgrade'] as any).save.guild.gold, 777)
  assert.equal(orca.stored.guild, undefined)
})
