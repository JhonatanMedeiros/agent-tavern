import assert from 'node:assert/strict'
import { test } from 'node:test'
import { record } from '../ui/model.ts'
import { newGuild } from '../ui/rpg.ts'
import { type Placed, adopt, enrol, newRoster } from '../ui/roster.ts'

const agent = (sessionId: string, state: Placed['state'] = 'working', stateStartedAt = 1): Placed => ({
  sessionId,
  terminalId: null,
  title: null,
  agent: 'claude',
  workspaceId: 'w',
  state,
  stateStartedAt
})

test('keeps the same hero from one session to the next', () => {
  const first = enrol(newRoster(), [agent('one')])
  const second = enrol(first.roster, [agent('two'), agent('one', 'done')])
  assert.equal(second.heroes.length, 1)
  assert.deepEqual(
    [second.heroes[0]!.key, second.heroes[0]!.name, second.heroes[0]!.heroClass],
    [first.heroes[0]!.key, first.heroes[0]!.name, first.heroes[0]!.heroClass]
  )
})

test('adds a second hero only while two work at once', () => {
  const both = enrol(newRoster(), [agent('one'), agent('two')])
  assert.equal(new Set(both.heroes.map((h) => h.key)).size, 2)
  assert.equal(new Set(both.heroes.map((h) => h.name)).size, 2)
})

test('does not count a victory when another session takes over', () => {
  const at = (session: string, state: Placed['state'], time: number) => ({ ...agent(session, state, time), key: 'w|claude|0' })
  const journal = record({}, [at('one', 'working', 1)], 1).journal
  assert.deepEqual(record(journal, [at('two', 'done', 2)], 2).finished, [])
})

test('moves the progress of a session to its hero once', () => {
  const journal = { one: { entries: [], quests: 4, seen: 1 } }
  const guild = { ...newGuild(), equipped: { one: { feet: 'boots' as const } } }
  const moved = adopt(journal, guild, [{ key: 'w|claude|0', session: 'one' }])
  assert.equal(moved.journal['w|claude|0']!.quests, 4)
  assert.equal(moved.journal.one, undefined)
  assert.deepEqual(moved.guild.equipped, { 'w|claude|0': { feet: 'boots' } })
  assert.equal(adopt(moved.journal, moved.guild, [{ key: 'w|claude|0', session: 'one' }]).changed, false)
})

test('a full screen of new heroes has no two alike in name, even after many have left', () => {
  const agents = (from: number, count: number) =>
    Array.from({ length: count }, (_, i) => ({
      terminalId: null, sessionId: `s${from + i}`, title: null, agent: 'claude', state: 'working' as const, stateStartedAt: 0, workspaceId: `w${from + i}`
    }))
  const before = enrol(newRoster(), agents(0, 20))
  const names = enrol(before.roster, agents(20, 20)).heroes.map((hero) => hero.name)
  assert.equal(new Set(names).size, 20)
})
