/** The yard of the guild: five plots, what stands on them and the work under way. */
import { benchView } from './bench.ts'
import { el, paint, wear } from './dom.ts'
import { type ForgedId, FORGED_IDS, makeable } from './gear.ts'
import type { strings } from './i18n.ts'
import type { Guild } from './rpg.ts'
import { MAX_LEVEL, WORK_IDS, type WorkId, effectAt, levelOf, stageOf } from './works.ts'

// The front corner of each plot and the width of its building, in percentages of assets/yard.webp.
const PLOTS: Record<WorkId, [x: number, y: number, width: number]> = {
  forge: [26.6, 49.5, 21],
  library: [72.9, 48, 20],
  stable: [26.7, 74.8, 21.5],
  garden: [72.4, 69.4, 21.5],
  bell: [53.8, 84.1, 13.5]
}
const SITE_WIDTH = 21.5
// The greatest ones are taller, and would hide one another on the plots of the others.
const GREAT: Partial<typeof PLOTS> = { library: [72.9, 45.5, 18.5], garden: [72.4, 70.4, 19] }
const plotOf = (id: WorkId, level: number) => (level >= MAX_LEVEL && GREAT[id]) || PLOTS[id]

/** Each level has a drawing of its own. */
export const yardArt = (id: WorkId | 'site', level = 1) => `../assets/work-${id}${level > 1 ? `-${level}` : ''}.webp`

export function yardView(t: ReturnType<typeof strings>, actions: { build(id: WorkId): void; smith(item: ForgedId): void }) {
  const root = el('div', 'scene yard')
  const background = el('img', 'bg')
  background.src = '../assets/yard.webp'
  background.alt = ''
  root.append(background)
  let selected: WorkId | null = null
  let last: { guild: Guild; present: string[] } | null = null

  const plots = WORK_IDS.map((id) => {
    const [x, y] = PLOTS[id]
    const button = el('button', 'plot')
    const picture = el('img')
    picture.alt = ''
    const label = el('span', 'label')
    const name = el('b')
    const flags = el('span', 'flags')
    const todo = el('span', 'todo')
    const note = el('small')
    label.append(name, flags, todo, note)
    button.append(picture)
    Object.assign(button.style, { left: `${x}%`, top: `${y}%`, zIndex: String(Math.round(y)) })
    Object.assign(label.style, { left: `${x}%`, top: `${y}%` })
    // Beside its plot, not inside, or the building in front would cover it. The button has the words.
    label.ariaHidden = 'true'
    label.onclick = button.onclick = () => {
      selected = id
      if (last) render(last.guild, last.present)
    }
    root.append(button, label)
    return { id, button, label, picture, name, flags, todo, note }
  })

  const about = el('div', 'box work')
  const portrait = el('img')
  portrait.alt = ''
  const title = el('b')
  const what = el('span', 'dim')
  const words = el('div', 'info')
  words.append(title, what)
  const top = el('div', 'top')
  top.append(portrait, words)
  const change = el('div', 'change')
  const [before, after] = [el('div'), el('div', 'better')]
  change.append(before, el('span', '', '➜'), after)
  const bar = el('span', 'bar')
  const fill = el('i')
  bar.append(fill)
  const note = el('span', 'dim')
  const act = el('button', 'price')
  act.onclick = () => selected && actions.build(selected)
  const end = el('div', 'end')
  end.append(note, act)
  about.append(top, change, bar, end)
  const bench = benchView(t, actions)
  const page = el('div', 'page')
  page.append(about, bench.root)

  const state = (box: HTMLElement, id: WorkId, level: number, when: string) =>
    {
      const look = `${id}:${level}:${when}`
      // The same again is left alone, or the drawing would load on every refresh.
      if (box.dataset.look === look) return
      box.dataset.look = look
      const picture = el('img')
      picture.alt = ''
      if (level) picture.src = yardArt(id, level)
      else picture.className = 'none'
      box.replaceChildren(picture, el('span', 'dim', when), el('strong', '', level ? t.effect[id](effectAt(id, level)) : t.nothingYet))
    }

  function render(guild: Guild, present: string[]) {
    last = { guild, present }
    const { building } = guild
    const toForge = FORGED_IDS.reduce((sum, id) => sum + makeable(guild, id, present), 0)
    selected ??= building?.id ?? 'forge'
    const night = new Date().getHours()
    root.classList.toggle('night', night >= 18 || night < 6)
    for (const plot of plots) {
      const level = levelOf(guild, plot.id)
      const busy = building?.id === plot.id
      plot.picture.hidden = !level && !busy
      if (level || busy) wear(plot.picture, busy ? yardArt('site') : yardArt(plot.id, level))
      const [x, y, width] = plotOf(plot.id, busy ? 1 : level)
      Object.assign(plot.button.style, { left: `${x}%`, top: `${y}%`, width: `${busy ? SITE_WIDTH : width}%` })
      const style = `${busy ? ' busy' : level ? '' : ' free'}${plot.id === selected ? ' selected' : ''}`
      plot.button.className = `plot${style}`
      plot.label.className = `label${style}`
      plot.button.setAttribute('aria-pressed', String(plot.id === selected))
      const [name] = t.works[plot.id]
      plot.name.textContent = level || busy ? name : `+ ${name}`
      if (plot.flags.children.length !== level) plot.flags.replaceChildren(...Array.from({ length: level }, () => el('i')))
      plot.todo.textContent = plot.id === 'forge' && toForge ? t.toForge(toForge) : ''
      plot.note.textContent = busy ? t.raised(building.wins, stageOf(guild, plot.id)!.wins) : ''
      plot.button.setAttribute('aria-label', [name, t.stage(level), plot.todo.textContent, plot.note.textContent].filter(Boolean).join(', '))
    }

    const level = levelOf(guild, selected)
    const stage = stageOf(guild, selected)
    const busy = building?.id === selected
    wear(portrait, busy ? yardArt('site') : yardArt(selected, Math.max(1, level)))
    title.textContent = busy ? t.inWorks(t.works[selected][0]) : t.works[selected][0]
    what.textContent = t.works[selected][1]
    state(before, selected, level, level ? t.stage(level) : t.today)
    change.classList.toggle('done', !stage)
    if (stage) state(after, selected, level + 1, t.stage(level + 1))
    bar.hidden = !busy
    if (busy) fill.style.width = `${(building.wins / stage!.wins) * 100}%`
    note.textContent = !stage ? t.finest
      : busy ? t.toGo(stage.wins - building.wins)
      : building ? t.otherWork(t.works[building.id][0])
      : t.workLasts(stage.wins)
    act.hidden = !stage || busy
    if (stage) {
      const short = stage.price - guild.gold
      act.disabled = !!building || short > 0
      paint(act, short > 0 && !building ? t.short(short) : `${level ? t.improve : t.construct} · ${stage.price} 🪙`)
    }
    bench.render(guild, present)
    if (selected !== 'forge') bench.root.hidden = true
  }

  return { root, page, render }
}
