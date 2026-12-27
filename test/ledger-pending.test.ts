import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { waitingHeroes } from '../ui/ledger-pending.ts'

const row = (day: string, heroKey: string, projectKey: string, pending: number) => ({ day, heroKey, projectKey, pending, projectName: projectKey, completed: 0, workedMs: 0, waitedMs: 0 })
test('waiting heroes use the latest project, and same-day moves remain unknown', () => {
  const rows = [row('2026-01-01', 'a', 'old', 1), row('2026-01-02', 'a', 'new', 0), row('2026-01-02', 'b', 'old', 1), row('2026-01-02', 'b', 'new', 1), row('2026-01-01', 'c', 'old', 3)]
  assert.deepEqual(waitingHeroes(rows), { count: 1, unknown: 1 })
  assert.deepEqual(waitingHeroes(rows, '', 'old'), { count: 1, unknown: 1 })
  assert.deepEqual(waitingHeroes(rows, 'a', 'old'), { count: 0, unknown: 0 })
})

test('current pending uses visible status and marks missing heroes unknown', () => {
  const rows = [row('2026-01-01', 'a', 'old', 1), row('2026-01-01', 'b', 'old', 1)]
  const available = [{ key: 'a', state: 'working', clan: { id: 'new' } }, { key: 'c', state: 'waiting', clan: { id: 'new' } }]
  assert.deepEqual(waitingHeroes(rows, '', '', available), { count: 1, unknown: 1 })
  assert.deepEqual(waitingHeroes(rows, '', 'old', available), { count: 0, unknown: 1 })
  assert.deepEqual(waitingHeroes(rows, '', 'new', available), { count: 1, unknown: 0 })
  assert.deepEqual(waitingHeroes(rows, 'a', '', available), { count: 0, unknown: 0 })
})
