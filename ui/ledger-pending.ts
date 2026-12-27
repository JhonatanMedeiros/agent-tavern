import type { ActivityRow } from './task-history.ts'

export type AvailableHero = { key: string; state: string; clan?: { id: string } }

/** With a live screen snapshot, missing heroes have unknown current status. Without one,
 * same-day project moves have no ordering, so their historical status is unknown. */
export function waitingHeroes(rows: readonly ActivityRow[], heroKey = '', projectKey = '', available?: readonly AvailableHero[]): { count: number; unknown: number } {
  const latest = new Map<string, ActivityRow[]>()
  for (const row of rows) {
    const current = latest.get(row.heroKey)
    if (!current || row.day > current[0]!.day) latest.set(row.heroKey, [row])
    else if (row.day === current[0]!.day) current.push(row)
  }
  let count = 0, unknown = 0
  if (available) {
    const visible = new Map(available.map(hero => [hero.key, hero]))
    for (const [key, observations] of latest) {
      if ((heroKey && heroKey !== key) || visible.has(key)) continue
      if (!projectKey || observations.some(row => row.projectKey === projectKey)) unknown++
    }
    for (const hero of visible.values()) {
      if (heroKey && hero.key !== heroKey) continue
      if (!hero.clan) { if (!projectKey) unknown++; continue }
      if ((!projectKey || hero.clan.id === projectKey) && (hero.state === 'waiting' || hero.state === 'blocked')) count++
    }
    return { count, unknown }
  }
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
