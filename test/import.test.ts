import { after, test } from 'node:test'
import { deactivate } from '../src/worker.ts'
after(deactivate)
import assert from 'node:assert/strict'
import { start } from './fake-orca.ts'
import { decodeImport } from '../src/import-codec.ts'
import { newGuild } from '../ui/rpg.ts'
import { newRoster } from '../ui/roster.ts'

const save = () => ({ journal: {}, guild: newGuild(), roster: newRoster() })
const encode = (value: unknown) => JSON.stringify({ format: 'agent-tavern', version: 1, save: value })
async function preview(orca: Awaited<ReturnType<typeof start>>, text: string) {
  const { id } = await orca.call('tavern.import.start')
  assert.equal((await orca.call('tavern.import.chunk', { id, chunk: text })).done, true)
  return { id, ...(await orca.call('tavern.import.preview', { id })) }
}

test('rejects malformed portable data, prototype keys, and invalid nested fields', () => {
  assert.ok(decodeImport(encode(save())))
  for (const text of ['{', JSON.stringify({ format: 'agent-tavern', version: 2, save: save() }), encode({ ...save(), roster: { heroes: { a: { name: 'A', heroClass: 'wrong' } }, sessions: {} } }), encode({ ...save(), guild: { ...newGuild(), log: [null] } }), '{"format":"agent-tavern","version":1,"save":{"__proto__":{}}}']) assert.equal(decodeImport(text), null)
})

test('preview can be cancelled; confirmation replaces progress and keeps recovery copy', async () => {
  const orca = await start({}, { save: save() })
  const incoming = save(); incoming.guild.gold = 345
  const first = await preview(orca, encode(incoming))
  assert.equal(first.valid, true)
  await orca.call('tavern.import.cancel', { id: first.id })
  assert.equal((await orca.call('tavern.import.confirm', { id: first.id })).result, 'stale')
  const second = await preview(orca, encode(incoming))
  assert.equal(second.gold, 345)
  assert.equal((await orca.call('tavern.import.confirm', { id: second.id })).result, 'done')
  assert.equal((orca.stored.save as any).guild.gold, 345)
  assert.ok(orca.stored['backup.restore'])
})

test('preview becomes stale after progress changes', async () => {
  const orca = await start({}, { save: save() })
  const p = await preview(orca, encode(save()))
  await orca.call('tavern.sound', { on: true })
  assert.equal((await orca.call('tavern.import.confirm', { id: p.id })).result, 'stale')
})

test('accepts a save produced by the running worker', async () => {
  const orca = await start({ w: [{ sessionId: 'session', terminalId: null, title: 'Agent', agent: 'agent', state: 'working', stateStartedAt: Date.now() }] })
  await orca.state()
  await orca.call('tavern.sound', { on: true })
  assert.deepEqual(decodeImport(encode(orca.stored.save)), orca.stored.save)
})
