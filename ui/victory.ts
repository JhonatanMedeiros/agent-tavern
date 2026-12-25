/** The moment a task is won: the monster falls, the gold rises, and a level or skill is announced. */
import { effect, gainWords, icon } from './bag.ts'
import { el, garbArt, heroArt, paint } from './dom.ts'
import { type Garb, finest, garbOf } from './garb.ts'
import { type ForgedId, FORGED_IDS } from './gear.ts'
import { ACHIEVEMENTS, MISSIONS, missionGold } from './goals.ts'
import type { strings } from './i18n.ts'
import type { Gone, Trip } from './legends.ts'
import { framed } from './gallery.ts'
import { type Mentor, GRADUATE_LEVEL } from './mentors.ts'
import { type Hero, type Journal, level, xpOf } from './model.ts'
import { type Guild, type Loot, ITEMS, facesLord } from './rpg.ts'
import { SKILLS, TIERS } from './skills.ts'
import { type Built, effectAt } from './works.ts'
import { yardArt } from './yard.ts'
import { type Hall, HALLS, NOBLE_LEVEL, TAVERN_LEVEL, guildLevel, hallArt, hallOf, monsterArt } from './world.ts'

const SHOW_MS = 4_000
const MAX_WAITING = 6

export type Win = { loot: Loot; hero: Hero; level: number | null; skill: string | null }
export type Prize = { kind: 'mission' | 'achievement'; id: string; gold: number }
export type Move = { kind: 'hall'; hall: Hall }
export type Raised = Built & { kind: 'work' }
export type Forging = { kind: 'forged'; id: ForgedId }
export type Return = { kind: 'back'; hero: Hero; away: number; xp: number }
/** `was` is what the hero had on, and `kept` says that it goes on wearing it. */
export type Dress = { kind: 'garb'; hero: Hero; was: Garb; now: Garb; level: number; kept: boolean }
export type Lesson = { kind: 'lesson'; hero: Hero; mentor: Mentor; arrived: boolean }
export type Graduation = { kind: 'graduation'; hero: Hero; mentor: Mentor }
export type News = Win | Prize | Move | Raised | Forging | Trip | Return | Lesson | Graduation | Dress

/** Apprentices who met their mentor, or have nothing left to learn, since the last state. */
export const newLessons = (before: Hero[], after: { heroes: Hero[]; journal: Journal }): (Lesson | Graduation)[] =>
  after.heroes.flatMap((hero): (Lesson | Graduation)[] => {
    const old = before.find((other) => other.key === hero.key)
    if (hero.mentor && hero.mentor.key !== old?.mentor?.key) return [{ kind: 'lesson', hero, mentor: hero.mentor, arrived: !old && !after.journal[hero.key]?.quests }]
    const learned = old?.mentor && !hero.mentor && level(xpOf(after.journal[hero.key])).level >= GRADUATE_LEVEL
    return learned ? [{ kind: 'graduation', hero, mentor: old.mentor! }] : []
  })

/** Heroes back from an absence worth telling. */
export const newReturns = (before: Hero[], after: { heroes: Hero[]; journal: Journal }): Return[] =>
  after.heroes.flatMap((hero) => {
    const { back } = hero
    if (!back || before.some((other) => other.key === hero.key && other.back?.at === back.at)) return []
    return [{ kind: 'back', hero, away: back.at - back.left, xp: xpOf(after.journal[hero.key]) }]
  })

/** Outfits earned since the last state. A hero whose past was not known has earned nothing just now. */
export const newGarbs = (before: Journal, after: { heroes: Hero[]; journal: Journal }): Dress[] =>
  after.heroes.flatMap((hero) => {
    const past = before[hero.key]
    const xp = xpOf(after.journal[hero.key])
    const now = finest(xp)
    if (!past || now <= finest(xpOf(past))) return []
    return [{ kind: 'garb', hero, was: garbOf(hero, xpOf(past)), now, level: level(xp).level, kept: garbOf(hero, xp) !== now }]
  })

/** What is said of a farewell: who, and where that leaves them. */
export function tripWords(t: ReturnType<typeof strings>, kind: Trip['kind'], hero: Gone): [string, string] {
  const [title, note] =
    kind === 'legend' ? [t.becameLegend(hero.name), t.onTheWall]
    : kind === 'away' ? [t.tookRoad(hero.name), t.roomKept]
    : [t.saidGoodbye(hero.name), t.inTheBook]
  return [title, [hero.clan, t.tasks(hero.quests), note].filter(Boolean).join(' · ')]
}

/** Works finished since the last state. */
export const newWorks = (before: Guild, after: Guild): Raised[] =>
  (after.built ?? []).slice(before.built?.length ?? 0).map((one) => ({ ...one, kind: 'work' }))

/** Pieces the smith made since the last state. There is no other way to get one. */
export const newForgings = (before: Guild, after: Guild): Forging[] =>
  FORGED_IDS.filter((id) => (after.owned[id] ?? 0) > (before.owned[id] ?? 0)).map((id) => ({ kind: 'forged', id }))

/** The guild moving up to a better hall. */
export function newHall(before: Journal, after: Journal): Move[] {
  const hall = hallOf(guildLevel(after))
  return HALLS.indexOf(hall) > HALLS.indexOf(hallOf(guildLevel(before))) ? [{ kind: 'hall', hall }] : []
}

/** Missions and achievements paid since the last state. */
export function newPrizes(before: Guild, after: Guild): Prize[] {
  const claimed = before.daily && before.daily.day === after.daily?.day ? before.daily.claimed : []
  return [
    ...MISSIONS.filter((one) => after.daily?.claimed.includes(one.id) && !claimed.includes(one.id)).map(
      (one) => ({ kind: 'mission' as const, id: one.id, gold: missionGold(after, one.gold) })
    ),
    ...ACHIEVEMENTS.filter((one) => after.done?.includes(one.id) && !before.done?.includes(one.id)).map(
      (one) => ({ kind: 'achievement' as const, id: one.id, gold: one.gold })
    )
  ]
}

const id = (loot: Loot) => `${loot.hero}:${loot.at}:${loot.gold}`

/** Victories that appeared since the last state, for heroes on screen. */
export function newWins(
  before: { guild: Guild; journal: Journal },
  after: { guild: Guild; journal: Journal; heroes: Hero[] },
  portuguese: boolean
): Win[] {
  const known = new Set(before.guild.log.map(id))
  return after.guild.log.flatMap((loot) => {
    const hero = after.heroes.find((other) => other.key === loot.hero)
    if (!hero || known.has(id(loot))) return []
    const was = level(xpOf(before.journal[hero.key])).level
    const now = level(xpOf(after.journal[hero.key])).level
    const tier = TIERS.findIndex((one) => one.level > was && one.level <= now)
    const skill = tier < 0 ? null : SKILLS[hero.heroClass][tier]!
    return [{ loot, hero, level: now > was ? now : null, skill: skill && `${skill[0]} ${skill[portuguese ? 2 : 1]}` }]
  })
}

export function victoryView(t: ReturnType<typeof strings>, announce: (news: News) => void) {
  const root = el('div', 'victory')
  root.hidden = true
  root.setAttribute('role', 'status')
  const waiting: News[] = []
  let busy = false

  function next() {
    const win = waiting.shift()
    busy = !!win
    root.hidden = !win
    if (!win) return
    if ('kind' in win && win.kind === 'hall') {
      const picture = el('img', 'new-hall')
      // By day, when there is most to see.
      picture.src = hallArt(win.hall === 'noble' ? NOBLE_LEVEL : TAVERN_LEVEL, 12)
      picture.alt = ''
      const text = el('span', 'spoils')
      text.append(el('b', 'levelup', t.moved), el('b', '', t.halls[win.hall]))
      root.replaceChildren(picture, text)
      announce(win)
      setTimeout(next, SHOW_MS * 1.5)
      return
    }
    if ('kind' in win && win.kind === 'work') {
      const picture = el('img', 'medal')
      picture.src = yardArt(win.id, win.level)
      picture.alt = ''
      const text = el('span', 'spoils')
      text.append(el('b', 'levelup', t.ready(t.works[win.id][0], win.level)), el('span', '', t.effect[win.id](effectAt(win.id, win.level))))
      root.replaceChildren(picture, text)
      announce(win)
      setTimeout(next, SHOW_MS)
      return
    }
    if ('kind' in win && win.kind === 'forged') {
      const picture = icon(t, win.id)
      picture.className = 'medal'
      const text = el('span', 'spoils')
      text.append(
        el('b', 'levelup', t.forged(t.items[win.id], ITEMS[win.id].slot)),
        el('span', '', [effect(t, win.id), ...gainWords(t, [ITEMS[win.id]])].join(' · ')),
        el('small', 'dim', t.toBackpack)
      )
      root.replaceChildren(picture, text)
      announce(win)
      setTimeout(next, SHOW_MS)
      return
    }
    if ('kind' in win && win.kind === 'garb') {
      const { hero, was, now } = win
      const change = el('span', 'dressed')
      change.append(
        ...[was, now].map((garb) => {
          const img = el('img')
          img.src = garbArt(hero.heroClass, garb)
          img.alt = ''
          return img
        })
      )
      const text = el('span', 'spoils')
      text.append(el('b', 'levelup', t.reached(hero.name, win.level)), el('span', '', t.newGarb(t.garbNames[hero.heroClass][now - 1]!)))
      if (win.kept) text.append(el('small', 'dim', t.garbKept))
      root.replaceChildren(change, text)
      announce(win)
      setTimeout(next, SHOW_MS * 1.5)
      return
    }
    if ('kind' in win && 'mentor' in win) {
      const { hero, mentor } = win
      const picture = el('img', 'medal')
      picture.src = garbArt(hero.heroClass)
      picture.alt = ''
      const text = el('span', 'spoils')
      if (win.kind === 'lesson') {
        text.append(
          el('b', '', win.arrived ? t.joined(hero.name) : t.nowLearns(hero.name)),
          el('span', '', t.willTeach(t.titled(mentor.name, t.titles[mentor.title]))),
          el('small', 'dim', t.lesson(mentor.percent, GRADUATE_LEVEL))
        )
        root.replaceChildren(picture, framed(mentor), text)
      } else {
        text.append(el('b', 'levelup', t.graduated(hero.name)), el('span', '', t.taughtAll(mentor.name)), el('small', 'dim', t.onItsOwn(GRADUATE_LEVEL)))
        root.replaceChildren(picture, text)
      }
      announce(win)
      setTimeout(next, SHOW_MS * 1.5)
      return
    }
    if ('kind' in win && 'hero' in win) {
      const [title, note] = win.kind === 'back' ? [t.returned(win.hero.name), t.after(t.time(win.away), level(win.xp).level)] : tripWords(t, win.kind, win.hero)
      const picture = el('img', 'medal')
      picture.src = heroArt(win.hero, win.kind === 'back' ? win.xp : win.hero.xp)
      picture.alt = ''
      const text = el('span', 'spoils')
      text.append(el('b', win.kind === 'back' ? 'levelup' : '', title), el('span', '', note))
      root.replaceChildren(picture, text)
      if (win.kind !== 'away' && win.kind !== 'guest') announce(win)
      setTimeout(next, SHOW_MS)
      return
    }
    if ('kind' in win) {
      const title =
        win.kind === 'mission'
          ? `📜 ${t.missions[win.id as 'wins']}`
          : t.achievements[win.id as 'first'][0]
      const prize = el('span', 'spoils')
      prize.append(paint(el('b'), title), paint(el('span', 'coins'), `+${win.gold} 🪙`))
      if (win.kind === 'achievement') {
        const medal = el('img', 'medal')
        medal.src = `../assets/medal-${win.id}.webp`
        medal.alt = ''
        root.replaceChildren(medal, prize)
      } else root.replaceChildren(prize)
      announce(win)
      setTimeout(next, SHOW_MS)
      return
    }
    const monster = el('img', 'fallen')
    monster.src = monsterArt(win.loot.region ?? 'forest', win.loot.monster, facesLord(win.loot))
    monster.alt = ''
    const text = el('span', 'spoils')
    text.append(
      el('b', '', `🏆 ${t.beat(win.hero.name, t.theFoe(win.loot.region, win.loot.monster, facesLord(win.loot)))}`),
      paint(el('span', 'coins'), `+${win.loot.gold} 🪙`)
    )
    if (win.loot.item) text.append(el('span', '', t.found(t.items[win.loot.item])))
    if (win.level) text.append(el('b', 'levelup', t.levelUp(win.level)))
    if (win.skill) text.append(el('b', 'levelup', t.learned(win.skill)))
    root.replaceChildren(monster, text)
    announce(win)
    setTimeout(next, SHOW_MS)
  }

  function push(wins: News[]) {
    // Only the latest few: a long absence should not replay for a minute.
    waiting.push(...wins)
    waiting.splice(0, waiting.length - MAX_WAITING)
    if (!busy) next()
  }

  return { root, push }
}
