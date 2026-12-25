/** The hall of legends: portraits of those whose workspace is no more, who may return, and the guest book. */
import { arrange, el, heroArt, paint, wear } from './dom.ts'
import { bestOf } from './goals.ts'
import type { strings } from './i18n.ts'
import { type Gone, fateOf, frameOf, titleOf } from './legends.ts'
import { type HeroClass, type Journal, level } from './model.ts'
import { type Guild, facesLord } from './rpg.ts'
import { monsterArt } from './world.ts'

// Portraits over the fireplace; the others hang in the next room.
const MAX_FAME = 4
const MAX_NAMES = 40

/** A portrait in the frame its level has earned. */
export function framed(heroClass: HeroClass, xp: number) {
  const frame = el('span', `frame ${frameOf(xp)}`)
  const img = el('img')
  img.src = heroArt(heroClass)
  img.alt = ''
  frame.append(img)
  return frame
}

type Project = { id: string; name: string }

export function galleryView(t: ReturnType<typeof strings>, locale: string, actions: { settle(key: string, project: string): void }) {
  const root = el('div', 'gallery')
  const scene = el('div', 'scene legends')
  const world = el('div', 'world')
  const background = el('img', 'bg')
  background.src = '../assets/legends.webp'
  background.alt = ''
  const fame = el('div', 'fame')
  const waiting = el('span', 'sign', t.noLegends)
  world.append(background, fame)
  scene.append(world, waiting)

  const story = el('div', 'box story')
  const section = (title: string, className: string) => {
    const box = el('div', 'box')
    const note = el('small')
    const heading = el('h3')
    heading.append(el('span', '', title), note)
    const body = el('div', className)
    box.append(heading, body)
    return { box, note, body }
  }
  const more = section(t.moreLegends, 'frames')
  const road = section(t.travelling, 'told')
  const book = section(t.guestBook, 'say')
  const boxes = el('div', 'boxes')
  boxes.append(road.box, book.box)
  root.append(scene, story, more.box, boxes)

  let selected: string | null = null
  let last: [Gone[], Journal, Guild, number, Project[]] | null = null
  function choose(key: string | null) {
    selected = key === selected ? null : key
    if (last) render(...last)
    if (selected) story.scrollIntoView({ block: 'nearest' })
  }

  // Where a legend came from, for those from before it was noted.
  const origin = el('div', 'origin')
  const unknown = el('span', 'dim')
  const ask = el('button', 'demo')
  const select = el('select')
  select.setAttribute('aria-label', t.pickProject)
  const save = el('button', 'demo main-action', t.save)
  origin.append(unknown, ask, select, save)
  const asking = (on: boolean) => {
    ask.hidden = on
    select.hidden = save.hidden = !on
  }
  ask.onclick = () => {
    asking(true)
    select.focus()
  }
  save.onclick = () => {
    if (!selected || !select.value) return
    asking(false)
    actions.settle(selected, select.value)
  }
  let offered = ''
  function offer(hero: Gone, projects: Project[]) {
    origin.hidden = fateOf(hero) !== 'legend' || (!!hero.clan && !hero.chosen) || !projects.length
    unknown.textContent = hero.clan ? t.cameFrom(hero.clan) : t.unknownOrigin
    ask.textContent = hero.clan ? t.changeProject : t.pickProject
    const look = JSON.stringify([hero.key, projects])
    // A choice under way is left alone.
    if (look === offered) return
    offered = look
    asking(false)
    const none = new Option(t.pickProject, '', false, !hero.clan)
    none.disabled = true
    select.replaceChildren(none, ...projects.map(({ id, name }) => new Option(name, id, false, name === hero.clan)))
  }
  // Kept between drawings, or a click could fall on a button just replaced.
  const portraits = new Map<string, { button: HTMLButtonElement; teaches: HTMLElement }>()
  function portrait(hero: Gone) {
    const id = [hero.key, hero.name, hero.heroClass, hero.xp, hero.clan].join()
    let one = portraits.get(id)
    if (!one) {
      const button = el('button', 'portrait-of')
      button.append(framed(hero.heroClass, hero.xp), el('b', '', hero.name), el('small', '', `${t.level} ${level(hero.xp).level}`))
      if (hero.clan) button.append(el('small', 'from', hero.clan))
      const teaches = el('span', 'teaches')
      button.append(teaches)
      button.onclick = () => choose(hero.key)
      portraits.set(id, (one = { button, teaches }))
    }
    const { button, teaches } = one
    teaches.hidden = !hero.school?.learning
    teaches.textContent = t.teaching(hero.school?.learning ?? 0)
    button.setAttribute('aria-pressed', String(hero.key === selected))
    return button
  }

  const rows = new Map<string, { row: HTMLButtonElement; img: HTMLImageElement; name: HTMLElement; about: HTMLElement; since: HTMLElement; standing: HTMLElement }>()
  function traveller(hero: Gone, now: number) {
    let r = rows.get(hero.key)
    if (!r) {
      const row = el('button', 'deed away')
      const img = el('img', 'portrait')
      img.alt = ''
      const [name, about, since, standing] = [el('b'), el('small', 'dim'), el('small', 'dim'), el('small', 'dim')]
      const info = el('span', 'info')
      info.append(name, about)
      const side = el('span', 'since')
      side.append(since, standing)
      row.append(img, info, side)
      row.onclick = () => choose(hero.key)
      rows.set(hero.key, (r = { row, img, name, about, since, standing }))
    }
    wear(r.img, heroArt(hero.heroClass))
    r.name.textContent = hero.name
    r.about.textContent = [hero.place, t.workedFor(t.lasting(hero.workedMs))].filter(Boolean).join(' · ')
    r.since.textContent = t.leftAgo(t.time(now - hero.left))
    r.standing.textContent = `${t.level} ${level(hero.xp).level}`
    r.row.setAttribute('aria-pressed', String(hero.key === selected))
    return r.row
  }

  const day = (at: number) => new Date(at).toLocaleDateString(locale, { day: 'numeric', month: 'long' })
  function feat(src: string, label: string, name: string, about: string) {
    const row = el('div', 'feature')
    const img = el('img')
    img.src = src
    img.alt = ''
    const info = el('span', 'info')
    info.append(el('small', 'dim', label), paint(el('b'), name))
    if (about) info.append(el('small', 'dim', about))
    row.append(img, info)
    return row
  }

  let drawn = ''
  function tell(hero: Gone, journal: Journal, guild: Guild) {
    const career = guild.careers?.[hero.key]
    const best = bestOf(guild, hero.key)
    const pet = guild.equipped[hero.key]?.pet
    const lines = (journal[hero.key]?.entries ?? []).slice(-3).reverse()
    const look = JSON.stringify([hero, career, best, pet, lines])
    if (look === drawn) return
    drawn = look
    const head = el('div', 'story-head')
    const about = el('div', 'info')
    about.append(
      el('b', '', t.titled(hero.name, t.titles[titleOf(hero, guild)])),
      el('span', 'dim', `${t.classes[hero.heroClass]} · ${hero.agent} · ${t.level} ${level(hero.xp).level}`)
    )
    const from = hero.place ?? hero.clan
    if (from) about.append(el('span', 'dim', from))
    about.append(el('span', 'dim', hero.since === undefined ? t.leftOn(day(hero.left)) : day(hero.since) === day(hero.left) ? day(hero.left) : t.fromTo(day(hero.since), day(hero.left))))
    const close = el('button', 'pencil', '✕')
    close.setAttribute('aria-label', t.closeStory)
    close.title = t.closeStory
    close.onclick = () => choose(null)
    head.append(framed(hero.heroClass, hero.xp), about, close)

    const sums = el('div', 'sums')
    for (const [value, label] of [[hero.quests, t.tasksDone(hero.quests)], [t.lasting(hero.workedMs), t.ofWork], [career?.bosses ?? 0, t.bossesBeaten(career?.bosses ?? 0)]] as const) {
      const box = el('div')
      box.append(el('b', '', String(value)), el('span', '', label))
      sums.append(box)
    }
    story.replaceChildren(head, sums, origin)
    if (hero.school) {
      const { learning, graduated, some } = hero.school
      const title = el('h3', '', t.apprentices)
      title.append(el('small', '', [learning && t.areLearning(learning), graduated && t.haveGraduated(graduated)].filter(Boolean).join(' · ')))
      const school = el('div', 'told')
      school.append(
        ...some.map((one) => {
          const row = el('div', one.graduated ? 'deed won' : 'deed away')
          const img = el('img', 'portrait')
          img.src = heroArt(one.heroClass)
          img.alt = ''
          const info = el('span', 'info')
          info.append(el('b', '', one.name))
          if (one.place) info.append(el('small', 'dim', one.place))
          row.append(img, info, el('small', 'dim', one.graduated ? t.isGraduate : `${t.level} ${level(one.xp).level}`))
          return row
        })
      )
      story.append(title, school)
    }
    if (best) {
      const what = t.beatIt(t.theFoe(best.region, best.monster, facesLord(best)))
      story.append(feat(monsterArt(best.region ?? 'forest', best.monster, facesLord(best)), t.greatest, what, [best.quest, best.workedMs && t.lasting(best.workedMs)].filter(Boolean).join(' · ')))
    }
    if (pet) story.append(feat(`../assets/item-${pet}.webp`, t.companion, t.items[pet], t.petStays))
    if (lines.length) {
      const diary = el('div', 'lines')
      diary.append(
        ...lines.map((entry) => {
          const row = el('p', 'line')
          const date = new Date(entry.at)
          const when = `${date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' })} ${date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`
          const text = el('span', 'quest', `${t.did[entry.mood]} · ${entry.quest ?? t.unnamed}`)
          text.title = text.textContent!
          row.append(el('time', 'dim', when), text)
          return row
        })
      )
      story.append(el('h3', '', t.lastLines), diary)
    }
  }

  function render(gone: Gone[], journal: Journal, guild: Guild, now: number, projects: Project[]) {
    last = [gone, journal, guild, now, projects]
    const legends = gone.filter((one) => fateOf(one) === 'legend')
    const away = gone.filter((one) => fateOf(one) === 'away').sort((a, b) => b.left - a.left)
    const guests = gone.filter((one) => fateOf(one) === 'guest')
    waiting.hidden = legends.length > 0
    arrange(fame, legends.slice(0, MAX_FAME).map(portrait))
    arrange(more.body, legends.slice(MAX_FAME).map(portrait))
    more.box.hidden = legends.length <= MAX_FAME
    arrange(road.body, away.map((one) => traveller(one, now)))
    road.box.hidden = !away.length
    road.note.textContent = t.mayReturn(away.length)
    book.box.hidden = !guests.length
    book.note.textContent = t.namesIn(guests.length)
    const names = guests.slice(0, MAX_NAMES).map((one) => one.name)
    if (guests.length > names.length) names.push(`+${guests.length - names.length}`)
    book.body.textContent = t.passedBy(new Intl.ListFormat(locale, { type: 'conjunction' }).format(names), guests.length)
    const chosen = gone.find((one) => one.key === selected && fateOf(one) !== 'guest')
    if (!chosen) selected = null
    story.hidden = !chosen
    if (!chosen) return
    offer(chosen, projects)
    tell(chosen, journal, guild)
  }

  return {
    root,
    render,
    /** Opens the story of a legend. */
    show(key: string) {
      selected = null
      choose(key)
    }
  }
}
