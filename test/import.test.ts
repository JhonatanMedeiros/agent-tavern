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

test('interleaved panel and editor imports keep independent uploads and previews', async () => {
  const orca = await start({}, { save: save() })
  const { id } = await orca.call('tavern.import.start')
  const text = encode(save())
  await orca.call('tavern.import.chunk', { id, chunk: text.slice(0, 10) })
  const editor = await preview(orca, encode({ ...save(), guild: { ...newGuild(), gold: 789 } }))
  assert.equal(editor.gold, 789)
  assert.ok((await orca.call('tavern.import.chunk', { id, chunk: text.slice(10) })).done)
  assert.ok((await orca.call('tavern.import.preview', { id })).valid)
  await orca.call('tavern.import.cancel', { id })
  assert.equal((await orca.call('tavern.import.confirm', { id: editor.id })).result, 'done')
  assert.equal((orca.stored.save as any).guild.gold, 789)
})

test('confirming one import invalidates another preview of the old progress', async () => {
  const orca = await start({}, { save: save() })
  const first = await preview(orca, encode(save()))
  const second = await preview(orca, encode(save()))
  assert.equal((await orca.call('tavern.import.confirm', { id: first.id })).result, 'done')
  assert.equal((await orca.call('tavern.import.confirm', { id: second.id })).result, 'stale')
})

test('abandoned imports are bounded and expire without changing progress', async (t) => {
  const orca = await start({}, { save: save() })
  const now = Date.now()
  const clock = t.mock.method(Date, 'now', () => now)
  const first = await preview(orca, encode(save()))
  for (let i = 0; i < 7; i++) await orca.call('tavern.import.start')
  const last = await preview(orca, encode(save()))
  assert.equal((await orca.call('tavern.import.confirm', { id: first.id })).result, 'stale')
  clock.mock.mockImplementation(() => now + 5 * 60_000)
  assert.equal((await orca.call('tavern.import.confirm', { id: last.id })).result, 'stale')
  assert.equal(orca.stored['backup.restore'], undefined)
})

test('portable activity round trips and rejects inconsistent checkpoints', async () => {
  const orca = await start({ w: [{ sessionId: 'a', terminalId: null, title: null, agent: 'agent', state: 'working', stateStartedAt: Date.now() }] })
  await orca.state()
  const saved = orca.stored.save as any
  assert.ok(saved.activity.rows.length)
  assert.deepEqual(decodeImport(encode(saved)), saved)
  const broken = structuredClone(saved)
  broken.activity.pending = []
  assert.equal(decodeImport(encode(broken)), null)
  broken.activity = { ...saved.activity, rows: [...saved.activity.rows, saved.activity.rows[0]] }
  assert.equal(decodeImport(encode(broken)), null)
})

test('polling activity and journal checkpoints does not stale an import preview', async (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const orca = await start({ w: [{ sessionId: 'a', terminalId: null, title: null, agent: 'agent', state: 'working', stateStartedAt: now }] })
  await orca.state()
  const p = await preview(orca, encode(save()))
  now += 70_000
  await orca.state()
  assert.equal((await orca.call('tavern.import.confirm', { id: p.id })).result, 'done')
})

test('portable prestige receipts accept only valid milestone counts', () => {
  const withReceipt = (value: unknown) => encode({ ...save(), guild: { ...newGuild(), prestige: { hero: value } } })
  for (const count of [1, 2, 3]) assert.ok(decodeImport(withReceipt(count)))
  for (const count of [0, -1, 1.5, 4, '1', null]) assert.equal(decodeImport(withReceipt(count)), null)
})
