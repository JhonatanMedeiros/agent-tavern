import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compareProjects, type ActivityRow } from '../ui/project-activity.ts'

const row = (overrides: Partial<ActivityRow>): ActivityRow => ({ day: '2026-01-01', heroKey: 'h1', projectKey: 'a', projectName: 'Same', completed: 1, workedMs: 10, waitedMs: 5, pending: 1, ...overrides })

test('compares identities, sums observed work, and uses each hero’s latest pending snapshot', () => {
  const rows = [row({}), row({ day: '2026-01-02', completed: 2, pending: 0 }), row({ heroKey: 'h2', pending: 3 }), row({ projectKey: 'b', completed: 8, workedMs: 1, waitedMs: 100 })]
  const projects = compareProjects(rows)
  assert.deepEqual(projects.map(p => p.projectKey), ['b', 'a'])
  assert.deepEqual(projects[1], { projectKey: 'a', projectName: 'Same', completed: 4, workedMs: 30, waitedMs: 15, pending: 3 })
  assert.equal(compareProjects(rows, 'workedMs')[0]!.projectKey, 'a')
  assert.equal(compareProjects(rows, 'waitedMs')[0]!.projectKey, 'b')
  assert.deepEqual(compareProjects([]), [])
})
