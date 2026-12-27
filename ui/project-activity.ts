/** Project comparisons over the activity rows that were actually observed. */
import { el } from './dom.ts'

export type ActivityRow = { day: string; heroKey: string; projectKey: string; projectName: string; completed: number; workedMs: number; waitedMs: number; pending: number }
export type ProjectMetric = 'completed' | 'workedMs' | 'waitedMs'
export type ProjectActivity = { projectKey: string; projectName: string; completed: number; workedMs: number; waitedMs: number; pending: number }

/** Pending is a snapshot, so use each hero's latest observation, not a sum of days. */
export function compareProjects(rows: readonly ActivityRow[], sort: ProjectMetric = 'completed'): ProjectActivity[] {
  const projects = new Map<string, ProjectActivity>()
  const latest = new Map<string, Map<string, ActivityRow>>()
  for (const row of rows) {
    let project = projects.get(row.projectKey)
    if (!project) {
      project = { projectKey: row.projectKey, projectName: row.projectName, completed: 0, workedMs: 0, waitedMs: 0, pending: 0 }
      projects.set(row.projectKey, project)
    }
    project.completed += row.completed
    project.workedMs += row.workedMs
    project.waitedMs += row.waitedMs
    let heroes = latest.get(row.projectKey)
    if (!heroes) { heroes = new Map(); latest.set(row.projectKey, heroes) }
    const previous = heroes.get(row.heroKey)
    if (!previous || row.day > previous.day) heroes.set(row.heroKey, row)
  }
  for (const [key, heroes] of latest) for (const row of heroes.values()) projects.get(key)!.pending += row.pending
  return [...projects.values()].sort((a, b) => b[sort] - a[sort] || a.projectKey.localeCompare(b.projectKey))
}

export type ProjectActivityLabels = { completed: string; workedMs: string; waitedMs: string; pending: string; empty: string }
/** The caller supplies localized labels and controls the selected sort. */
export function projectActivityView(labels: ProjectActivityLabels, locale: string) {
  const root = el('div', 'box')
  let last = ''
  function render(rows: readonly ActivityRow[], sort: ProjectMetric) {
    const projects = compareProjects(rows, sort)
    const signature = JSON.stringify([projects, sort])
    if (signature === last) return
    last = signature
    if (!projects.length) { root.replaceChildren(el('p', 'dim', labels.empty)); return }
    const names = new Map<string, number>()
    for (const project of projects) names.set(project.projectName, (names.get(project.projectName) ?? 0) + 1)
    const list = el('div', 'told')
    for (const project of projects) {
      const row = el('div', 'item')
      const info = el('span', 'info')
      const name = (names.get(project.projectName) ?? 0) > 1 ? `${project.projectName} (${project.projectKey})` : project.projectName
      const number = (n: number) => n.toLocaleString(locale)
      info.append(el('b', '', name), el('small', '', `${labels.completed}: ${number(project.completed)} · ${labels.workedMs}: ${number(project.workedMs)} ms · ${labels.waitedMs}: ${number(project.waitedMs)} ms · ${labels.pending}: ${number(project.pending)}`))
      row.append(info)
      list.append(row)
    }
    root.replaceChildren(list)
  }
  return { root, render }
}
