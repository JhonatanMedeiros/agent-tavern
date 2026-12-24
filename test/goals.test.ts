import assert from 'node:assert/strict'
import { test } from 'node:test'
import { count, settle, today } from '../ui/goals.ts'
import { equip, monsterFor, newGuild, reclass, reward } from '../ui/rpg.ts'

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

test('keeps a career per hero', () => {
  const guild = win(win(newGuild(), 1), 2)
  assert.equal(guild.careers!.a!.workedMs, 120_000)
  assert.equal(guild.careers!.a!.gold, guild.tally!.earned)
})

test('takes off a relic the new class cannot use', () => {
  const guild = { ...newGuild(), equipped: { a: { weapon: 'archstaff' as const, feet: 'boots' as const } } }
  assert.deepEqual(reclass(guild, 'a', 'smith').equipped.a, { feet: 'boots' })
})

test('does not count a quick reply towards missions or achievements', () => {
  const paid = reward(newGuild(), 'a', 'seed', 1, 1, 5_000)
  const guild = count({ ...paid, tally: { wins: 0, bosses: 0, dragons: 0, earned: 0 } }, journal, paid.log.at(-1)!, 5_000)
  assert.deepEqual([guild.tally!.wins, today(guild, 1).wins, today(guild, 1).heroes.length], [0, 0, 0])
  assert.ok(guild.tally!.earned > 0)
})

test('a boss is no dragon, whatever was drawn for the task', () => {
  const loot = { at: 1, hero: 'a', monster: 'dragon' as const, gold: 1, item: null, potion: false }
  const dragons = (boss: boolean) => count(newGuild(), {}, { ...loot, boss }, 60_000).tally!.dragons
  assert.deepEqual([dragons(false), dragons(true)], [1, 0])
})

test('a raid pays like any other fight, and its lord is neither a boss of its own nor a dragon', () => {
  const seed = Array.from({ length: 100 }, (_, i) => `s${i}`).find((one) => monsterFor(one) === 'dragon')!
  const alone = reward(newGuild(), 'a', seed, 1)
  const raid = reward(newGuild(), 'a', seed, 1, 1, undefined, 'mine', true)
  assert.equal(raid.gold, alone.gold)
  const { tally } = count(raid, journal, raid.log[0]!, 300_000)
  assert.deepEqual([tally!.bosses, tally!.dragons], [0, 0])
})
