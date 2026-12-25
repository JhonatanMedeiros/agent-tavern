/** The outfits of a hero: what it wears, what it can go back to and what is still to come. */
import { TALL, el, garbArt, wear } from './dom.ts'
import { type Garb, GARBS, GARB_LEVELS, finest, garbOf } from './garb.ts'
import type { strings } from './i18n.ts'
import type { Hero } from './model.ts'

export function wardrobeView(t: ReturnType<typeof strings>, actions: { putOn(garb: Garb): void }) {
  const root = el('div', 'box')
  const title = el('h3', '', t.garbs)
  const how = el('small')
  title.append(how)
  const row = el('div', 'garbs')
  const tiles = GARBS.map((garb) => {
    const tile = el('button', 'garb')
    const img = el('img')
    img.alt = ''
    const [name, note] = [el('b'), el('small')]
    tile.append(img, name, note)
    tile.onclick = () => actions.putOn(garb)
    row.append(tile)
    return { garb, tile, img, name, note }
  })
  const hint = el('span', 'dim')
  root.append(title, row, hint)

  function render(hero: Hero | undefined, xp: number) {
    root.hidden = !hero
    if (!hero) return
    const best = finest(xp)
    const worn = garbOf(hero, xp)
    how.textContent = worn < best ? t.garbPicked : t.garbAuto
    const tall = TALL[hero.heroClass]
    for (const { garb, tile, img, name, note } of tiles) {
      const locked = garb > best
      wear(img, garbArt(hero.heroClass, garb))
      // The same body in all three: only the plume or the crown makes one taller.
      img.style.scale = String(tall[garb] / Math.max(...Object.values(tall)))
      name.textContent = t.garbNames[hero.heroClass][garb - 1]!
      note.textContent = garb === worn ? t.inUse : locked ? t.locked(GARB_LEVELS[garb]) : t.learns(GARB_LEVELS[garb])
      tile.classList.toggle('locked', locked)
      tile.classList.toggle('on', garb === worn)
      tile.disabled = locked
      tile.setAttribute('aria-pressed', String(garb === worn))
    }
    hint.textContent = best === 1 ? t.garbNext(GARB_LEVELS[2]) : worn < best ? t.garbStays : t.garbBack
  }

  return { root, render }
}
