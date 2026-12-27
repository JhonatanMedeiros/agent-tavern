/** Bounded local aggregates. Callers supply already split, observed intervals, never tool data. */
export type ActivityRow = {
  day: string; heroKey: string; projectKey: string; projectName: string
  completed: number; workedMs: number; waitedMs: number; pending: number
}

export type ActivityObservation = {
  /** Opaque caller label; row timestamps provide replay protection. */
  id: string
  day: string
  heroKey: string
  projectKey: string
  projectName: string
  observedAt: number
  workedMs: number
  waitedMs: number
  pending: number
  /** Stable task identities, independent of session. */
  completions: string[]
}

type Completion = { day: string; heroKey: string; id: string }
type Pending = { day: string; heroKey: string; projectKey: string; at: number }
export type ActivityLedger = { rows: ActivityRow[]; completions: Completion[]; pending: Pending[] }
export const ACTIVITY_MAX_ROWS = 512
export const ACTIVITY_MAX_BYTES = 96 * 1024
export const emptyActivity = (): ActivityLedger => ({ rows: [], completions: [], pending: [] })
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length
const dayAt = (at: number) => {
  const d = new Date(at)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const validDay = (day: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]
  return dayAt(new Date(y, m - 1, d, 12).getTime()) === day
}
const finite = (n: number) => Number.isSafeInteger(n) && n >= 0
const same = (a: { day: string; heroKey: string; projectKey: string }, b: { day: string; heroKey: string; projectKey: string }) => a.day === b.day && a.heroKey === b.heroKey && a.projectKey === b.projectKey

function retentionStart(now: number): string | null {
  if (!Number.isFinite(now)) return null
  const date = new Date(now)
  if (!Number.isFinite(date.getTime())) return null
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7) - 7)
  return dayAt(date.getTime())
}

/** Retain the current and previous calendar week, even when there are no observations. */
export function pruneActivity(ledger: ActivityLedger, now: number): ActivityLedger {
  const first = retentionStart(now)
  if (!first) return ledger
  const today = dayAt(now)
  const keep = (day: string) => day >= first && day <= today
  return {
    rows: ledger.rows.filter(x => keep(x.day)),
    completions: ledger.completions.filter(x => keep(x.day)), pending: ledger.pending.filter(x => keep(x.day))
  }
}

/**
 * Rejected observations leave the retained ledger unchanged, including when the cap is reached.
 * Each row accepts only a strictly newer timestamp; deltas cover time after its checkpoint.
 */
export function accumulateActivity(ledger: ActivityLedger, observation: ActivityObservation, now: number): ActivityLedger {
  const base = pruneActivity(ledger, now)
  const o = observation
  const first = retentionStart(now)
  if (!first || !validDay(o.day) || o.day < first || o.day > dayAt(now) || !o.id || !o.heroKey || !o.projectKey || !o.projectName ||
      !finite(o.observedAt) || o.observedAt > now || !finite(o.workedMs) || !finite(o.waitedMs) ||
      !finite(o.pending) || !Array.isArray(o.completions) || o.completions.some(id => typeof id !== 'string' || !id)) return base
  const checkpoint = base.pending.find(p => same(p, o))
  if (checkpoint && o.observedAt <= checkpoint.at) return base
  const existing = base.rows.find(r => same(r, o))
  if (!existing && base.rows.length >= ACTIVITY_MAX_ROWS) return base
  const completions = [...base.completions]
  let completed = 0
  for (const id of o.completions) {
    if (completions.some(c => c.heroKey === o.heroKey && c.id === id)) continue
    completions.push({ day: o.day, heroKey: o.heroKey, id })
    completed++
  }
  const previousPending = base.pending.find(p => same(p, o))
  const latest = !previousPending || o.observedAt > previousPending.at
  const row: ActivityRow = {
    day: o.day, heroKey: o.heroKey, projectKey: o.projectKey,
    projectName: latest ? o.projectName : existing?.projectName ?? o.projectName,
    completed: (existing?.completed ?? 0) + completed,
    workedMs: (existing?.workedMs ?? 0) + o.workedMs,
    waitedMs: (existing?.waitedMs ?? 0) + o.waitedMs,
    pending: latest ? o.pending : existing?.pending ?? 0
  }
  if (![row.completed, row.workedMs, row.waitedMs].every(finite)) return base
  const next: ActivityLedger = {
    rows: [...base.rows.filter(r => !same(r, o)), row],
    completions,
    pending: latest ? [...base.pending.filter(p => !same(p, o)), { day: o.day, heroKey: o.heroKey, projectKey: o.projectKey, at: o.observedAt }] : base.pending
  }
  return bytes(next) <= ACTIVITY_MAX_BYTES ? next : base
}

/** Validate the invariants required to resume a portable ledger without replaying deltas. */
export function validActivityLedger(value: ActivityLedger): boolean {
  if (value.rows.length > ACTIVITY_MAX_ROWS || bytes(value) > ACTIVITY_MAX_BYTES) return false
  const rowKeys = new Set<string>()
  for (const row of value.rows) {
    const key = JSON.stringify([row.day, row.heroKey, row.projectKey])
    if (!validDay(row.day) || !row.heroKey || !row.projectKey || !row.projectName ||
        ![row.completed, row.workedMs, row.waitedMs, row.pending].every(finite) || row.pending > 1 || rowKeys.has(key)) return false
    rowKeys.add(key)
  }
  const checkpoints = new Set<string>()
  for (const point of value.pending) {
    const key = JSON.stringify([point.day, point.heroKey, point.projectKey])
    if (!rowKeys.has(key) || checkpoints.has(key) || !finite(point.at)) return false
    checkpoints.add(key)
  }
  if (checkpoints.size !== rowKeys.size) return false
  const completions = new Set<string>()
  for (const completion of value.completions) {
    const key = JSON.stringify([completion.heroKey, completion.id])
    if (!validDay(completion.day) || !completion.heroKey || !completion.id || completions.has(key)) return false
    completions.add(key)
  }
  return true
}
