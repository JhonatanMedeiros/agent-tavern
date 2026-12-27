import { test } from 'node:test'
import assert from 'node:assert/strict'
import { weeklyActivity, type WeeklyActivityRow } from '../ui/weekly-activity.ts'

const row = (day: string, heroKey = 'hero', projectKey = 'project', n = 1): WeeklyActivityRow => ({
  day, heroKey, projectKey, projectName: 'Name', completed: n, workedMs: n * 1000, waitedMs: n * 2000, pending: 99
})
const wednesday = new Date(2026, 11, 23, 12).getTime()

test('compares equivalent weekdays and stable identities, ignoring later weekdays and pending', () => {
  const result = weeklyActivity([
    row('2026-12-21', 'hero', 'project', 3), row('2026-12-14', 'hero', 'project', 1),
    row('2026-12-22', 'hero', 'project', 0), row('2026-12-15', 'hero', 'project', 2),
    row('2026-12-17', 'hero', 'project', 10), row('2026-12-23', 'other', 'project', 9)
  ], wednesday)!
  assert.deepEqual(result.current, { completed: 3, workedMs: 3000, waitedMs: 6000 })
  assert.deepEqual(result.previous, { completed: 3, workedMs: 3000, waitedMs: 6000 })
  assert.equal(result.days, 2)
  assert.equal(result.pairs, 2)
  assert.equal(result.partial, false)
})

test('missing baseline or a different identity is unknown, not zero', () => {
  assert.equal(weeklyActivity([row('2026-12-21')], wednesday), undefined)
  assert.equal(weeklyActivity([row('2026-12-21'), row('2026-12-14', 'other')], wednesday), undefined)
  assert.equal(weeklyActivity([row('2026-12-21'), row('2026-12-14', 'hero', 'other')], wednesday), undefined)
})

test('excludes the current day, which has no equivalent intraday cutoff', () => {
  assert.equal(weeklyActivity([row('2026-12-23'), row('2026-12-16')], wednesday), undefined)
  assert.equal(weeklyActivity([row('2026-12-21'), row('2026-12-14')], new Date(2026, 11, 21, 12).getTime()), undefined)
})

test('reports missing elapsed weekdays without treating them as zero', () => {
  const result = weeklyActivity([row('2026-12-21'), row('2026-12-14')], wednesday)!
  assert.equal(result.days, 1)
  assert.equal(result.partial, true)
})

test('reports unmatched identities even when each elapsed weekday has a match', () => {
  const base = [row('2026-12-21'), row('2026-12-14'), row('2026-12-22'), row('2026-12-15')]
  assert.equal(weeklyActivity([...base, row('2026-12-21', 'new')], wednesday)!.partial, true)
  assert.equal(weeklyActivity([...base, row('2026-12-15', 'hero', 'old')], wednesday)!.partial, true)
})
