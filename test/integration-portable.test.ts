import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { deactivate } from '../src/worker.ts'
import { exportFrame } from '../src/export-frame.ts'
import { decodeImport } from '../src/import-codec.ts'
import { start } from './fake-orca.ts'
import { newGuild } from '../ui/rpg.ts'
import { newRoster } from '../ui/roster.ts'
after(deactivate)

test('native export and import round trip identity without tutorial preference', async () => {
  const original = { journal: {}, guild: { ...newGuild(), name: 'Guild', nicknames: { hero: 'Scout' }, emblem: { symbol: '★', color: '#173d50' } }, roster: newRoster() }
  const orca = await start({}, { save: original, 'tutorial.dismissed': true })
  await orca.state()
  let saved: any
  const adapter = exportFrame({ plugin: { request: orca.call }, files: { saveAs: async (input: any) => { saved = input; return { status: 'saved' } } } } as never)
  const text = await adapter.prepare()
  await adapter.save!(text)
  assert.equal(saved.data, text)
  const decoded = decodeImport(text)
  assert.ok(decoded)
  assert.equal(decoded.guild.name, 'Guild')
  assert.deepEqual(decoded.guild.nicknames, { hero: 'Scout' })
  assert.deepEqual(decoded.guild.emblem, { symbol: '★', color: '#173d50' })
  assert.ok(!text.includes('tutorial.dismissed'))
  const { id } = await orca.call('tavern.import.start')
  for (let i = 0; i < text.length; i += 32768) assert.equal((await orca.call('tavern.import.chunk', { id, chunk: text.slice(i, i + 32768) })).done, true)
  assert.equal((await orca.call('tavern.import.preview', { id })).valid, true)
  assert.equal((await orca.call('tavern.import.confirm', { id })).result, 'done')
  assert.equal(orca.stored['tutorial.dismissed'], true)
  assert.deepEqual((orca.stored.save as any).guild.emblem, original.guild.emblem)
})

test('reset keeps a recovery copy for identity-only changes', async () => {
  for (const identity of [{ name: 'Guild' }, { nicknames: { hero: 'Scout' } }, { emblem: { symbol: '★', color: '#173d50' } }]) {
    const previous = { journal: {}, guild: { ...newGuild(), ...identity }, roster: newRoster() }
    const orca = await start({}, { save: previous })
    await orca.call('tavern.reset')
    assert.ok(orca.stored['backup.reset'])
    for (const key of Object.keys(identity)) assert.deepEqual((orca.stored['backup.reset'] as any).save.guild[key], (identity as any)[key])
  }
})

test('worst-case escaped import chunks fit Orca message limit', () => {
  const request = { id: 1, chunk: '\u0000'.repeat(32 * 1024) }
  assert.ok(Buffer.byteLength(JSON.stringify(request)) < 256 * 1024)
})
