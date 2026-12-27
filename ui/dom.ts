import { type Garb, garbOf } from './garb.ts'
import type { HeroClass } from './model.ts'

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

// Signs drawn in the game's own style. The texts keep the emoji, which is what a screen reader says.
export const ICONS: Record<string, string> = {
  '🪙': 'coin', '🍺': 'mug', '🧝': 'helmet', '🛒': 'bag', '📜': 'scroll', '⚙': 'cog',
  '📖': 'book', '🔨': 'hammer', '⚔': 'swords', '🔭': 'telescope', '✨': 'star', '🌙': 'moon'
}
const SIGN = new RegExp(`(${Object.keys(ICONS).join('|')})\\uFE0F?`, 'u')
const painted = new WeakMap<HTMLElement, string>()

/** Writes a text with its signs as pictures. The same text again changes nothing. */
export function paint<T extends HTMLElement>(node: T, text: string): T {
  if (painted.get(node) === text) return node
  painted.set(node, text)
  node.replaceChildren(
    ...text.split(SIGN).map((part, i) => {
      if (i % 2 === 0) return part
      const img = el('img', 'icon')
      img.src = `../assets/icon-${ICONS[part]}.webp`
      img.alt = part
      return img
    })
  )
  return node
}

/**
 * A button that asks before it acts; the question expires by itself. With `asks` false it acts at once.
 * The second half of a double click is not an answer.
 */
export function twice(button: HTMLButtonElement, label: string, question: string, act: () => void, asks = () => true) {
  let armed: number | undefined
  const disarm = () => {
    clearTimeout(armed)
    armed = undefined
    button.classList.remove('asking')
    paint(button, label)
  }
  paint(button, label)
  button.onclick = (event) => {
    if (armed !== undefined) {
      if (event.detail > 1) return
      disarm()
      act()
    } else if (asks()) {
      button.classList.add('asking')
      paint(button, question)
      armed = window.setTimeout(disarm, 5_000)
    } else act()
  }
}

export type Pose = 'help' | 'sleep' | 'attack'
type Dressed = { heroClass: HeroClass; garb?: Garb }

/** A class in one of its outfits. The drawings of the first have no number. */
export const garbArt = (heroClass: HeroClass, garb: Garb = 1, pose: Pose | 'walk' | null = null) =>
  `../assets/${pose === 'walk' ? `walk-${heroClass}` : pose ? `pose-${heroClass}-${pose}` : heroClass}${garb > 1 ? `-${garb}` : ''}.webp`
/** A hero in what it wears with this much XP. */
export const heroArt = (hero: Dressed, xp: number, pose: Pose | null = null) => garbArt(hero.heroClass, garbOf(hero, xp), pose)

/**
 * How much taller each outfit is than the first of its class. Heroes who stand together are drawn that much
 * larger, or a plume would make the body under it smaller. Comes from tools/sprites.py.
 */
export const TALL: Record<HeroClass, Record<Garb, number>> = {
  mage: { 1: 1, 2: 1.02, 3: 1.06 },
  smith: { 1: 1, 2: 1, 3: 1.01 },
  ranger: { 1: 1, 2: 1, 3: 1.14 },
  knight: { 1: 1, 2: 1.15, 3: 1.11 },
  healer: { 1: 1, 2: 1, 3: 1.13 },
  rogue: { 1: 1, 2: 1, 3: 1 }
}
const stretch = (node: HTMLElement, hero: Dressed, xp: number) => node.style.setProperty('--tall', String(TALL[hero.heroClass][garbOf(hero, xp)]))

/** Changes a picture only when it is another one: setting the same again makes it load again. */
export function wear(img: HTMLImageElement, src: string) {
  if (img.getAttribute('src') !== src) img.src = src
}

/** Draws a hero who stands among others. `around` is what else has to know its height. */
export function pose(img: HTMLImageElement, hero: Dressed, xp: number, stance: Pose, around: HTMLElement = img) {
  wear(img, heroArt(hero, xp, stance))
  stretch(around, hero, xp)
}

/** Puts these in order, moving only what is out of place, which keeps focus and clicks. */
export function arrange(parent: HTMLElement, nodes: HTMLElement[]) {
  // Moving the focused row itself blurs its control. Move its siblings around it instead.
  const focused = nodes.findIndex((node) => node.contains(document.activeElement))
  if (focused >= 0 && nodes[focused]!.parentElement === parent) {
    for (const child of [...parent.children]) if (!nodes.includes(child as HTMLElement)) child.remove()
    let next = nodes[focused]!
    for (let i = focused - 1; i >= 0; i--) {
      const node = nodes[i]!
      if (node.nextElementSibling !== next) parent.insertBefore(node, next)
      next = node
    }
    let previous = nodes[focused]!
    for (let i = focused + 1; i < nodes.length; i++) {
      const node = nodes[i]!
      if (previous.nextElementSibling !== node) parent.insertBefore(node, previous.nextElementSibling)
      previous = node
    }
    return
  }
  for (const [index, node] of nodes.entries()) {
    if (parent.children[index] !== node) parent.insertBefore(node, parent.children[index] ?? null)
  }
  while (parent.children.length > nodes.length) parent.lastElementChild!.remove()
}

const WALK_MS = 2_400

/** The standing picture plus its walking strip; only one of the two shows at a time. */
export function walker(host: HTMLElement) {
  const still = el('img', 'still')
  still.alt = ''
  const pet = el('img', 'pet')
  pet.alt = ''
  pet.hidden = true
  const legs = el('span', 'legs')
  const strip = el('img')
  strip.alt = ''
  legs.append(strip)
  host.append(still, legs, pet)
  let timer: number | undefined
  return {
    dress(hero: Dressed, xp: number, pose: Pose | null = null, companion?: string, companionStage = 1) {
      wear(still, heroArt(hero, xp, pose))
      wear(strip, garbArt(hero.heroClass, garbOf(hero, xp), 'walk'))
      stretch(host, hero, xp)
      pet.dataset.stage = String(companionStage)
      pet.hidden = !companion
      if (companion) wear(pet, `../assets/item-${companion}.webp`)
    },
    /** Moves to a new spot, walking there if it was already standing somewhere. */
    go(x: number, y: number) {
      const left = `${x}%`
      const top = `${y}%`
      if (host.style.left === left && host.style.top === top) return
      if (host.style.left) {
        // The art faces left.
        host.classList.toggle('flip', x > parseFloat(host.style.left))
        host.classList.add('walk')
        clearTimeout(timer)
        timer = window.setTimeout(() => host.classList.remove('walk'), WALK_MS)
      }
      host.style.left = left
      host.style.top = top
    }
  }
}
