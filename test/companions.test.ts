import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { advanceCompanion, companionProgress } from '../ui/companions.ts'
import { newGuild } from '../ui/rpg.ts'
import { decodeImport } from '../src/import-codec.ts'

test('companions grow once per eligible task and retain progress through equipment changes', () => {
  let guild = { ...newGuild(), equipped: { hero: { pet: 'cat' as const } } }
  assert.equal(advanceCompanion(guild, 'hero', 59_999), guild)
  for (let i = 0; i < 3; i++) guild = advanceCompanion(guild, 'hero', 60_000) as typeof guild
  assert.deepEqual(companionProgress(guild, 'hero', 'cat'), { wins: 3, stage: 2, next: 10 })
  let swapped = { ...guild, equipped: { hero: { pet: 'fox' as const } } }
  swapped = advanceCompanion(swapped, 'hero', 60_000) as typeof swapped
  assert.equal(companionProgress(swapped, 'hero', 'cat').wins, 3)
  assert.equal(companionProgress(swapped, 'hero', 'fox').wins, 1)
  assert.equal(companionProgress(swapped, 'other', 'cat').wins, 0)
  for (let i = 0; i < 20; i++) guild = advanceCompanion(guild, 'hero', 60_000) as typeof guild
  assert.deepEqual(companionProgress(guild, 'hero', 'cat'), { wins: 10, stage: 3, next: null })
})

test('portable companion progress accepts old saves and rejects malformed counts and ids', () => {
  const save = { journal: {}, guild: newGuild(), roster: { heroes: {}, sessions: {} } }
  const encode = (guild: unknown) => JSON.stringify({ format: 'agent-tavern', version: 1, save: { ...save, guild } })
  assert.ok(decodeImport(encode(save.guild)))
  assert.ok(decodeImport(encode({ ...save.guild, companions: { hero: { cat: 3 } } })))
  for (const companions of [{ hero: { cat: -1 } }, { hero: { cat: 1.5 } }, { hero: { cat: 11 } }, { hero: { sword: 1 } }])
    assert.equal(decodeImport(encode({ ...save.guild, companions })), null)
})

test('worker persists one advancement per observed eligible completion', async () => {
  const { start } = await import('./fake-orca.ts')
  const { deactivate } = await import('../src/worker.ts')
  const now = Date.now()
  const world: import('./fake-orca.ts').World = { place: [{ sessionId: 's1', terminalId: 't', agent: 'codex', title: 'Task', state: 'working', stateStartedAt: now - 61_000 }] }
  const orca = await start(world)
  const first = await orca.state()
  const key = first.heroes[0].key
  // Seed only the pretend Orca through its ordinary shop and equipment requests.
  // The test save is supplied on restart so no real storage is touched.
  await deactivate()
  const stored = { save: { ...orca.stored.save as object, guild: { ...first.guild, owned: { cat: 1 }, equipped: { [key]: { pet: 'cat' } } } } }
  const again = await start(world, stored)
  world.place = [{ sessionId: 's1', terminalId: 't', agent: 'codex', title: 'Task', state: 'done', stateStartedAt: now }]
  assert.equal((await again.state()).guild.companions[key].cat, 1)
  assert.equal((await again.state()).guild.companions[key].cat, 1)
  assert.equal((stored.save as any).guild.companions[key].cat, 1)
  await deactivate()
})
