import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Agent, CLASSES, cast, level, record } from '../ui/model.ts'

const agent = (state: Agent['state'], stateStartedAt: number): Agent => ({
  terminalId: 't1',
  title: 'Fix the login',
  agent: 'claude',
  state,
  stateStartedAt
})

test('counts a quest once, when an adventure it saw ends', () => {
  let journal = record({}, [agent('working', 1)], 1).journal
  journal = record(journal, [agent('done', 2)], 2).journal
  const again = record(journal, [agent('done', 2)], 3)
  assert.equal(again.changed, false)
  assert.equal(again.journal.t1!.quests, 1)
  assert.equal(again.journal.t1!.entries.length, 2)
})

test('does not reward an agent that was already done', () => {
  assert.equal(record({}, [agent('done', 1)], 1).journal.t1!.quests, 0)
})

test('keeps at most 30 diary entries', () => {
  let journal = {}
  for (let i = 0; i < 50; i++) journal = record(journal, [agent(i % 2 ? 'working' : 'waiting', i)], i).journal
  assert.equal((journal as ReturnType<typeof record>['journal']).t1!.entries.length, 30)
})

test('gives each hero a different class and name while there are enough', () => {
  const heroes = [...cast(CLASSES.map((_, i) => `terminal-${i}`)).values()]
  assert.equal(new Set(heroes.map((h) => h.heroClass)).size, CLASSES.length)
  assert.equal(new Set(heroes.map((h) => h.name)).size, CLASSES.length)
  assert.equal(cast(Array.from({ length: 40 }, (_, i) => `t${i}`)).size, 40)
})

test('levels up every five quests', () => {
  assert.deepEqual(level(0), { level: 1, xp: 0 })
  assert.deepEqual(level(6), { level: 2, xp: 20 })
})

test('writes one line while the same adventure goes on', () => {
  let journal = record({}, [agent('working', 1)], 1).journal
  journal = record(journal, [agent('working', 2)], 2).journal
  assert.equal(journal.t1!.entries.length, 1)
})
