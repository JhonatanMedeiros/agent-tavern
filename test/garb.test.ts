import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { nextWeek, tell, turn, weekOf } from '../ui/chronicle.ts'
import { type Garb, finest, garbOf, putOn } from '../ui/garb.ts'
import { GRACE_MS, goneOf } from '../ui/legends.ts'
import type { Hero } from '../ui/model.ts'
import { newGuild } from '../ui/rpg.ts'
import type { Look } from '../ui/roster.ts'
import { newGarbs } from '../ui/victory.ts'
import { start } from './fake-orca.ts'

after(deactivate)

const mage: Look = { name: 'Iris', heroClass: 'mage' }
const past = (xp: number) => ({ entries: [], quests: 1, seen: 1, xp })

test('finer clothes come at levels 5 and 10', () => {
  assert.deepEqual([0, 399, 400, 899, 900, 5000].map(finest), [1, 1, 2, 2, 3, 3])
})

test('a hero wears the finest it has earned, or an earlier one picked by hand', () => {
  assert.deepEqual([garbOf(mage, 950), garbOf({ garb: 2 }, 950), garbOf({ garb: 2 }, 450), garbOf({ garb: 2 }, 0)], [3, 2, 2, 1])
  const plain = putOn(mage, 1, 450)!
  assert.deepEqual(plain, { ...mage, garb: 1 })
  assert.equal(garbOf(plain, 950), 1, 'and keeps it when a finer one comes')
  assert.deepEqual(putOn(plain, 2, 450), mage, 'the finest is not noted, so that the next one comes by itself')
  assert.deepEqual([3, 0, 4, '2', '__proto__'].map((garb) => putOn(mage, garb as Garb, 450)), [null, null, null, null, null])
})

test('a new outfit is announced once, and only when it was earned', () => {
  const news = (from: number, to: number, garb?: Garb) => {
    const heroes = [{ key: 'a', ...mage, ...(garb && { garb }) } as Hero]
    return newGarbs({ a: past(from) }, { heroes, journal: { a: past(to) } }).map((one) => [one.was, one.now, one.level, one.kept])
  }
  assert.deepEqual([news(380, 410), news(890, 960)], [[[1, 2, 5, false]], [[2, 3, 10, false]]])
  assert.deepEqual([news(300, 380), news(410, 430), news(910, 0)], [[], [], []])
  assert.deepEqual(news(890, 910, 1), [[1, 3, 10, true]], 'the one picked by hand stays on')
  const back = { heroes: [{ key: 'a', ...mage } as Hero], journal: { a: past(950) } }
  assert.deepEqual(newGarbs({}, back), [], 'a hero not known until now')
})

test('those who left and the hero of the week are shown in what they wore', () => {
  const now = Date.now()
  const left = now - GRACE_MS
  const roster = { heroes: { a: { ...mage, garb: 1 as Garb }, b: mage }, sessions: {}, trails: { a: { left }, b: { left } } }
  const journal = { a: past(950), b: past(450) }
  assert.deepEqual(goneOf(roster, journal, newGuild(), new Set(), now).map((one) => [one.key, 'garb' in one, garbOf(one, one.xp)]), [['a', true, 1], ['b', false, 2]])
  const monday = weekOf(now)
  const begun = turn(newGuild(), roster, journal, monday)
  const won = { at: monday, hero: 'b', monster: 'slime' as const, gold: 1, item: null, potion: false }
  const { editions } = turn({ ...begun, week: tell(begun.week!, won, mage, 20, 0) }, roster, journal, nextWeek(monday))
  assert.equal(editions![0]!.hero!.garb, 2)
})

test('the worker keeps the outfit picked through a change of name, and refuses the others', async () => {
  const key = 'a|claude|0'
  const agent = { sessionId: 's', terminalId: 't', title: null, agent: 'claude', state: 'working', stateStartedAt: Date.now() }
  const orca = await start({ a: [agent] }, { save: { journal: { [key]: past(950) }, guild: newGuild(), roster: { heroes: { [key]: mage }, sessions: {} } } })
  const shown = async () => (await orca.state()).heroes[0]
  const kept = () => (orca.stored.save as { roster: { heroes: Record<string, Look> } }).roster.heroes[key]
  assert.equal((await shown()).garb, undefined)
  assert.deepEqual(await orca.call('tavern.garb', { key, garb: 2 }), { done: true })
  assert.equal((await shown()).garb, 2)
  await orca.call('tavern.hero', { key, name: 'Ada', heroClass: 'healer' })
  assert.deepEqual([kept(), (await shown()).garb], [{ name: 'Ada', heroClass: 'healer', garb: 2 }, 2])
  for (const input of [{ key: 'b|claude|0', garb: 1 }, { key, garb: 4 }, { key, garb: '__proto__' }, { key }]) {
    assert.deepEqual(await orca.call('tavern.garb', input), { done: false })
  }
  assert.deepEqual(await orca.call('tavern.garb', { key, garb: 3 }), { done: true })
  assert.deepEqual([kept(), 'garb' in (await shown())], [{ name: 'Ada', heroClass: 'healer' }, false])
  assert.deepEqual(orca.logs, [])
})
