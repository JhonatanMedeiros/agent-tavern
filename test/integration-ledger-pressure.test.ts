import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deactivate } from '../src/worker.ts'
import { fit } from '../src/store.ts'
import { validActivityLedger } from '../ui/activity.ts'
import { start } from './fake-orca.ts'
import { newGuild } from '../ui/rpg.ts'
import { newRoster } from '../ui/roster.ts'

const size = (value: unknown) => Buffer.byteLength(JSON.stringify(value))

test('diary pressure preserves activity across refresh and reopen', async (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const agent = { sessionId: 'first', terminalId: 'terminal', title: null, agent: 'agent', state: 'working', stateStartedAt: now }
  const world = { w: [agent] }
  const first = await start(world)
  await first.state()
  now += 10_000
  await first.state()
  const original = structuredClone(first.stored.save) as any
  const heroKey = Object.keys(original.journal)[0]!
  original.journal[heroKey].entries.push({ id: 'padding', at: now, mood: 'rest', quest: 'q'.repeat(220 * 1024), session: null })
  const trimmed = fit(original, new Set([heroKey]))
  assert.ok(size(trimmed) <= 220 * 1024)
  assert.deepEqual(trimmed.activity, original.activity)
  assert.equal(trimmed.journal[heroKey].entries.length, 0)
  deactivate()
  const reopened = await start(world, { save: trimmed })
  const state = await reopened.state()
  assert.equal(state.activity[0].workedMs, original.activity.rows[0].workedMs)
  now += 10_000
  const next = await reopened.state()
  assert.equal(next.activity[0].workedMs, original.activity.rows[0].workedMs + 10_000)
  assert.ok(reopened.posts.every((bytes: number) => bytes <= 256 * 1024))
  deactivate()
})

test('severe pressure trims oldest activity rows with their checkpoints', async () => {
  const first = await start({})
  const save = structuredClone(first.stored.save ?? { journal: {}, guild: (await first.state()).guild, roster: { heroes: {}, sessions: {} } }) as any
  deactivate()
  // A large unrelated value stands in for progress that must be retained ahead of metrics.
  save.guild.name = 'g'.repeat(220 * 1024 - size(save) - 450)
  const rows = ['2026-12-20', '2026-12-21', '2026-12-22'].map((day, i) => ({ day, heroKey: `hero${i}`, projectKey: 'project', projectName: 'project', completed: 1, workedMs: 1000, waitedMs: 0, pending: 0 }))
  save.activity = { rows, pending: rows.map(({ day, heroKey, projectKey }) => ({ day, heroKey, projectKey, at: 100 })), completions: rows.map(({ day, heroKey }) => ({ day, heroKey, id: `task-${heroKey}` })) }
  assert.ok(size(save) > 220 * 1024)
  const result = fit(save)
  assert.ok(size(result) <= 220 * 1024)
  assert.ok(result.activity!.rows.length > 0 && result.activity!.rows.length < rows.length)
  assert.equal(result.activity!.rows.at(-1)!.day, '2026-12-22')
  assert.ok(validActivityLedger(result.activity!))
  assert.equal(result.activity!.completions.length, 3)
})

test('screen keeps activity when trimming offscreen diaries makes room', async (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const world = { w: [{ sessionId: 's', terminalId: 't', title: null, agent: 'agent', state: 'working', stateStartedAt: now }] }
  const first = await start(world)
  await first.state()
  now += 10_000
  await first.state()
  const save = structuredClone(first.stored.save) as any
  const record = Object.values(save.journal)[0] as any
  save.journal.offscreen = { ...structuredClone(record), entries: [{ id: 'padding', at: now, mood: 'rest', quest: 'q'.repeat(205 * 1024), session: null }] }
  assert.ok(size(save) < 220 * 1024 && size(save) > 200 * 1024)
  deactivate()
  const reopened = await start(world, { save })
  const state = await reopened.state()
  assert.ok(size(state) <= 200 * 1024)
  assert.ok(state.activity.length > 0)
  assert.deepEqual(state.journal.offscreen.entries, [])
  assert.ok(reopened.posts.every((bytes: number) => bytes <= 256 * 1024))
  deactivate()
})

test('screen omits activity if even empty diaries cannot make it fit', async () => {
  const first = await start({})
  const state = await first.state()
  const save = structuredClone(first.stored.save ?? { journal: {}, guild: state.guild, roster: { heroes: {}, sessions: {} } }) as any
  deactivate()
  save.guild.name = 'g'.repeat(199 * 1024)
  const now = Date.now()
  const d = new Date(now)
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  save.activity = { rows: [{ day, heroKey: 'hero', projectKey: 'p', projectName: 'p'.repeat(5 * 1024), completed: 0, workedMs: 1000, waitedMs: 0, pending: 0 }], pending: [{ day, heroKey: 'hero', projectKey: 'p', at: now }], completions: [] }
  assert.ok(size(save) < 220 * 1024 && size(save) > 200 * 1024)
  const reopened = await start({}, { save })
  const result = await reopened.state()
  assert.deepEqual(result.activity, [])
  assert.ok(size(result) <= 200 * 1024)
  assert.ok(reopened.posts.every((bytes: number) => bytes <= 256 * 1024))
  deactivate()
})

test('expired activity is pruned and persisted with no heroes, including reopen and export', async (t) => {
  t.after(deactivate)
  let now = new Date(2026, 0, 5, 12).getTime()
  t.mock.method(Date, 'now', () => now)
  const activity = { rows: [{ day: '2026-01-05', heroKey: 'h', projectKey: 'p', projectName: 'P', completed: 1, workedMs: 10, waitedMs: 0, pending: 0 }], completions: [{ day: '2026-01-05', heroKey: 'h', id: 'q' }], pending: [{ day: '2026-01-05', heroKey: 'h', projectKey: 'p', at: now }] }
  const stored: Record<string, any> = { save: { journal: {}, guild: newGuild(), roster: newRoster(), activity } }
  const first = await start({}, stored)
  await first.state()
  now = new Date(2026, 1, 2, 12).getTime()
  const exported = await first.call('tavern.export')
  assert.deepEqual(JSON.parse(exported.chunk).save.activity, { rows: [], completions: [], pending: [] })
  assert.deepEqual(stored.save.activity, activity)
  await first.state()
  assert.deepEqual(stored.save.activity, { rows: [], completions: [], pending: [] })
  deactivate()
  stored.save.activity = activity
  const reopened = await start({}, stored)
  await reopened.state()
  assert.deepEqual(stored.save.activity, { rows: [], completions: [], pending: [] })
  deactivate()
})
