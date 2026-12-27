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
