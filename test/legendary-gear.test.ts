import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeImport } from '../src/import-codec.ts'
import { legendaryDrop, LEGENDARY_IDS } from '../ui/legendary-gear.ts'
import { outfit, smith } from '../ui/gear.ts'
import { BOSS_MS, equip, newGuild, reward, spare } from '../ui/rpg.ts'

test('boss draws are deterministic and replace only the ordinary drop', () => {
  for (const [seed, item] of [['34', 'swiftboots'], ['134', 'dawnblade'], ['150', 'starhelm']] as const) {
    assert.equal(legendaryDrop(seed, true), item)
    assert.equal(legendaryDrop(seed, false), null)
    const won = reward(newGuild(), 'a', seed, 1, 1, BOSS_MS)
    assert.equal(won.log[0]!.item, item)
    assert.equal(won.owned[item], 1)
    assert.deepEqual(reward(newGuild(), 'a', seed, 1, 1, BOSS_MS), won)
  }
  assert.equal(legendaryDrop('0', true), null)
  assert.ok(!LEGENDARY_IDS.includes(reward(newGuild(), 'a', '134', 1, 1, BOSS_MS - 1).log[0]!.item as any))
})

test('equipment and smithing preserve legendary and worn inventory', () => {
  const guild = { ...newGuild(), owned: { dawnblade: 1, sword: 4 }, works: { forge: 1 }, equipped: { a: { weapon: 'sword' as const } } }
  const dressed = outfit(guild, [{ key: 'a', xp: 0, heroClass: 'mage' }, { key: 'b', xp: 0, heroClass: 'mage' }], ['a', 'b'])
  assert.equal(dressed.equipped.a!.weapon, 'dawnblade')
  assert.equal(spare(dressed, 'dawnblade', ['a', 'b']), 0)
  assert.equal(equip(dressed, 'b', 'dawnblade', ['a', 'b'], 'mage'), null)
  const made = smith(dressed, 'steelsword', ['a', 'b'])!
  assert.equal(made.owned.dawnblade, 1)
  assert.equal(made.equipped.a!.weapon, 'dawnblade')
  assert.equal(made.owned.sword, 1)
})

test('portable validation accepts legendary gear and rejects unknown item ids', () => {
  const save = { journal: {}, roster: { heroes: {}, sessions: {} }, guild: { ...newGuild(), owned: { dawnblade: 1 }, equipped: { a: { weapon: 'dawnblade' } } } }
  const encode = (value: unknown) => JSON.stringify({ format: 'agent-tavern', version: 1, save: value })
  assert.deepEqual(decodeImport(encode(save)), save)
  assert.equal(decodeImport(encode({ ...save, guild: { ...save.guild, owned: { fakelegend: 1 } } })), null)
})
