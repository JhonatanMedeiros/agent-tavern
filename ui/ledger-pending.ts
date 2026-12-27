import type { ActivityRow } from './task-history.ts'

/** Same-day project moves have no ordering, so their waiting status is unknown. */
export function waitingHeroes(rows: readonly ActivityRow[], heroKey = '', projectKey = ''): { count: number; unknown: number } {
  const latest = new Map<string, ActivityRow[]>()
  for (const row of rows) {
    const current = latest.get(row.heroKey)
    if (!current || row.day > current[0]!.day) latest.set(row.heroKey, [row])
    else if (row.day === current[0]!.day) current.push(row)
  }
  let count = 0, unknown = 0
  for (const [key, observations] of latest) {
    if (heroKey && key !== heroKey) continue
    if (new Set(observations.map(row => row.projectKey)).size > 1) {
      if (!projectKey || observations.some(row => row.projectKey === projectKey)) unknown++
      continue
    }
    const row = observations[0]!
    if ((!projectKey || row.projectKey === projectKey) && row.pending > 0) count++
  }
  return { count, unknown }
}
