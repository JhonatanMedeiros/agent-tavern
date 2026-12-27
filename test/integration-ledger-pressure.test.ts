import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deactivate } from '../src/worker.ts'
import { fit } from '../src/store.ts'
import { start } from './fake-orca.ts'

test('reopening after metric-first trimming does not replay dropped checkpoints or rewards', async (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const agent = { sessionId: 'first', terminalId: 'terminal', title: null, agent: 'agent', state: 'working', stateStartedAt: now }
  const world = { w: [agent] }
  const first = await start(world)
  await first.state()
  now += 10_000
  await first.state()
  const original = structuredClone(first.stored.save) as any
  assert.ok(original.activity.rows[0].workedMs > 0)
  const heroKey = Object.keys(original.journal)[0]!
  original.journal[heroKey].entries.push({ id: 'padding', at: now, mood: 'rest', quest: '', session: null })
  const baseline = structuredClone(original); delete baseline.activity
  original.journal[heroKey].entries.at(-1).quest = 'q'.repeat(220 * 1024 - Buffer.byteLength(JSON.stringify(baseline)) - 40)
  const trimmed = fit(original, new Set([heroKey]))
  assert.equal(trimmed.activity, undefined)
  assert.deepEqual(trimmed.journal, original.journal)
  const gold = trimmed.guild.gold
  deactivate()
  const reopened = await start(world, { save: trimmed })
  const state = await reopened.state()
  assert.equal(state.guild.gold, gold)
  assert.deepEqual(state.activity, [])
  assert.ok(Buffer.byteLength(JSON.stringify(state)) <= 200 * 1024)
  assert.ok(state.activity.every((row: any) => row.workedMs === 0 && row.completed === 0))
  now += 10_000
  const next = await reopened.state()
  assert.equal(next.guild.gold, gold)
  assert.ok(next.activity.reduce((sum: number, row: any) => sum + row.workedMs, 0) <= 10_000)
  assert.ok(reopened.posts.every((bytes: number) => bytes <= 256 * 1024))
  deactivate()
})
