/** Daily observations do not establish coverage for missing heroes, projects or days. */
export type WeeklyActivityRow = {
  day: string; heroKey: string; projectKey: string; projectName: string
  completed: number; workedMs: number; waitedMs: number; pending: number
}
type Totals = { completed: number; workedMs: number; waitedMs: number }
export type WeeklyComparison = { current: Totals; previous: Totals; days: number; pairs: number; partial: boolean }

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const empty = (): Totals => ({ completed: 0, workedMs: 0, waitedMs: 0 })

/** Compare the same local weekdays and stable identities, through yesterday. Today has no equivalent intraday cutoff. Missing rows are unknown. */
export function weeklyActivity(rows: readonly WeeklyActivityRow[], now: number): WeeklyComparison | undefined {
  const today = new Date(now)
  if (!Number.isFinite(today.getTime())) return undefined
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7), 12)
  const days = (today.getDay() + 6) % 7
  const current = empty(), previous = empty()
  let pairs = 0, covered = 0, unmatched = false
  for (let offset = 0; offset < days; offset++) {
    const date = new Date(monday); date.setDate(date.getDate() + offset)
    const prior = new Date(date); prior.setDate(prior.getDate() - 7)
    const a = rows.filter(row => row.day === dayKey(date))
    const b = rows.filter(row => row.day === dayKey(prior))
    let matched = 0
    for (const row of a) {
      const other = b.find(x => x.heroKey === row.heroKey && x.projectKey === row.projectKey)
      if (!other) { unmatched = true; continue }
      for (const field of ['completed', 'workedMs', 'waitedMs'] as const) {
        current[field] += row[field]; previous[field] += other[field]
      }
      pairs++; matched++
    }
    if (b.some(row => !a.some(x => x.heroKey === row.heroKey && x.projectKey === row.projectKey))) unmatched = true
    if (matched) covered++
  }
  return pairs ? { current, previous, days: covered, pairs, partial: covered < days || unmatched } : undefined
}
