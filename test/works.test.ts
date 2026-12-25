import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { missionGold } from '../ui/goals.ts'
import { type Agent, record, xpOf } from '../ui/model.ts'
import { reportOf } from '../ui/report.ts'
import { type Guild, newGuild, reward, stats } from '../ui/rpg.ts'
import { newWorks } from '../ui/victory.ts'
import { STAGES, brew, build, effectOf, raise } from '../ui/works.ts'
import { type World, start } from './fake-orca.ts'

after(deactivate)

const rich = (more: Partial<Guild> = {}): Guild => ({ ...newGuild(), gold: 10_000, ...more })

test('gold starts a work, victories finish it, one at a time', () => {
  assert.equal(build(newGuild(), 'forge'), null, 'too expensive')
  let guild = build(rich(), 'forge')!
  assert.deepEqual([guild.gold, guild.building], [9_200, { id: 'forge', wins: 0 }])
  assert.equal(build(guild, 'bell'), null, 'another is under way')
  for (let n = 1; n < STAGES[0].wins; n++) guild = raise(guild, n)
  assert.equal(effectOf(guild, 'forge'), 0, 'not before it is finished')
  const done = raise(guild, 99)
  assert.deepEqual([done.works, 'building' in done, done.built], [{ forge: 1 }, false, [{ id: 'forge', level: 1, at: 99 }]])
  assert.deepEqual(newWorks(guild, done), [{ id: 'forge', level: 1, at: 99, kind: 'work' }])
  assert.deepEqual(newWorks(done, done), [])
  assert.equal(raise(done, 100), done, 'nothing to raise')
  assert.equal(build(rich({ works: { forge: 3 } }), 'forge'), null, 'nothing above the last level')
  assert.equal(effectOf(build(done, 'forge')!, 'forge'), 5, 'it goes on working while it is improved')
})

test('each building gives what it says', () => {
  const pay = (guild: Guild) => reward(guild, 'a', 'seed', 1).gold - guild.gold
  const plain = pay(rich())
  assert.equal(pay(rich({ works: { forge: 3 } })), Math.round(plain * 1.15))

  const agent = (state: Agent['state'], at: number): Agent => ({ terminalId: 't', title: null, agent: 'x', state, stateStartedAt: at })
  const learned = (percent: number) => {
    const { journal } = record({}, [agent('working', 0)], 0)
    // Seen every minute, or the time would not count.
    let next = journal
    for (let at = 60_000; at < 300_000; at += 60_000) next = record(next, [agent('working', 0)], at).journal
    return xpOf(record(next, [agent('done', 300_000)], 300_000, () => percent).journal.t)
  }
  assert.deepEqual([learned(0), learned(15)], [20, 23])

  const works = { stable: 2 }
  assert.equal(stats(rich({ works }), 'a', 1).luck, 0)
  assert.equal(stats(rich({ works, equipped: { a: { pet: 'cat' } } }), 'a', 1).luck, 6)

  const brewed = brew(rich({ works: { garden: 2 } }), 'monday')
  assert.equal(brewed.owned.hp, 2)
  assert.equal(brew(brewed, 'monday'), brewed)
  assert.equal(brew(brewed, 'tuesday').owned.hp, 4)

  assert.deepEqual([missionGold(rich(), 60), missionGold(rich({ works: { bell: 1 } }), 60)], [60, 75])
})

test('a finished work is news for whoever was away', () => {
  const guild = rich({ built: [{ id: 'bell', level: 1, at: 150 }] })
  assert.deepEqual(reportOf({ heroes: [], guild }, { from: 100, until: 200 })?.built, guild.built)
  assert.equal(reportOf({ heroes: [], guild }, { from: 160, until: 200 }), null)
})

test('the worker builds, and quick replies do not raise the walls', async () => {
  const world: World = {}
  const at = (state: string, stateStartedAt: number) => [{ sessionId: 's', terminalId: 't', title: null, agent: 'claude', state, stateStartedAt }]
  const stored: Record<string, unknown> = { save: { journal: {}, guild: rich(), roster: { heroes: {}, sessions: {} } } }
  const now = Date.now()
  world.a = at('working', now - 5_000)
  const orca = await start(world, stored)
  await orca.state()
  assert.deepEqual(await orca.call('tavern.build', { work: 'moat' }), { done: false })
  assert.deepEqual(await orca.call('tavern.build', { work: 'garden' }), { done: true })
  assert.deepEqual(await orca.call('tavern.build', { work: 'forge' }), { done: false })
  world.a = at('done', now)
  assert.equal((await orca.state()).guild.building.wins, 0)
  for (let n = 1; n <= STAGES[0].wins; n++) {
    world.a = at('working', now - 120_000 + n)
    await orca.state()
    world.a = at('done', now + n)
    await orca.state()
  }
  const { guild } = await orca.state()
  assert.deepEqual([guild.works, guild.building], [{ garden: 1 }, undefined])
  assert.ok(guild.brewed && guild.owned.hp >= 1, 'the first potions come at once')
})
