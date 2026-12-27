import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dailySummary, reportDay, type ActivityRow } from '../ui/daily-report.ts'

const row = (overrides: Partial<ActivityRow> = {}): ActivityRow => ({ day: '2026-01-01', heroKey: 'hero', projectKey: 'project', projectName: 'Guild', completed: 2, workedMs: 100, waitedMs: 20, pending: 1, ...overrides })

test('summarizes only the selected day and counts stable heroes once across projects', () => {
  const rows = [row(), row({ projectKey: 'other', completed: 3, pending: 2 }), row({ day: '2026-01-02', completed: 99 })]
  assert.deepEqual(dailySummary(rows, '2026-01-01'), { day: '2026-01-01', recorded: true, completed: 5, active: 1, pending: 3, workedMs: 200, waitedMs: 40 })
  assert.equal(dailySummary(rows, '2026-01-02').completed, 99)
  assert.equal(dailySummary(undefined, '2026-01-03').recorded, false)
})

test('previous day crosses year boundaries in local time', () => {
  const now = new Date(2026, 0, 1, 0, 5).getTime()
  assert.equal(reportDay(now), '2026-01-01')
  assert.equal(reportDay(now, true), '2025-12-31')
})
