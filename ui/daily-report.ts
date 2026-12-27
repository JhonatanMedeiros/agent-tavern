/** A daily summary of the activity ledger, independent of the absence report. */
import { el } from './dom.ts'
import type { strings } from './i18n.ts'

export type ActivityRow = { day: string; heroKey: string; projectKey: string; projectName: string; completed: number; workedMs: number; waitedMs: number; pending: number }
export type DailySummary = { day: string; recorded: boolean; completed: number; active: number; pending: number; workedMs: number; waitedMs: number }

/** Calendar arithmetic preserves the local day across daylight saving changes. */
export function reportDay(now: number, previous = false): string {
  const date = new Date(now)
  if (previous) date.setDate(date.getDate() - 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** Rows represent one latest observation per hero and project for a day. */
export function dailySummary(rows: readonly ActivityRow[] | undefined, day: string): DailySummary {
  const selected = (rows ?? []).filter((row) => row.day === day)
  return {
    day, recorded: selected.length > 0,
    active: new Set(selected.map((row) => row.heroKey)).size,
    completed: selected.reduce((n, row) => n + row.completed, 0),
    pending: selected.reduce((n, row) => n + row.pending, 0),
    workedMs: selected.reduce((n, row) => n + row.workedMs, 0),
    waitedMs: selected.reduce((n, row) => n + row.waitedMs, 0)
  }
}

/** Reusable view; the caller chooses the day and when to display it. */
export function dailyReportView(t: ReturnType<typeof strings>) {
  const root = el('section', 'box')
  const title = el('h3', '', t.dailyReport.title)
  const date = el('time')
  const content = el('div', 'sums')
  root.append(title, date, content)
  let drawn = ''
  function render(summary: DailySummary) {
    const key = JSON.stringify(summary)
    if (key === drawn) return
    drawn = key
    date.dateTime = summary.day
    date.textContent = summary.day
    if (!summary.recorded) {
      content.replaceChildren(el('p', 'dim', t.dailyReport.empty))
      return
    }
    const values: [string, string][] = [
      [t.dailyReport.completed, String(summary.completed)], [t.dailyReport.active, String(summary.active)],
      [t.dailyReport.pending, String(summary.pending)], [t.dailyReport.worked, t.lasting(summary.workedMs)],
      [t.dailyReport.waited, t.lasting(summary.waitedMs)]
    ]
    content.replaceChildren(...values.map(([label, value]) => {
      const box = el('div')
      box.append(el('b', '', value), el('span', '', label))
      return box
    }))
  }
  return { root, render }
}
