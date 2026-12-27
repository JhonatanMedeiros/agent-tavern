import { hash } from './model.ts'
import { el } from './dom.ts'
import { taskHistory, localDay, type ActivityRow } from './task-history.ts'
import { waitingHeroes, type AvailableHero } from './ledger-pending.ts'
import { dailyReportView, dailySummary } from './daily-report.ts'
import { compareProjects } from './project-activity.ts'
import { heroPeriodTotals } from './work-time.ts'
import type { strings } from './i18n.ts'

export function ledgerView(t: ReturnType<typeof strings>, locale: string) {
  const root = el('section', 'page ledger')
  const box = el('div', 'box')
  const filters = el('div', 'ledger-filters')
  const period = document.createElement('select')
  const hero = document.createElement('select')
  const project = document.createElement('select')
  function field(label: string, select: HTMLSelectElement) {
    const wrapper = el('label')
    wrapper.append(el('span', '', label), select)
    filters.append(wrapper)
  }
  field(t.ledger.period, period); field(t.ledger.hero, hero); field(t.ledger.project, project)
  period.append(new Option(t.ledger.current, 'current'), new Option(t.ledger.previous, 'previous'))
  const note = el('p', 'dim', t.ledger.note)
  const result = el('div', 'ledger-result')
  box.append(el('h2', '', t.ledger.title), filters, note, result)
  const daily = dailyReportView(t)
  const dailyUnknown = el('p', 'dim', t.ledger.unknown)
  daily.root.append(dailyUnknown)
  root.append(box, daily.root)
  let rows: readonly ActivityRow[] = []
  let names = new Map<string, string>()
  let now = Date.now()
  let available: readonly AvailableHero[] = []
  let drawn = ''
  function options(select: HTMLSelectElement, values: [string, string][]) {
    const selected = select.value
    if (selected && !values.some(([key]) => key === selected)) {
      values = [...values, [selected, select.selectedOptions[0]?.textContent ?? selected]]
    }
    const signature = JSON.stringify(values)
    if (select.dataset.options === signature) return
    select.dataset.options = signature
    select.replaceChildren(new Option(t.ledger.all, ''), ...values.map(([key, name]) => new Option(name, key)))
    select.value = values.some(([key]) => key === selected) ? selected : ''
  }
  const label = (key: string) => names.get(key) ?? `${t.ledger.hero} #${hash(key).toString(36)}`
  function draw() {
    const date = new Date(now)
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - (date.getDay() + 6) % 7 - (period.value === 'previous' ? 7 : 0))
    const from = localDay(date.getTime())
    date.setDate(date.getDate() + 6)
    const to = localDay(date.getTime())
    const history = taskHistory(rows, {}, { from, to, heroKey: hero.value || undefined, projectKey: project.value || undefined })
    const periodRows = rows.filter(row => row.day >= from && row.day <= to)
    const key = JSON.stringify([history.rows, periodRows, [...names], from, to, localDay(now), hero.value, project.value, available])
    if (key === drawn) return
    drawn = key
    if (!history.rows.length) { daily.root.hidden = true; result.replaceChildren(el('p', 'dim', t.ledger.empty)); return }
    daily.root.hidden = false
    const latestDay = history.rows.reduce((day, row) => row.day > day ? row.day : day, '')
    const dailyRows = history.rows.filter(row => row.day === latestDay)
    const dayPending = waitingHeroes(rows.filter(row => row.day === latestDay), hero.value, project.value, latestDay === localDay(now) ? available : undefined)
    daily.render({ ...dailySummary(dailyRows, latestDay), pending: dayPending.count })
    dailyUnknown.hidden = dayPending.unknown === 0
    const current = period.value === 'current' ? available : undefined
    const pending = waitingHeroes(periodRows, hero.value, project.value, current)
    const number = (n: number) => n.toLocaleString(locale)
    const metrics = (completed: number, worked: number, waited: number, pending: number) => `${t.dailyReport.completed}: ${number(completed)} · ${t.dailyReport.worked}: ${t.lasting(worked)} · ${t.dailyReport.waited}: ${t.lasting(waited)} · ${t.ledger.pending}: ${number(pending)}`
    const totals = history.totals
    const nodes: HTMLElement[] = [el('p', '', metrics(totals.completed, totals.workedMs, totals.waitedMs, pending.count)), ...(pending.unknown ? [el('p', 'dim', t.ledger.unknown)] : []), el('h3', '', t.ledger.projects)]
    for (const p of compareProjects(history.rows)) nodes.push(el('p', 'ledger-line', `${p.projectName} (${p.projectKey}) — ${metrics(p.completed, p.workedMs, p.waitedMs, waitingHeroes(periodRows, hero.value, p.projectKey, current).count)}`))
    nodes.push(el('h3', '', t.ledger.heroes))
    for (const h of heroPeriodTotals(history.rows, from, to)) nodes.push(el('p', 'ledger-line', `${label(h.heroKey)} — ${t.dailyReport.worked}: ${t.lasting(h.workedMs)} · ${t.dailyReport.waited}: ${t.lasting(h.waitedMs)}`))
    result.replaceChildren(...nodes)
  }
  for (const control of [period, hero, project]) control.addEventListener('change', draw)
  return { root, render(activity: readonly ActivityRow[] | undefined, heroNames: Map<string, string>, at: number, visible: readonly AvailableHero[] = []) {
    rows = activity ?? []; names = heroNames; now = at; available = visible
    const heroes = new Map(rows.map(row => [row.heroKey, label(row.heroKey)]))
    const projects = new Map(rows.map(row => [row.projectKey, row.projectName]))
    options(hero, [...heroes].sort((a, b) => a[1].localeCompare(b[1])))
    options(project, [...projects].sort((a, b) => a[1].localeCompare(b[1])))
    draw()
  } }
}
