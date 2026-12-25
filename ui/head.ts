/** The selected hero at a glance: what they are on, for how long, and the way to them. */
import { el } from './dom.ts'
import { framed } from './gallery.ts'
import type { strings } from './i18n.ts'
import { xpToGraduate } from './mentors.ts'
import { type Hero, type Journal, XP_PER_LEVEL, level, moodOf, xpOf } from './model.ts'

export type HeadActions = { go(): void; edit(): void; mentor(key: string): void }

/** What the button that leads to a hero says. A native chat has no terminal, so in its workspace there is nowhere left to go. */
export function wayTo(t: ReturnType<typeof strings>, hero: Hero, here: string | null, calling = false) {
  const arrived = !hero.terminalId && hero.workspaceId === here
  return {
    arrived,
    long: arrived ? t.here : hero.terminalId ? t.go : t.goWorkspace,
    short: arrived ? t.hereShort : calling ? t.answer : t.goShort
  }
}

export function headView(t: ReturnType<typeof strings>, actions: HeadActions) {
  const root = el('div', 'box hero-head')
  const portrait = el('img', 'portrait')
  portrait.alt = ''
  const text = el('div', 'info')
  const first = el('div', 'head')
  const name = el('b')
  const edit = el('button', 'pencil', '✎')
  edit.title = t.edit
  edit.setAttribute('aria-label', t.edit)
  edit.onclick = actions.edit
  const called = el('span')
  called.append(name, edit)
  const mood = el('span')
  first.append(called, mood)
  const quest = el('span', 'quest')
  const where = el('span', 'dim quest')
  const about = el('span', 'dim')
  const bar = el('span', 'bar')
  const fill = el('i')
  bar.append(fill)
  text.append(first, quest, where, about, bar)
  const go = el('button', 'demo main-action')
  go.onclick = actions.go
  const mentor = el('button', 'mentor')
  const face = el('span')
  const who = el('b')
  const left = el('small', 'dim')
  const lesson = el('strong')
  const words = el('span', 'info')
  words.append(el('small', 'dim', t.learnsFrom), who, left)
  mentor.append(face, words, lesson)
  let teacher: string | undefined
  mentor.onclick = () => teacher && actions.mentor(teacher)
  root.append(portrait, text, go, mentor)

  function render(hero: Hero | undefined, called: string, [quested, place]: [string, string], journal: Journal, demo: boolean, now: number, here: string | null) {
    if (!hero) return
    const src = `../assets/${hero.heroClass}.webp`
    if (portrait.getAttribute('src') !== src) portrait.src = src
    const progress = level(xpOf(journal[hero.key]))
    const now_ = moodOf(hero.state)
    name.textContent = called
    mood.className = `mood ${now_}`
    mood.textContent = `${t.mood[now_]} · ${t.time(now - hero.stateStartedAt)}`
    quest.textContent = quested
    where.textContent = place
    about.textContent = `${t.classes[hero.heroClass]} · ${hero.agent ?? '?'} · ${t.level} ${progress.level} · ${progress.xp}/${XP_PER_LEVEL} XP`
    fill.style.width = `${(progress.xp / XP_PER_LEVEL) * 100}%`
    const way = wayTo(t, hero, here)
    go.textContent = way.long
    go.classList.toggle('arrived', way.arrived)
    go.hidden = demo
    mentor.hidden = !hero.mentor
    if (!hero.mentor) return
    const { key, name: master, heroClass, xp, title, percent } = hero.mentor
    if (teacher !== key || !face.firstChild) face.replaceChildren(framed(heroClass, xp))
    teacher = key
    who.textContent = t.titled(master, t.titles[title])
    left.textContent = t.toGraduate(xpToGraduate(xpOf(journal[hero.key])))
    lesson.textContent = t.moreXp(percent)
  }

  return { root, render }
}
