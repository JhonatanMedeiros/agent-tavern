import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { decodeImport } from '../src/import-codec.ts'
import { encodePortable } from '../src/portable.ts'
import { chooseSpecialization } from '../ui/specialization.ts'
import { newGuild, stats } from '../ui/rpg.ts'
import { newRoster } from '../ui/roster.ts'
import { start } from './fake-orca.ts'

after(deactivate)

test('veteran paths are gated and change only their stated combat stats', () => {
  assert.equal(chooseSpecialization(7, 'champion'), null)
  assert.equal(chooseSpecialization(8, 'invalid'), null)
  assert.equal(chooseSpecialization(8, 'guardian'), 'guardian')
  const guild = newGuild()
  const base = stats(guild, 'hero', 8)
  const champion = stats({ ...guild, specializations: { hero: 'champion' } }, 'hero', 8)
  const guardian = stats({ ...guild, specializations: { hero: 'guardian' } }, 'hero', 8)
  assert.deepEqual(champion, { ...base, attack: base.attack + 5 })
  assert.deepEqual(guardian, { ...base, defense: base.defense + 5 })
})

test('worker enforces eligibility and preserves identity and equipment in old saves', async () => {
  const key = 'w|agent|0'
  const old = { journal: { [key]: { entries: [], quests: 0, seen: 1, xp: 700 } }, guild: { ...newGuild(), equipped: { [key]: { weapon: 'sword' } } }, roster: { ...newRoster(), heroes: { [key]: { name: 'Ada', heroClass: 'knight' } } } }
  const world = { w: [{ sessionId: 's', terminalId: null, title: 'Agent', agent: 'agent', state: 'working', stateStartedAt: Date.now() }] }
  const orca = await start(world, { save: old })
  await orca.state()
  assert.equal((await orca.call('tavern.specialize', { key: 'missing', specialization: 'guardian' })).done, false)
  assert.equal((await orca.call('tavern.specialize', { key, specialization: 'invalid' })).done, false)
  assert.equal((await orca.call('tavern.specialize', { key, specialization: 'guardian' })).done, true)
  let saved = orca.stored.save as any
  assert.equal(saved.guild.specializations[key], 'guardian')
  assert.deepEqual(saved.guild.equipped[key], old.guild.equipped[key])
  assert.equal(saved.roster.heroes[key].name, 'Ada')
  assert.deepEqual(decodeImport(encodePortable(saved)), saved)
  assert.ok(decodeImport(encodePortable(old as any)))
  assert.equal(decodeImport(encodePortable({ ...saved, guild: { ...saved.guild, specializations: { [key]: 'invalid' } } })), null)
  await orca.call('tavern.hero', { key, name: 'Ada', heroClass: 'mage' })
  saved = orca.stored.save as any
  assert.equal(saved.guild.specializations[key], 'guardian')
  assert.equal((await orca.call('tavern.specialize', { key, specialization: 'champion' })).done, true)
})
