/** The weekly chronicle on paper, the shelf of earlier ones, and the note that a new one is out. */
import { type Edition, comparable, leadOf } from './chronicle.ts'
import { arrange, el, garbArt, heroArt } from './dom.ts'
import type { strings } from './i18n.ts'
import { type Guild, facesLord } from './rpg.ts'
import { monsterArt } from './world.ts'
import { effectAt } from './works.ts'
import { yardArt } from './yard.ts'
import { type WeeklyActivityRow, weeklyActivity } from './weekly-activity.ts'

type Texts = ReturnType<typeof strings>
const HOUR_MS = 60 * 60_000

/** From Monday to Sunday, or from the day the counting began. */
function span(locale: string, { start, from }: Edition) {
  const first = new Date(from ?? start)
  const last = new Date(start)
  last.setDate(last.getDate() + 6)
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).formatRange(first, last)
}

export function noteView(t: Texts, locale: string, actions: { read(): void; dismiss(): void }) {
  const root = el('div', 'box chronicle-note')
  const img = el('img')
  img.src = '../assets/icon-scroll.webp'
  img.alt = ''
  const info = el('span', 'info')
  const about = el('small', 'dim')
  info.append(el('b', '', t.chronicleOut), about)
  const read = el('button', 'demo main-action', t.read)
  read.onclick = actions.read
  const close = el('button', 'pencil', '✕')
  close.title = t.dismiss
  close.setAttribute('aria-label', t.dismiss)
  close.onclick = actions.dismiss
  root.append(img, info, read, close)
  function render(edition: Edition | undefined) {
    root.hidden = !edition
    if (edition) about.textContent = `${span(locale, edition)} · ${t.victories(edition.wins)}`
  }
  return { root, render }
}

export function pressView(t: Texts, locale: string) {
  const root = el('div', 'press')
  const paper = el('article', 'paper')
  const shelf = el('div', 'box')
  const list = el('div', 'told')
  shelf.append(el('h3', '', t.chronicle), list)
  root.append(paper, shelf)
  let opened: number | null = null
  let last: Guild | null = null
  let lastActivity: readonly WeeklyActivityRow[] = []
  const number = (value: number) => value.toLocaleString(locale)

  function line(src: string, title: string, about: string) {
    const row = el('div', 'item')
    const img = el('img')
    img.src = src
    img.alt = ''
    const info = el('span', 'info')
    info.append(el('b', '', title))
    if (about) info.append(el('small', '', about))
    row.append(img, info)
    return row
  }
  const weekday = (at: number) => new Date(at).toLocaleDateString(locale, { weekday: 'long' })
  const names = (all: Edition['arrived']) =>
    new Intl.ListFormat(locale, { type: 'conjunction' }).format([...all.names, ...(all.count > all.names.length ? [`+${all.count - all.names.length}`] : [])])
  const art = (fight: NonNullable<Edition['best']>) => monsterArt(fight.region ?? 'forest', fight.monster, facesLord(fight))
  const foe = (fight: NonNullable<Edition['best']>) => t.theFoe(fight.region, fight.monster, facesLord(fight))

  function headline(edition: Edition): { title: string; words: string; src: string } {
    const { best, hero, days } = edition
    const lead = leadOf(edition)
    if (lead === 'legend') {
      const legend = edition.legends[0]!
      return { title: t.becameLegend(legend.name), words: t.legendStory(t.tasks(legend.quests), legend.clan), src: heroArt(legend, legend.xp) }
    }
    if (lead === 'boss') return { title: t.beat(best!.name, foe(best!)), words: t.bossStory(t.lasting(best!.workedMs ?? 0), best!.quest), src: art(best!) }
    if (lead === 'work') {
      const work = edition.works.at(-1)!
      return { title: t.ready(t.works[work.id][0], work.level), words: t.workStory(t.effect[work.id](effectAt(work.id, work.level))), src: yardArt(work.id, work.level) }
    }
    if (lead === 'graduate') {
      const one = edition.graduates[0]!
      return { title: t.graduated(one.name), words: one.mentor ? t.taughtAll(one.mentor) : '', src: garbArt(one.heroClass) }
    }
    const top = days.indexOf(Math.max(...days))
    const day = new Date(edition.start)
    day.setDate(day.getDate() + top)
    return { title: t.bigDay(weekday(day.getTime()), days[top]!), words: '', src: hero ? garbArt(hero.heroClass, hero.garb) : '../assets/icon-scroll.webp' }
  }

  function write(edition: Edition, before: Edition | undefined) {
    const { title, words, src } = headline(edition)
    const issue = el('div', 'issue')
    issue.append(el('span', '', t.edition(edition.n)), el('span', '', span(locale, edition)))
    const lead = el('div', 'lead')
    const picture = el('img')
    picture.src = src
    picture.alt = ''
    const text = el('div')
    text.append(el('h3', '', title), el('p', '', words))
    lead.append(picture, text)

    const totals = el('div', 'totals')
    const total = (value: string, label: string, change: number | undefined, show: (n: number) => string) => {
      const box = el('div')
      box.append(el('b', '', value), label)
      if (change) box.append(el('small', change > 0 ? 'up' : '', t.change(show(Math.abs(change)), change > 0)))
      totals.append(box)
    }
    total(number(edition.wins), t.sums.wins, before && edition.wins - before.wins, number)
    // Less than a minute more or less is no news.
    const worked = before && Math.round((edition.workedMs - before.workedMs) / 60_000) * 60_000
    total(t.lasting(edition.workedMs), t.ofWork, worked, t.lasting)
    total(number(edition.gold), t.sums.gold, before && edition.gold - before.gold, number)

    const parts: HTMLElement[] = [el('h2', '', t.chronicle), issue, lead, totals]
    const { hero, best } = edition
    if (hero) {
      const box = line(garbArt(hero.heroClass, hero.garb), hero.name, [t.victories(hero.wins), t.lasting(hero.workedMs), hero.levels && t.levelsUp(hero.levels)].filter(Boolean).join(' · '))
      box.className = 'star'
      box.querySelector('.info')!.prepend(el('small', '', `👑 ${t.heroOfWeek}`))
      parts.push(box)
    }
    if (best && leadOf(edition) !== 'boss') {
      parts.push(el('h4', '', t.greatest), line(art(best), t.beat(best.name, foe(best)), [best.quest, t.lasting(best.workedMs ?? 0)].filter(Boolean).join(' · ')))
    }
    const happened = [
      ...edition.legends.map((one) => ({ at: one.at, row: () => line(heroArt(one, one.xp), t.becameLegend(one.name), [one.clan, weekday(one.at)].filter(Boolean).join(' · ')) })),
      ...edition.graduates.map((one) => ({ at: one.at, row: () => line(garbArt(one.heroClass), t.graduated(one.name), [one.mentor && t.apprenticeOf(one.mentor), weekday(one.at)].filter(Boolean).join(' · ')) })),
      ...edition.works.map((one) => ({ at: one.at, row: () => line(yardArt(one.id, one.level), t.ready(t.works[one.id][0], one.level), `${t.effect[one.id](effectAt(one.id, one.level))} · ${weekday(one.at)}`) }))
    ]
    const rows = happened.sort((a, b) => a.at - b.at).map((one) => one.row())
    if (edition.arrived.count) rows.push(line('../assets/icon-helmet.webp', t.arrived(edition.arrived.count), names(edition.arrived)))
    if (edition.left.count) rows.push(line('../assets/icon-moon.webp', t.departed(edition.left.count), names(edition.left)))
    if (rows.length) parts.push(el('h4', '', t.happened), ...rows)

    const week = el('div', 'week')
    const most = Math.max(...edition.days)
    edition.days.forEach((wins, i) => {
      const day = new Date(edition.start)
      day.setDate(day.getDate() + i)
      const box = el('div', wins === most ? 'top' : '')
      box.append(day.toLocaleDateString(locale, { weekday: 'short' }).replace('.', ''), el('b', '', String(wins)))
      week.append(box)
    })
    const quote = edition.from !== undefined ? t.quotes.first : before && edition.wins > before.wins ? t.quotes.more : edition.workedMs < HOUR_MS ? t.quotes.calm : t.quotes.good
    parts.push(el('h4', '', t.winsByDay), week, el('p', 'quote', quote))
    paper.replaceChildren(...parts)
  }

  const now = el('div', 'deed away')
  const nowWords = el('span', 'info')
  const nowAbout = el('small', 'dim')
  nowWords.append(el('b', '', t.thisWeek), nowAbout)
  now.append(nowWords, el('small', 'dim', t.onMonday))
  const trends = el('div', 'deed away trends')
  const trendWords = el('span', 'info')
  trends.append(trendWords)
  // Kept between drawings, or a click could fall on a button just replaced.
  const rows = new Map<string, HTMLButtonElement>()
  function row(edition: Edition) {
    const id = `${edition.n}:${edition.start}`
    let button = rows.get(id)
    if (!button) {
      button = el('button', 'deed lord')
      const info = el('span', 'info')
      info.append(el('b', '', headline(edition).title), el('small', 'dim', `${t.edition(edition.n)} · ${span(locale, edition)}`))
      button.append(info, el('small', 'dim', t.read))
      button.onclick = () => show(edition.n === opened ? null : edition.n)
      rows.set(id, button)
    }
    button.setAttribute('aria-pressed', String(edition.n === opened))
    return button
  }

  let drawn = ''
  function render(guild: Guild, activity: readonly WeeklyActivityRow[] = []) {
    last = guild
    lastActivity = activity
    const { week, editions = [] } = guild
    root.hidden = !week
    if (!week) return
    nowAbout.textContent = `${t.victories(week.wins)} · ${t.workedFor(t.lasting(week.workedMs))}`
    const comparison = weeklyActivity(activity, Date.now())
    const trendParts: Node[] = [el('b', '', t.weeklyTrends)]
    if (comparison) {
      const { current, previous, days, pairs, partial } = comparison
      trendParts.push(el('small', 'dim', t.trendCoverage(days, pairs, partial)))
      for (const [label, a, b, format] of [
        [t.trendWork, current.workedMs, previous.workedMs, t.lasting],
        [t.trendWait, current.waitedMs, previous.waitedMs, t.lasting],
        [t.trendCompleted, current.completed, previous.completed, number]
      ] as [string, number, number, (n: number) => string][]) {
        trendParts.push(el('small', '', t.trendValue(label, format(a), format(b))))
      }
    } else trendParts.push(el('small', 'dim', t.trendUnavailable))
    trendWords.replaceChildren(...trendParts)
    arrange(list, [now, trends, ...[...editions].reverse().map(row)])
    const edition = editions.find((one) => one.n === opened)
    paper.hidden = !edition
    if (!edition) return
    const before = comparable(editions, edition)
    const look = JSON.stringify([edition, before?.start])
    if (look === drawn) return
    drawn = look
    write(edition, before)
  }
  function show(n: number | null) {
    opened = n
    if (last) render(last, lastActivity)
    if (n !== null) paper.scrollIntoView({ block: 'nearest' })
  }

  return { root, render, show }
}
