import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Hero } from '../ui/model.ts'
import { newGuild, reward } from '../ui/rpg.ts'
import { newPrizes, newWins } from '../ui/victory.ts'

test('announces each new victory once, with the level and skill it brought', () => {
  const hero = { key: 'a', name: 'Lyra', heroClass: 'ranger' } as Hero
  const before = { guild: newGuild(), journal: { a: { entries: [], quests: 4, seen: 0 } } }
  const after = { guild: reward(newGuild(), 'a', 'seed', 1), journal: { a: { entries: [], quests: 5, seen: 0 } }, heroes: [hero] }
  const wins = newWins(before, after, false)
  assert.deepEqual([wins.length, wins[0]!.level, wins[0]!.skill], [1, 2, '👁️ Eagle eye'])
  assert.deepEqual(newWins(after, after, false), [])
})

test('compares guilds that have no missions yet', () => {
  assert.deepEqual(newPrizes(newGuild(), newGuild()), [])
})
