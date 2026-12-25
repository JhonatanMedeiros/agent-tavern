/** The innkeeper's corner: what happened while you were away, and the diary of the guild. */
import { arrange, el, heroArt, paint, wear } from './dom.ts'
import { dayOf } from './goals.ts'
import { wayTo } from './head.ts'
import type { strings } from './i18n.ts'
import { type Hero, type Journal, level, xpOf } from './model.ts'
import type { Guild } from './rpg.ts'
import { effectAt } from './works.ts'
import { tripWords } from './victory.ts'
import { yardArt } from './yard.ts'
import { type Filter, type Line, type Report, type Span, entryOf, linesOf } from './report.ts'

const MAX_ROWS = 5
const MAX_LINES = 10
const HOUR_MS = 60 * 60_000
type Texts = ReturnType<typeof strings>
type Names = Map<string, string>

export function reportView(t: Texts, actions: { go(key: string): void; close(): void }) {
  const root = el('div', 'box report')
  root.setAttribute('role', 'status')
  const title = el('h3')
  const away = el('small')
  title.append(paint(el('span'), t.keeper), away)
  const words = el('p', 'say')
  const sums = el('div', 'sums')
  const sum = (label: string) => {
    const box = el('div')
    const value = el('b')
    box.append(value, el('span', '', label))
    sums.append(box)
    return value
  }
  const [wins, gold, calls] = [sum(t.sums.wins), sum(t.sums.gold), sum(t.sums.calls)]
  const list = el('div', 'told')
  const rest = el('p', 'dim')
  const close = el('button', 'demo', t.enter)
  close.onclick = actions.close
  const end = el('div', 'end')
  end.append(rest, close)
  root.append(title, words, sums, list, end)

  // Kept between drawings, or a click could fall on a button just replaced.
  const rows = new Map<string, ReturnType<typeof newRow>>()
  const finished = new Map<string, HTMLElement>()
  function newRow(key: string) {
    const row = el('div')
    const img = el('img', 'portrait')
    img.alt = ''
    const info = el('span', 'info')
    const what = el('span')
    const about = el('small', 'dim')
    info.append(what, about)
    const go = el('button', 'demo go')
    go.onclick = () => actions.go(key)
    row.append(img, info, go)
    return { row, img, what, about, go }
  }
  function draw(id: string, hero: Hero, xp: number, kind: string, what: string, about: string, names: Names, here: string | null) {
    let r = rows.get(id)
    if (!r) rows.set(id, (r = newRow(hero.key)))
    const name = names.get(hero.key) ?? hero.name
    r.row.className = `deed ${kind}`
    wear(r.img, heroArt(hero, xp, kind === 'help' ? 'help' : null))
    r.what.replaceChildren(el('b', '', name), ` ${what}`)
    r.about.textContent = about
    const way = wayTo(t, hero, here, kind === 'help')
    r.go.textContent = way.short
    r.go.title = way.long
    r.go.classList.toggle('arrived', way.arrived)
    r.go.setAttribute('aria-label', `${r.go.title}: ${name}`)
    return r.row
  }

  function render(report: Report | null, span: Span | null, journal: Journal, names: Names, now: number, here: string | null) {
    root.hidden = !report || !span
    if (!report || !span) return
    const first = report.calls[0]
    away.textContent = t.away(t.time(span.until - span.from))
    words.textContent = t.welcome(report.calls.length, first ? (names.get(first.key) ?? first.name) : '')
    wins.textContent = String(report.wins)
    gold.textContent = `+${report.gold}`
    calls.textContent = String(report.calls.length)
    const farewells = report.trips.map(({ kind, hero }) => () => {
      const id = `${kind}:${hero.key}`
      let row = finished.get(id)
      if (!row) {
        row = el('div', kind === 'legend' ? 'deed lord' : 'deed away')
        const img = el('img', 'portrait')
        img.src = heroArt(hero, hero.xp)
        img.alt = ''
        const info = el('span', 'info')
        const [title, note] = tripWords(t, kind, hero)
        info.append(el('b', '', title), el('small', 'dim', note))
        row.append(img, info)
        finished.set(id, row)
      }
      return row
    })
    const legends = farewells.filter((_, i) => report.trips[i]!.kind === 'legend')
    const told = [
      ...report.calls.map((hero) => () =>
        draw(`help:${hero.key}`, hero, xpOf(journal[hero.key]), 'help', t.callsFor(t.time(now - hero.stateStartedAt)), hero.task?.title ?? hero.title ?? hero.workspace, names, here)),
      ...report.built.map((one) => () => {
        const id = `work:${one.id}:${one.level}`
        let row = finished.get(id)
        if (!row) {
          row = el('div', 'deed lord')
          const img = el('img', 'portrait')
          img.src = yardArt(one.id, one.level)
          img.alt = ''
          const info = el('span', 'info')
          info.append(el('b', '', t.ready(t.works[one.id][0], one.level)), el('small', 'dim', t.effect[one.id](effectAt(one.id, one.level))))
          row.append(img, info)
          finished.set(id, row)
        }
        return row
      }),
      ...legends,
      ...report.returns.map((hero) => () =>
        draw(`back:${hero.key}`, hero, xpOf(journal[hero.key]), 'won', t.cameBack, t.after(t.time(hero.back!.at - hero.back!.left), level(xpOf(journal[hero.key])).level), names, here)),
      ...report.winners.map(({ hero, loots }) => () => {
        const last = loots.at(-1)!
        const lord = loots.some((loot) => loot.boss)
        const what = loots.length > 1 ? t.wonMany(loots.length) : t.beatIt(t.theFoe(last.region, last.monster, last.boss || last.raid))
        const worked = loots.reduce((all, loot) => all + (loot.workedMs ?? 0), 0)
        const items = loots.flatMap((loot) => (loot.item ? [t.items[loot.item]] : []))
        const about = [entryOf(journal, last)?.quest ?? hero.workspace, worked >= 60_000 && t.time(worked), items.length && t.found(items.join(', '))]
        return draw(`won:${hero.key}`, hero, xpOf(journal[hero.key]), lord ? 'lord' : 'won', what, about.filter(Boolean).join(' · '), names, here)
      }),
      // Last, and the first left out: the hall of legends has them all.
      ...farewells.filter((_, i) => report.trips[i]!.kind !== 'legend')
    ]
    arrange(list, told.slice(0, MAX_ROWS).map((one) => one()))
    // Those who left are not in the list of heroes.
    const more = told.length - (farewells.length - legends.length) - MAX_ROWS
    rest.textContent = [more > 0 && t.toldMore(more), report.others && t.others(report.others)].filter(Boolean).join(' · ')
  }

  return { root, render }
}

export function diaryView(t: Texts, locale: string, changed: () => void) {
  const root = el('div', 'box diary')
  const chips = el('div', 'chips')
  const lines = el('div', 'lines')
  let filter: Filter = 'all'
  const buttons = (['all', 'one', 'wins'] as const).map((name) => {
    const button = el('button', 'pill')
    button.dataset.filter = name
    button.onclick = () => {
      filter = name
      changed()
    }
    return button
  })
  chips.append(...buttons)
  root.append(el('h3', '', t.guildDiary), chips, lines)

  const when = (at: number, now: number) => (now - at < HOUR_MS ? t.when.recent : dayOf(at) === dayOf(now) ? t.when.today : t.when.before)
  function newLine({ hero, entry, loot, gold, quick }: Line, src: string, names: Names, now: number) {
    const row = el('p', quick ? 'line quick' : 'line')
    const date = new Date(entry.at)
    const clock = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
    const day = dayOf(entry.at) === dayOf(now) ? '' : `${date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' })} `
    const img = el('img')
    img.src = src
    img.alt = ''
    const text = el('span', 'quest')
    const did = quick ? t.quick(quick) : loot ? t.beatIt(t.theFoe(loot.region, loot.monster, loot.boss || loot.raid)) : t.did[entry.mood]
    text.append(el('b', '', names.get(hero.key) ?? hero.name), ` ${did} `)
    // Several requests have no one title.
    if (!quick || quick === 1) text.append(el('span', 'dim', `· ${entry.quest ?? t.unnamed}`))
    text.title = text.textContent!
    row.append(el('time', 'dim', day + clock), img, text)
    if (gold) row.append(paint(el('span', 'paid'), `+${gold} 🪙`))
    return row
  }

  let drawn = ''
  function render(known: { heroes: Hero[]; journal: Journal; guild: Guild }, selected: string | null, names: Names, now: number) {
    const words = { all: t.everyone, one: t.only(names.get(selected ?? '') ?? ''), wins: t.fightLog }
    for (const button of buttons) {
      const name = button.dataset.filter as Filter
      button.textContent = words[name]
      button.classList.toggle('selected', name === filter)
      button.setAttribute('aria-pressed', String(name === filter))
    }
    const found = linesOf(known, filter, selected, MAX_LINES)
    const face = ({ hero }: Line) => heroArt(hero, xpOf(known.journal[hero.key]))
    // The same lines again are left alone.
    const look = JSON.stringify(found.map((line) => [line.hero.key, names.get(line.hero.key), face(line), line.entry.id, line.gold, line.quick, when(line.entry.at, now)]))
    if (look === drawn) return
    drawn = look
    let group = ''
    lines.replaceChildren(
      ...found.flatMap((line) => {
        const title = when(line.entry.at, now)
        const row = newLine(line, face(line), names, now)
        if (title === group) return [row]
        group = title
        return [el('p', 'dim hour', title), row]
      })
    )
    if (!found.length) lines.append(el('p', 'dim', filter === 'wins' ? t.noFights : t.noDiary))
  }

  return { root, render }
}
