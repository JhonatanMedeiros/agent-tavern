import { companionProgress, isPet } from './companions.ts'
/** What a hero wears and the guild's backpack, and apart from them the shop. */
import { isLegendary, legendaryArt } from './legendary-gear.ts'
import type { strings } from './i18n.ts'
import { el, paint, twice } from './dom.ts'
import { type Wearer, hasPieces, idle, outfit, qualityOf } from './gear.ts'
import { type HeroClass, level } from './model.ts'
import { type DecorId, type Guild, type Item, type ItemId, type Slot, DECOR, DECOR_IDS, ITEMS, ITEM_IDS, SLOTS, gainsOf, spare, stats, wornBy } from './rpg.ts'
import type { Bonus } from './skills.ts'

type Text = ReturnType<typeof strings>
export type GearActions = { equip(item: ItemId): void; unequip(slot: Slot): void; outfit(): void; auto(on: boolean): void; shop(): void }
export type ShopActions = { buy(item: ItemId | DecorId): void }

const SECTIONS = ['gear', 'relics', 'pets', 'decor'] as const
type Section = (typeof SECTIONS)[number]

const onlyOf = (id: ItemId) => (ITEMS[id] as { only?: HeroClass }).only

const shelf = (id: ItemId): Section => (ITEMS[id].slot === 'pet' ? 'pets' : onlyOf(id) ? 'relics' : 'gear')

export function icon(t: Text, id: ItemId) {
  const img = el('img', onlyOf(id) ? 'relic' : '')
  img.src = `../assets/item-${isLegendary(id) ? legendaryArt[id] : id}.webp`
  img.alt = t.items[id]
  return img
}

/** What these pieces are worth on each task, in words. */
export function gainWords(t: Text, pieces: Bonus[]): string[] {
  const { gold, xp } = gainsOf(pieces)
  return [gold && t.moreGold(gold), xp && t.effect.library(xp)].filter((one) => one !== 0)
}

export function effect(t: Text, id: ItemId): string {
  const item = ITEMS[id] as { attack?: number; defense?: number; luck?: number; gold?: number; only?: HeroClass }
  if (id === 'hp') return t.potion
  if (ITEMS[id].slot === 'pet') return t.company
  return [
    item.only && t.onlyFor(t.classes[item.only]),
    item.attack && `+${item.attack} ${t.attack}`,
    item.defense && `+${item.defense} ${t.defense}`,
    item.luck && `+${item.luck} ${t.luck}`,
    item.gold && `+${item.gold}% ${t.gold}`
  ].filter(Boolean).join(' · ')
}

export function gearView(t: Text, actions: GearActions) {
  const gear = el('div', 'box gear')
  const pack = el('div', 'box pack')
  const goods = el('div', 'goods')
  const all = el('button', 'demo main-action')
  all.onclick = actions.outfit
  const arrivals = el('input')
  arrivals.type = 'checkbox'
  arrivals.onchange = () => actions.auto(arrivals.checked)
  const label = el('label', 'check')
  label.append(arrivals, t.outfitArrivals)
  const everyone = el('div', 'everyone')
  everyone.append(all, label)
  pack.append(goods, everyone)
  let shown = ''
  // The empty slot being filled: the backpack then shows only what fits in it.
  let picking: Slot | null = null

  function slot(title: string, onClick?: () => void) {
    const button = el('button', 'slot')
    button.title = title
    button.setAttribute('aria-label', title)
    button.disabled = !onClick
    if (onClick) button.onclick = onClick
    return button
  }

  function render(guild: Guild, hero: Wearer | null, heroes: Wearer[]) {
    gear.hidden = pack.hidden = !hero
    if (!hero) return
    arrivals.checked = !!guild.auto
    if (picking && guild.equipped[hero.key]?.[picking]) picking = null
    // Rebuilt only on a change, so a refresh never swallows a click.
    const signature = JSON.stringify([guild.owned, guild.equipped, guild.companions, hero, heroes, picking])
    if (signature === shown) return
    shown = signature
    const pick = (name: Slot | null) => {
      picking = name
      render(guild, hero, heroes)
    }
    const present = heroes.map((one) => one.key)

    const power = stats(guild, hero.key, level(hero.xp).level)
    const title = el('h3', '', t.gear)
    title.append(el('small', '', `${t.attack} ${power.attack} · ${t.defense} ${power.defense} · ${t.luck} ${power.luck}`))
    const worn = el('div', 'slots worn')
    for (const name of SLOTS) {
      const id = guild.equipped[hero.key]?.[name]
      const button = id
        ? slot(`${t.items[id]} — ${t.takeOff}`, () => actions.unequip(name))
        : slot(t.slots[name], () => pick(picking === name ? null : name))
      if (id) {
        button.append(icon(t, id))
        button.className += ` ${qualityOf(id)}`
      } else {
        const ghost = icon(t, ITEM_IDS.find((one) => ITEMS[one].slot === name)!)
        ghost.className = 'ghost'
        ghost.alt = ''
        button.append(ghost)
        button.classList.toggle('picking', picking === name)
      }
      button.append(el('small', '', t.slots[name]))
      worn.append(button)
    }
    const gains = gainWords(t, wornBy(guild, hero.key))
    const pays = el('span', 'dim', gains.length ? `${t.gains[0]} ` : t.points)
    for (const [i, gain] of gains.entries()) pays.append(i ? ` ${t.gains[1]} ` : '', el('strong', 'up', gain))
    const pet = guild.equipped[hero.key]?.pet
    const progress = isPet(pet) ? companionProgress(guild, hero.key, pet) : null
    const petLine = progress ? el('div', 'dim', progress.next === null ? t.petComplete(progress.stage) : t.petProgress(progress.stage, progress.wins, progress.next)) : null
    gear.replaceChildren(title, worn, pays, ...(petLine ? [petLine] : []))

    const slots = el('div', 'slots')
    for (const id of ITEM_IDS) {
      const count = spare(guild, id, present)
      if (count < 1) continue
      const only = onlyOf(id)
      const wearable = ITEMS[id].slot !== 'potion' && (!only || only === hero.heroClass)
      if (picking && (!wearable || ITEMS[id].slot !== picking)) continue
      const button = slot(`${t.items[id]} — ${effect(t, id)}`, wearable ? () => actions.equip(id) : undefined)
      button.append(icon(t, id))
      button.className += ` ${qualityOf(id)}`
      if (count > 1) button.append(el('span', 'count', `x${count}`))
      slots.append(button)
    }
    const some = slots.childElementCount > 0
    const hint = picking
      ? some ? t.fitsIn(t.slots[picking]) : t.nothingFits(t.slots[picking])
      : some ? t.bagHint : t.emptyBag
    const heading = el('h3', '', t.backpack)
    const pieces = idle(guild, present)
    if (pieces) heading.append(el('small', '', t.idle(pieces)))
    goods.replaceChildren(heading, ...(some ? [slots] : []), el('span', 'dim', hint))
    const buttons = el('div', 'sections')
    const add = (label: string, act: () => void) => {
      const button = el('button', 'demo', label)
      button.onclick = act
      buttons.append(button)
    }
    if (picking) add(t.showAll, () => pick(null))
    if (!some) add(t.toShop, actions.shop)
    if (buttons.childElementCount) goods.append(buttons)

    const done = outfit(guild, heroes, present) === guild
    everyone.hidden = !!picking || !hasPieces(guild)
    all.disabled = done
    all.classList.toggle('arrived', done)
    all.textContent = done ? t.outfitted : t.outfit
  }

  return { gear, pack, render }
}

export function shopView(t: Text, actions: ShopActions) {
  const root = el('div', 'box shop')
  let shown = ''
  let section: Section = 'gear'
  // Items just bought, until the guild says it has them: a double click must not buy a second one.
  const bought = new Set<ItemId>()

  function render(guild: Guild) {
    const signature = JSON.stringify([guild.gold, guild.owned, guild.decor, section])
    if (signature === shown) return
    shown = signature
    bought.clear()

    const tabs = el('div', 'sections')
    for (const name of SECTIONS) {
      const button = el('button', name === section ? 'pill selected' : 'pill', t.sections[name])
      button.dataset.section = name
      button.setAttribute('aria-pressed', String(name === section))
      button.onclick = () => {
        section = name
        render(guild)
      }
      tabs.append(button)
    }
    const wares = el('div', 'wares')
    const ware = (image: HTMLImageElement, name: string, about: string, cost: number, note: string, buy: (() => void) | null) => {
      const card = el('div', 'ware')
      const price = paint(el('button', 'price'), buy ? `🪙 ${cost}` : t.inTavern)
      const short = cost - guild.gold
      price.disabled = !buy || short > 0
      price.onclick = buy
      card.append(image, el('b', '', name), el('span', 'dim', about), paint(el('small', 'dim'), buy && short > 0 ? t.short(short) : note), price)
      wares.append(card)
      return price
    }
    if (section === 'decor') {
      for (const id of DECOR_IDS) {
        const img = el('img')
        img.src = `../assets/decor-${id}.webp`
        img.alt = ''
        ware(img, t.decor[id], '', DECOR[id], '', guild.decor?.includes(id) ? null : () => actions.buy(id))
      }
    } else {
      for (const id of ITEM_IDS) {
        const { price: cost }: Item = ITEMS[id]
        if (cost === undefined || shelf(id) !== section) continue
        const have = guild.owned[id] ?? 0
        const price = ware(icon(t, id), t.items[id], effect(t, id), cost, have ? t.owned(have) : '', () => actions.buy(id))
        const buy = () => {
          bought.add(id)
          actions.buy(id)
        }
        twice(price, `🪙 ${cost}`, t.another, buy, () => have > 0 || bought.has(id))
      }
    }
    const points = section === 'gear' || section === 'relics' ? [el('span', 'dim', t.points)] : []
    root.replaceChildren(el('h3', '', t.shop), tabs, ...points, wares)
  }

  return { root, render }
}
