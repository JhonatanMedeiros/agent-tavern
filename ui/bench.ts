/** The smith's bench, in the yard once there is a forge: three spare and equal pieces make a better one. */
import { gainWords, icon } from './bag.ts'
import { el } from './dom.ts'
import { type ForgedId, FORGED_IDS, MELT, RECIPES, makeable, qualityOf } from './gear.ts'
import type { strings } from './i18n.ts'
import { type Guild, type ItemId, ITEMS, spare } from './rpg.ts'
import { levelOf } from './works.ts'

export function benchView(t: ReturnType<typeof strings>, actions: { smith(item: ForgedId): void }) {
  const root = el('div', 'box bench')
  const slot = (id: ItemId) => {
    const box = el('span', `slot ${qualityOf(id)}`)
    box.append(icon(t, id))
    return box
  }
  // Built once: a button replaced under the pointer loses its click.
  const rows = FORGED_IDS.map((id) => {
    const { from, level } = RECIPES[id]
    const row = el('div', 'recipe')
    const pieces = slot(from)
    pieces.append(el('span', 'count', `x${MELT}`))
    const words = el('span', 'info')
    const have = el('small', 'dim')
    words.append(el('b', '', t.items[id]), el('small', 'up', gainWords(t, [ITEMS[id]]).join(' · ')), have)
    const act = el('button', 'price')
    // The second half of a double click would melt three more.
    act.onclick = (event) => event.detail < 2 && actions.smith(id)
    row.append(pieces, el('span', 'dim', '➜'), slot(id), words, act)
    return { id, from, level, row, have, act }
  })
  const recipes = el('div', 'recipes')
  recipes.append(...rows.map((one) => one.row))
  const later = rows.filter((one) => one.level > 1)
  const locked = el('div', 'sealed')
  const about = el('span', 'info')
  about.append(el('b', '', t.runic), el('span', 'dim', t.runicNeeds(later[0]!.level)))
  locked.append(...later.map((one) => slot(one.id)), about)
  const title = el('h3', '', t.bench)
  const total = el('small')
  title.append(total)
  root.append(title, recipes, locked)

  function render(guild: Guild, present: string[]) {
    const forge = levelOf(guild, 'forge')
    root.hidden = !forge
    locked.hidden = forge >= later[0]!.level
    let pieces = 0
    for (const { id, from, level, row, have, act } of rows) {
      row.hidden = forge < level
      const count = spare(guild, from, present)
      if (!row.hidden) pieces += count
      have.textContent = t.spare(count)
      act.disabled = !makeable(guild, id, present)
      act.textContent = act.disabled ? t.missing(MELT - count) : t.smith
      act.setAttribute('aria-label', `${act.textContent}: ${t.items[id]}`)
    }
    total.textContent = t.sparePieces(pieces)
  }

  return { root, render }
}
