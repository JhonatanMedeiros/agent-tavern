import assert from 'node:assert/strict'
import { after, mock, test } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { start } from './fake-orca.ts'

after(deactivate)

test('shows a tool while it runs, and never stands in its way', async () => {
  let now = 1_000_000
  mock.method(Date, 'now', () => now)
  const agent = { terminalId: 't', title: null, agent: 'claude', state: 'working', stateStartedAt: now }
  const orca = await start({ w: [agent] })
  await orca.state()
  const doing = async () => (await orca.state()).heroes[0].activity
  const event = { terminalId: 't', tool: 'Bash', input: { command: 'do-not-keep' } }

  assert.equal(orca.hooks['agent.tool.before']!(event), undefined)
  assert.equal(await doing(), 'run')
  now += 5 * 60_000
  assert.equal(await doing(), 'run')
  orca.hooks['agent.tool.after']!(event)
  now += 10_000
  assert.equal(await doing(), 'run')
  now += 30_000
  assert.equal(await doing(), null)

  // A tool whose end is never reported does not last for ever.
  orca.hooks['agent.tool.before']!(event)
  now += 31 * 60_000
  assert.equal(await doing(), null)
  assert.ok(!JSON.stringify(orca.stored).includes('do-not-keep'))
})

import { accumulateActivity, emptyActivity, ACTIVITY_MAX_BYTES, ACTIVITY_MAX_ROWS, type ActivityObservation } from '../ui/activity.ts'

const local = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()
const observed = (overrides: Partial<ActivityObservation> = {}): ActivityObservation => ({
  id: 'delta-1', day: '2026-12-21', heroKey: 'hero', projectKey: 'project', projectName: 'Guild',
  observedAt: local(2026, 12, 21), workedMs: 100, waitedMs: 20, pending: 1, completions: ['task-1'], ...overrides
})

test('deduplicates observations and task identities across reconnects without mutating input', () => {
  const now = local(2026, 12, 22)
  const initial = emptyActivity()
  const first = accumulateActivity(initial, observed(), now)
  assert.deepEqual(initial, emptyActivity())
  assert.deepEqual(accumulateActivity(first, observed(), now), first)
  const second = accumulateActivity(first, observed({ id: 'delta-2', observedAt: local(2026, 12, 21) + 1, completions: ['task-1'], workedMs: 50, waitedMs: 0 }), now)
  assert.equal(second.rows[0]!.completed, 1)
  assert.equal(second.rows[0]!.workedMs, 150)
})

test('keeps same-name projects distinct and uses the latest pending observation', () => {
  const now = local(2026, 12, 22)
  let ledger = accumulateActivity(emptyActivity(), observed(), now)
  ledger = accumulateActivity(ledger, observed({ id: 'other', projectKey: 'other', completions: [], pending: 3 }), now)
  ledger = accumulateActivity(ledger, observed({ id: 'older', observedAt: local(2026, 12, 21, 10), completions: [], pending: 9 }), now)
  assert.equal(ledger.rows.length, 2)
  assert.equal(ledger.rows.find(r => r.projectKey === 'project')!.pending, 1)
  assert.equal(ledger.rows.find(r => r.projectKey === 'other')!.pending, 3)
})

test('accepts caller-split midnight deltas and retains current and previous week', () => {
  const now = local(2026, 12, 22)
  let ledger = accumulateActivity(emptyActivity(), observed({ id: 'before', day: '2026-12-20', workedMs: 10 }), now)
  ledger = accumulateActivity(ledger, observed({ id: 'after', day: '2026-12-21', workedMs: 15, completions: [] }), now)
  assert.deepEqual(ledger.rows.map(r => [r.day, r.workedMs]), [['2026-12-20', 10], ['2026-12-21', 15]])
  ledger = accumulateActivity(ledger, observed({ id: 'new', day: '2026-12-28', observedAt: local(2026, 12, 28), completions: [] }), local(2026, 12, 28))
  assert.deepEqual(ledger.rows.map(r => r.day), ['2026-12-21', '2026-12-28'])
})

test('rejects overlarge additions without losing receipts or exceeding bounds', () => {
  const now = local(2026, 12, 22)
  let ledger = accumulateActivity(emptyActivity(), observed(), now)
  const before = ledger
  ledger = accumulateActivity(ledger, observed({ id: 'huge', projectKey: 'huge', projectName: 'x'.repeat(ACTIVITY_MAX_BYTES), completions: [] }), now)
  assert.deepEqual(ledger, before)
  assert.ok(new TextEncoder().encode(JSON.stringify(ledger)).length <= ACTIVITY_MAX_BYTES)
  assert.ok(ledger.rows.length <= ACTIVITY_MAX_ROWS)
  assert.deepEqual(accumulateActivity(ledger, observed(), now), ledger)
})


test('worker accounts for sustained observed work and clears waiting on close', async () => {
  let now = local(2026, 12, 21, 23) + 59 * 60_000
  mock.method(Date, 'now', () => now)
  const agent = { terminalId: 'sustained', sessionId: 'session', title: null, agent: 'claude', state: 'working', stateStartedAt: now }
  const world = { workspace: [agent] }
  const orca = await start(world, {}, { workspace: { project: 'Project', projectId: 'project' } })
  await orca.state()
  for (let i = 0; i < 2100; i++) { now += 10_000; await orca.state() }
  let state = await orca.state()
  assert.equal(state.activity.reduce((n: number, r: any) => n + r.workedMs, 0), 21_000_000)
  assert.equal(state.activity.length, 2)
  agent.sessionId = 'reconnected'; now += 10_000; state = await orca.state()
  assert.equal(state.activity.reduce((n: number, r: any) => n + r.workedMs, 0), 21_000_000)
  agent.state = 'waiting'; agent.stateStartedAt = now
  now += 10_000; await orca.state()
  now += 10_000; state = await orca.state()
  assert.equal(state.activity.at(-1).pending, 1)
  agent.state = 'done'; agent.stateStartedAt = now
  now += 10_000; state = await orca.state()
  assert.equal(state.activity.at(-1).pending, 0)
  assert.equal(state.activity.reduce((n: number, r: any) => n + r.completed, 0), 1)
  assert.ok(orca.posts.every((size: number) => size < 256 * 1024))
  deactivate()
})

test('reopen keeps checkpoints and a replacement session does not fabricate a completion', async (t) => {
  let now = local(2026, 12, 21)
  t.mock.method(Date, 'now', () => now)
  const agent = { terminalId: 't', sessionId: 'first', title: null, agent: 'agent', state: 'working', stateStartedAt: now }
  const world = { w: [agent] }
  const orca = await start(world)
  await orca.state()
  now += 10_000; await orca.state()
  const saved = structuredClone(orca.stored)
  deactivate()
  const reopened = await start(world, saved)
  let state = await reopened.state()
  assert.equal(state.activity[0].workedMs, 10_000)
  agent.sessionId = 'replacement'; agent.state = 'done'; agent.stateStartedAt = now
  now += 10_000; state = await reopened.state()
  assert.equal(state.activity[0].completed, 0)
  agent.state = 'working'; agent.stateStartedAt = now
  now += 10_000; await reopened.state()
  agent.state = 'done'; agent.stateStartedAt = now
  now += 10_000; state = await reopened.state()
  assert.equal(state.activity[0].completed, 1)
  now += 10_000; state = await reopened.state()
  assert.equal(state.activity[0].completed, 1)
  deactivate()
})

test('does not fill unseen same-state transitions or session changes', async (t) => {
  let now = local(2026, 12, 21)
  t.mock.method(Date, 'now', () => now)
  const agent = { terminalId: 'continuity', sessionId: 'one', title: null, agent: 'agent', state: 'working', stateStartedAt: now }
  const orca = await start({ w: [agent] })
  await orca.state()
  now += 120_000; agent.stateStartedAt = now - 30_000
  let state = await orca.state()
  assert.equal(state.activity[0].workedMs, 30_000)
  agent.sessionId = 'two'; now += 10_000
  state = await orca.state()
  assert.equal(state.activity[0].workedMs, 30_000)
  agent.state = 'waiting'; agent.stateStartedAt = now + 5_000; now += 10_000
  state = await orca.state()
  assert.equal(state.activity[0].workedMs, 30_000)
  assert.equal(state.activity[0].waitedMs, 5_000)
  deactivate()
})

test('uses the state at midnight and dates late completion by its transition', async (t) => {
  const midnight = new Date(2026, 11, 21).getTime()
  let now = midnight - 20_000
  t.mock.method(Date, 'now', () => now)
  const agent = { terminalId: 'midnight', sessionId: 'one', title: null, agent: 'agent', state: 'working', stateStartedAt: now }
  const orca = await start({ w: [agent] })
  await orca.state()
  agent.state = 'waiting'; agent.stateStartedAt = midnight - 10_000; now = midnight + 10_000
  let state = await orca.state()
  assert.equal(state.activity.find((r: any) => r.day === '2026-12-20').pending, 1)
  assert.equal(state.activity.find((r: any) => r.day === '2026-12-20').waitedMs, 10_000)
  deactivate()
  now = midnight - 20_000
  agent.state = 'waiting'; agent.stateStartedAt = now
  const second = await start({ w: [agent] })
  await second.state()
  agent.state = 'done'; agent.stateStartedAt = midnight - 10_000; now = midnight + 10_000
  state = await second.state()
  const before = state.activity.find((r: any) => r.day === '2026-12-20')
  assert.equal(before.pending, 0)
  assert.equal(before.completed, 1)
  assert.equal(state.activity.find((r: any) => r.day === '2026-12-21').completed, 0)
  deactivate()
})
