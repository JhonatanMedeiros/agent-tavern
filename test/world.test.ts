import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assign, guildLevel } from '../ui/world.ts'

const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g']

test('gives each workspace its own open region before sharing', () => {
  const places = assign(ids.slice(0, 3), 1)
  assert.deepEqual([...places.values()].sort(), ['forest', 'mine', 'tower'])
  assert.equal(assign(ids, 1).size, ids.length)
})

test('opens more regions as heroes level up', () => {
  assert.equal(new Set(assign(ids, 10).values()).size, 5)
  assert.equal(guildLevel({}), 1)
  assert.equal(guildLevel({ a: { entries: [], quests: 20, seen: 0 } }), 5)
})
