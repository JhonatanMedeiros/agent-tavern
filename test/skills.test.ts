import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLASSES } from '../ui/model.ts'
import { newGuild, stats } from '../ui/rpg.ts'
import { SKILLS, TIERS, skillFor } from '../ui/skills.ts'

test('gives every class one skill per tier', () => {
  for (const heroClass of CLASSES) assert.equal(SKILLS[heroClass].length, TIERS.length)
})

test('strikes with the skill that fits the work, once learned', () => {
  assert.equal(skillFor('run', 3), 0)
  assert.equal(skillFor('run', 4), 2)
  assert.equal(skillFor('search', 2), 1)
  assert.equal(skillFor(null, 9), 0)
})

test('adds each learned bonus', () => {
  const low = stats(newGuild(), 'a', 1)
  const high = stats(newGuild(), 'a', 8)
  assert.equal(high.attack - low.attack, 7 * 2 + 3)
  assert.equal(high.gold, 10)
  assert.equal(high.luck, 5)
})
