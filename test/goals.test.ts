import assert from 'node:assert/strict'
import { test } from 'node:test'
import { count, settle, today } from '../ui/goals.ts'
import { equip, newGuild, reward } from '../ui/rpg.ts'

const journal = { a: { entries: [], quests: 1, seen: 0 } }
const win = (guild: ReturnType<typeof newGuild>, at: number) => {
  const paid = reward(guild, 'a', 'seed', at)
  return count(paid, journal, paid.log.at(-1)!, 60_000)
}

test('pays each achievement and mission once', () => {
  let guild = settle(win(newGuild(), 1), journal, 1)
  assert.deepEqual(guild.done, ['first'])
  assert.equal(settle(guild, journal, 1), guild)
  for (let i = 0; i < 4; i++) guild = win(guild, 1)
  const paid = settle(guild, journal, 1)
  assert.equal(paid.gold, guild.gold + 60)
  assert.equal(settle(paid, journal, 1), paid)
})

test('starts the missions over on a new day', () => {
  const guild = win(newGuild(), 1)
  assert.equal(today(guild, 1).wins, 1)
  assert.equal(today(guild, 3 * 86_400_000).wins, 0)
})

test('keeps a relic for its own class', () => {
  const guild = { ...newGuild(), owned: { archstaff: 1 } }
  assert.equal(equip(guild, 'a', 'archstaff', ['a'], 'smith'), null)
  assert.ok(equip(guild, 'a', 'archstaff', ['a'], 'mage'))
})
