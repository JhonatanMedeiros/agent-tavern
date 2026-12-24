import type { strings } from './i18n.ts'
import { el } from './dom.ts'
import { type HeroClass, level } from './model.ts'
import { type DecorId, type Guild, type ItemId, type Slot, DECOR, DECOR_IDS, ITEMS, ITEM_IDS, SLOTS, spare, stats } from './rpg.ts'

export type BagActions = { buy(item: ItemId | DecorId): void; equip(item: ItemId): void; unequip(slot: Slot): void }

const SECTIONS = ['gear', 'relics', 'decor'] as const
type Section = (typeof SECTIONS)[number]

export function bagView(t: ReturnType<typeof strings>, actions: BagActions) {
  const root = el('div', 'bag')
  let shown = ''
  let section: Section = 'gear'

  const icon = (id: ItemId) => {
    const item = ITEMS[id] as { only?: string }
    const img = el('img', item.only ? 'relic' : '')
    img.src = `../assets/item-${id}.webp`
    img.alt = t.items[id]
    return img
  }

  function effect(id: ItemId): string {
    const item = ITEMS[id] as { attack?: number; defense?: number; luck?: number; gold?: number; only?: HeroClass }
    if (id === 'hp') return t.potion
    return [
      item.only && t.onlyFor(t.classes[item.only]),
      item.attack && `+${item.attack} ${t.attack}`,
      item.defense && `+${item.defense} ${t.defense}`,
      item.luck && `+${item.luck} ${t.luck}`,
      item.gold && `+${item.gold}% ${t.gold}`
    ].filter(Boolean).join(' · ')
  }

  function slot(id: ItemId | undefined, title: string, onClick?: () => void, count?: number) {
    const button = el('button', 'slot')
    button.title = title
    button.disabled = !onClick
    if (id) button.append(icon(id))
    if (count !== undefined && count > 1) button.append(el('span', 'count', `x${count}`))
    if (onClick) button.onclick = onClick
    return button
  }

  function render(guild: Guild, hero: { key: string; name: string; xp: number; heroClass: HeroClass } | null, present: string[]) {
    // Rebuilt only on a change, so a refresh never swallows a click.
    const signature = JSON.stringify([guild.gold, guild.owned, guild.equipped, guild.decor, hero, present, section])
    if (signature === shown) return
    shown = signature

    const gear = el('div', 'box')
    if (hero) {
      const lv = level(hero.xp).level
      const power = stats(guild, hero.key, lv)
      const slots = el('div', 'slots')
      for (const name of SLOTS) {
        const id = guild.equipped[hero.key]?.[name]
        slots.append(slot(id, id ? `${t.items[id]} — ${t.takeOff}` : t.slots[name], id && (() => actions.unequip(name))))
      }
      gear.append(
        el('b', '', `${hero.name} · ${t.level} ${lv}`),
        slots,
        el('span', 'dim', `${t.attack} ${power.attack} · ${t.defense} ${power.defense} · ${t.luck} ${power.luck}`)
      )
    }

    const pack = el('div', 'box')
    const slots = el('div', 'slots')
    for (const id of ITEM_IDS) {
      const count = spare(guild, id, present)
      if (count < 1) continue
      const only = (ITEMS[id] as { only?: HeroClass }).only
      const wearable = hero && ITEMS[id].slot !== 'potion' && (!only || only === hero.heroClass)
      slots.append(slot(id, `${t.items[id]} — ${effect(id)}`, wearable ? () => actions.equip(id) : undefined, count))
    }
    pack.append(el('b', '', t.backpack), slots.childElementCount ? slots : el('span', 'dim', t.emptyBag))
    if (slots.childElementCount) pack.append(el('span', 'dim', t.bagHint))

    const shop = el('div', 'box shop')
    const tabs = el('div', 'sections')
    for (const name of SECTIONS) {
      const button = el('button', name === section ? 'tab selected' : 'tab', t.sections[name])
      button.dataset.section = name
      button.onclick = () => {
        section = name
        render(guild, hero, present)
      }
      tabs.append(button)
    }
    const wares = el('div', 'wares')
    const ware = (image: HTMLImageElement, name: string, about: string, label: string, disabled: boolean, buy: () => void) => {
      const card = el('div', 'ware')
      const price = el('button', 'price', label)
      price.disabled = disabled
      price.onclick = buy
      card.append(image, el('b', '', name), el('span', 'dim', about), price)
      wares.append(card)
    }
    if (section === 'decor') {
      for (const id of DECOR_IDS) {
        const img = el('img')
        img.src = `../assets/decor-${id}.webp`
        img.alt = ''
        const placed = !!guild.decor?.includes(id)
        const label = placed ? t.inTavern : `🪙 ${DECOR[id]}`
        ware(img, t.decor[id], '', label, placed || guild.gold < DECOR[id], () => actions.buy(id))
      }
    } else {
      for (const id of ITEM_IDS) {
        const relic = !!(ITEMS[id] as { only?: HeroClass }).only
        if (relic !== (section === 'relics')) continue
        const { price } = ITEMS[id]
        ware(icon(id), t.items[id], effect(id), `🪙 ${price}`, guild.gold < price, () => actions.buy(id))
      }
    }
    shop.append(el('b', '', t.shop), tabs, wares)

    root.replaceChildren(gear, pack, shop)
  }

  return { root, render }
}
