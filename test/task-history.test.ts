import { test } from 'node:test'
import assert from 'node:assert/strict'
import { taskHistory, localDay, type ActivityRow } from '../ui/task-history.ts'

const row = (day: string, heroKey: string, projectKey: string, completed: number): ActivityRow => ({ day, heroKey, projectKey, projectName: projectKey, completed, workedMs: 100, waitedMs: 20, pending: 1 })
const journal = { h: { quests: 4, seen: 0, entries: [{ id: 'x', at: new Date(2025, 0, 2, 12).getTime(), mood: 'rest' as const, quest: 'task' }] } }
test('filters inclusive dates and stable project and hero identities consistently', () => {
  const result = taskHistory([row('2025-01-02', 'h', 'p', 2), row('2025-01-02', 'h', 'q', 3), row('2025-01-03', 'h', 'p', 5), row('2025-01-02', 'other', 'p', 7)], journal, { from: '2025-01-02', to: '2025-01-02', projectKey: 'p', heroKey: 'h' })
  assert.equal(result.rows.length, 1)
  assert.deepEqual(result.totals, { completed: 2, workedMs: 100, waitedMs: 20, pending: 1 })
  assert.deepEqual(result.events, [])
})
test('preserves partial diary observations without inventing totals or missing days', () => {
  const result = taskHistory(undefined, journal, { from: '2025-01-01', to: '2025-01-03' })
  assert.equal(result.events.length, 1)
  assert.equal(result.events[0]!.day, '2025-01-02')
  assert.equal(result.totals.completed, 0)
  assert.equal(taskHistory([], journal, { from: '2025-01-03', to: '2025-01-04' }).hasData, false)
  assert.equal(localDay(new Date(2025, 0, 2, 12).getTime()), '2025-01-02')
})
