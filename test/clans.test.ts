import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CROWD, byNeed, byRank, callNames, clansOf, placeOf, raidOf, regionsOf, urgency } from '../ui/clans.ts'
import type { Hero, Journal } from '../ui/model.ts'

const hero = (key: string, project: string, state: Hero['state'] = 'working', stateStartedAt = 0): Hero => ({
  key, session: key, name: key, heroClass: 'mage', terminalId: null, title: null, agent: 'claude', state, stateStartedAt,
  workspaceId: `w-${key}`, workspace: `${project} · ${key}`, clan: { id: project, name: project }, activity: null
})
const many = (count: number, project = 'p') => Array.from({ length: count }, (_, i) => hero(`${project}${i}`, project))

test('whoever has waited longest comes first', () => {
  const heroes = [hero('rest', 'p', 'done'), hero('new', 'p', 'waiting', 9), hero('busy', 'p'), hero('old', 'p', 'blocked', 2)]
  assert.deepEqual(heroes.sort(byNeed).map((one) => one.key), ['old', 'new', 'busy', 'rest'])
})

test('gathers each project under its most experienced hero', () => {
  const journal: Journal = { b: { entries: [], quests: 0, seen: 0, xp: 50 } }
  const [first, second] = clansOf([hero('x', 'q', 'waiting'), hero('a', 'p', 'done'), hero('b', 'p', 'done'), hero('c', 'p')], journal)
  assert.deepEqual([first!.name, first!.leader.key, first!.members.map((one) => one.key)], ['p', 'b', ['b', 'c', 'a']])
  assert.deepEqual(first!.count, { help: 0, adventure: 1, rest: 2 })
  assert.deepEqual([second!.name, second!.count.help], ['q', 1])
})

test('no two clans share a crest while there are enough', () => {
  const crests = clansOf(Array.from({ length: 48 }, (_, i) => hero(`h${i}`, `p${i}`)), {}).map(({ crest }) => `${crest.color}${crest.animal}`)
  assert.equal(new Set(crests).size, 48)
  assert.equal(clansOf(Array.from({ length: 60 }, (_, i) => hero(`h${i}`, `p${i}`)), {}).length, 60)
})

test('callers take the stage first, then the leaders', () => {
  const heroes = [...many(3), hero('z', 'q', 'waiting', 5), hero('y', 'q', 'done'), hero('w', 'q', 'waiting', 1)]
  const journal: Journal = { y: { entries: [], quests: 0, seen: 0, xp: 10 } }
  assert.deepEqual(byRank(heroes, clansOf(heroes, journal)).map((one) => one.key), ['w', 'z', 'p0', 'y', 'p1', 'p2'])
})

test('a clan camps together only once the guild is crowded', () => {
  assert.equal(new Set(regionsOf(many(CROWD), 1).values()).size, 3)
  assert.equal(new Set(regionsOf(many(CROWD + 1), 1).values()).size, 1)
})

test('adds the clan to a name only when it repeats', () => {
  const names = callNames([{ ...hero('a', 'p'), name: 'Kael' }, { ...hero('b', 'q'), name: 'Kael' }, hero('c', 'p')], (name, clan) => `${name} of ${clan}`)
  assert.deepEqual([...names.values()], ['Kael of p', 'Kael of q', 'c'])
})

test('a hero without a project still has a clan and a place', () => {
  const loner = { ...hero('a', 'p'), clan: undefined }
  assert.equal(clansOf([loner], {})[0]!.name, 'p · a')
  assert.equal(placeOf(loner), 'p · a')
  assert.equal(placeOf(hero('a', 'p')), 'a')
})

test('five of a clan at work make a raid, but only in a crowded guild', () => {
  const heroes = [...many(5), hero('p-idle', 'p', 'done'), ...many(3, 'q'), ...many(4, 'r')]
  const clans = clansOf(heroes, {})
  assert.deepEqual(clans.filter((clan) => clan.raid).map((clan) => clan.id), ['p'])
  assert.equal(raidOf(clans, 'p0')?.id, 'p')
  assert.equal(raidOf(clans, 'p-idle'), undefined)
  assert.equal(raidOf(clans, 'q0'), undefined)
  assert.ok(clansOf(many(CROWD), {}).every((clan) => !clan.raid))
})

test('a call grows more urgent at 5 and 15 minutes', () => {
  assert.deepEqual([0, 4.9, 5, 14.9, 15].map((minutes) => urgency(minutes * 60_000)), [1, 1, 2, 2, 3])
})
