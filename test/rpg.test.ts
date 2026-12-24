import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Agent, record } from '../ui/model.ts'
import { featsOf } from '../ui/goals.ts'
import { MONSTERS, buy, equip, fight, monsterFor, newGuild, reward, spare, stats, unequip } from '../ui/rpg.ts'

const agent = (state: Agent['state'], stateStartedAt: number): Agent => ({
  terminalId: 't1',
  title: 'Fix',
  agent: 'claude',
  state,
  stateStartedAt
})

test('names one monster per quest, even across a call for help', () => {
  let journal = record({}, [agent('working', 1)], 1).journal
  journal = record(journal, [agent('waiting', 2)], 2).journal
  journal = record(journal, [agent('working', 3)], 3).journal
  assert.deepEqual(record(journal, [agent('done', 4)], 4).finished, [{ key: 't1', seed: 't1:working:1', workedMs: 2 }])
})

test('pays for a victory and drinks one potion', () => {
  const guild = reward({ ...newGuild(), owned: { hp: 1 } }, 'a', 'seed', 1)
  assert.equal(guild.gold, 100 + Math.round(MONSTERS[monsterFor('seed')] * 1.5))
  assert.equal(guild.log[0]!.potion, true)
  assert.equal((guild.owned.hp ?? 0) - (guild.log[0]!.item === 'hp' ? 1 : 0), 0)
})

test('does not pay for time spent waiting', () => {
  let journal = record({}, [agent('working', 0)], 0).journal
  journal = record(journal, [agent('waiting', 100)], 100).journal
  journal = record(journal, [agent('working', 5_000)], 5_000).journal
  assert.equal(record(journal, [agent('done', 5_200)], 5_200).finished[0]!.workedMs, 300)
})

test('pays for the time worked', () => {
  const gold = (ms: number) => reward(newGuild(), 'a', 'seed', 1, 1, ms).gold - 100
  const base = MONSTERS[monsterFor('seed')]
  assert.equal(gold(1_000), Math.round(base * 0.2))
  assert.equal(gold(15 * 60_000), base * 3)
  assert.equal(gold(3_600_000), base * 6)
})

test('sells only what the guild can pay for', () => {
  assert.equal(buy(newGuild(), 'staff'), null)
  assert.equal(buy(newGuild(), 'boots')!.gold, 10)
})

test('lends one copy to one hero and takes it back when they leave', () => {
  const bought = buy(newGuild(), 'boots')!
  const worn = equip(bought, 'a', 'boots', ['a', 'b'])!
  assert.equal(stats(worn, 'a', 1).defense, stats(bought, 'a', 1).defense + 3)
  assert.equal(equip(worn, 'b', 'boots', ['a', 'b']), null)
  assert.equal(spare(worn, 'boots', ['b']), 1)
  assert.deepEqual(equip(worn, 'b', 'boots', ['b'])!.equipped, { a: {}, b: { feet: 'boots' } })
  assert.equal(spare(unequip(worn, 'a', 'feet')!, 'boots', ['a']), 1)
})

test('keeps both fighters standing until the task ends', () => {
  assert.deepEqual(fight(0, { attack: 7, defense: 3 }), { monster: 100, hero: 100 })
  assert.deepEqual(fight(10 * 3_600_000, { attack: 7, defense: 3 }), { monster: 8, hero: 25 })
})

test('a companion follows one hero and leaves the fight and the collection alone', () => {
  const guild = equip(buy({ ...newGuild(), gold: 500 }, 'cat')!, 'a', 'cat', ['a', 'b'])!
  assert.equal(guild.equipped.a!.pet, 'cat')
  assert.deepEqual(stats(guild, 'a', 1), stats(newGuild(), 'a', 1))
  assert.equal(featsOf(guild, {}).items, 0)
})
