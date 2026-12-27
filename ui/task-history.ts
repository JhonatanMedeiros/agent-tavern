/** Daily observations are bounded by the saved activity and diary, both of which may be trimmed. */
import type { Journal, Entry } from './model.ts'

export type ActivityRow = { day: string; heroKey: string; projectKey: string; projectName: string; completed: number; workedMs: number; waitedMs: number; pending: number }
export type HistoryFilter = { from: string; to: string; projectKey?: string; heroKey?: string }
export type HistoryEvent = { heroKey: string; day: string; entry: Entry }
export type History = { rows: ActivityRow[]; events: HistoryEvent[]; totals: { completed: number; workedMs: number; waitedMs: number; pending: number }; hasData: boolean }

export function localDay(at: number): string {
  const d = new Date(at)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Diary rest lines are observations, not necessarily completed tasks, and have no project identity. */
export function taskHistory(activity: readonly ActivityRow[] | undefined, journal: Journal, filter: HistoryFilter): History {
  const inRange = (day: string) => day >= filter.from && day <= filter.to
  const rows = (activity ?? []).filter(row => inRange(row.day) && (!filter.projectKey || row.projectKey === filter.projectKey) && (!filter.heroKey || row.heroKey === filter.heroKey)).slice().sort((a, b) => b.day.localeCompare(a.day) || a.projectKey.localeCompare(b.projectKey) || a.heroKey.localeCompare(b.heroKey))
  // A journal line has no stable project key, so it cannot be attributed to a project.
  const events = filter.projectKey ? [] : Object.entries(journal).flatMap(([heroKey, record]) =>
    filter.heroKey && filter.heroKey !== heroKey ? [] : record.entries.filter(entry => entry.mood === 'rest' && Number.isFinite(entry.at)).map(entry => ({ heroKey, day: localDay(entry.at), entry })).filter(event => inRange(event.day))
  ).sort((a, b) => b.entry.at - a.entry.at)
  const totals = rows.reduce((sum, row) => ({ completed: sum.completed + row.completed, workedMs: sum.workedMs + row.workedMs, waitedMs: sum.waitedMs + row.waitedMs, pending: sum.pending }), { completed: 0, workedMs: 0, waitedMs: 0, pending: 0 })
  const latest = new Set<string>()
  for (const row of rows) {
    const key = JSON.stringify([row.heroKey, row.projectKey])
    if (!latest.has(key)) { latest.add(key); totals.pending += row.pending }
  }
  return { rows, events, totals, hasData: rows.length > 0 || events.length > 0 }
}

/** Labels and formatting are supplied by the caller's locale. */
export type HistoryStrings = { empty: string; totals: (totals: History['totals']) => string; row: (row: ActivityRow) => string; event: (event: HistoryEvent) => string }
export function taskHistoryView(t: HistoryStrings) {
  const root = document.createElement('div')
  root.className = 'box'
  let previous = ''
  return { root, render(history: History) {
    const key = JSON.stringify(history)
    if (key === previous) return
    previous = key
    root.replaceChildren()
    const line = (text: string) => { const p = document.createElement('p'); p.textContent = text; root.append(p) }
    if (!history.hasData) { line(t.empty); return }
    if (history.rows.length) line(t.totals(history.totals))
    history.rows.forEach(row => line(t.row(row)))
    history.events.forEach(event => line(t.event(event)))
  } }
}
