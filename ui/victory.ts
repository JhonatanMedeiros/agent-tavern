/** The moment a task is won: the monster falls, the gold rises, and a level or skill is announced. */
import { el } from './dom.ts'
import type { strings } from './i18n.ts'
import { type Hero, type Journal, level } from './model.ts'
import type { Guild, Loot } from './rpg.ts'
import { SKILLS, TIERS } from './skills.ts'

const SHOW_MS = 4_000
const MAX_WAITING = 4

export type Win = { loot: Loot; hero: Hero; level: number | null; skill: string | null }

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
    const was = level(before.journal[hero.key]?.quests ?? 0).level
    const now = level(after.journal[hero.key]?.quests ?? 0).level
    const tier = TIERS.findIndex((one) => one.level > was && one.level <= now)
    const skill = tier < 0 ? null : SKILLS[hero.heroClass][tier]!
    return [{ loot, hero, level: now > was ? now : null, skill: skill && `${skill[0]} ${skill[portuguese ? 2 : 1]}` }]
  })
}

export function victoryView(t: ReturnType<typeof strings>, announce: (win: Win) => void) {
  const root = el('div', 'victory')
  root.hidden = true
  root.setAttribute('role', 'status')
  const waiting: Win[] = []
  let busy = false

  function next() {
    const win = waiting.shift()
    busy = !!win
    root.hidden = !win
    if (!win) return
    const monster = el('img', 'fallen')
    monster.src = `../assets/monster-${win.loot.monster}.webp`
    monster.alt = ''
    const text = el('span', 'spoils')
    text.append(
      el('b', '', `🏆 ${t.beat(win.hero.name, t.monsters[win.loot.monster])}`),
      el('span', 'coins', `+${win.loot.gold} 🪙`)
    )
    if (win.loot.item) text.append(el('span', '', t.found(t.items[win.loot.item])))
    if (win.level) text.append(el('b', 'levelup', t.levelUp(win.level)))
    if (win.skill) text.append(el('b', 'levelup', t.learned(win.skill)))
    root.replaceChildren(monster, text)
    announce(win)
    setTimeout(next, SHOW_MS)
  }

  function push(wins: Win[]) {
    // Only the latest few: a long absence should not replay for a minute.
    waiting.push(...wins)
    waiting.splice(0, waiting.length - MAX_WAITING)
    if (!busy) next()
  }

  return { root, push }
}
