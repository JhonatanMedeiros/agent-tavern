import type { strings } from './i18n.ts'
import { el } from './dom.ts'
import { type HeroClass, level } from './model.ts'
import { type DecorId, type Guild, type ItemId, type Slot, DECOR, DECOR_IDS, ITEMS, ITEM_IDS, SLOTS, spare, stats } from './rpg.ts'

export type BagActions = { buy(item: ItemId | DecorId): void; equip(item: ItemId): void; unequip(slot: Slot): void }

export function bagView(t: ReturnType<typeof strings>, actions: BagActions) {
  const root = el('div', 'bag')
  let shown = ''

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
    const signature = JSON.stringify([guild.gold, guild.owned, guild.equipped, guild.decor, hero, present])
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

    const shop = el('div', 'box')
    shop.append(el('b', '', t.shop))
    for (const id of ITEM_IDS) {
      const ware = el('div', 'ware')
      const text = el('span', 'info')
      text.append(el('b', '', t.items[id]), el('span', 'dim', effect(id)))
      const price = el('button', 'price', `🪙 ${ITEMS[id].price}`)
      price.disabled = guild.gold < ITEMS[id].price
      price.onclick = () => actions.buy(id)
      ware.append(icon(id), text, price)
      shop.append(ware)
    }

    const tavern = el('div', 'box')
    tavern.append(el('b', '', t.decorTitle))
    for (const id of DECOR_IDS) {
      const ware = el('div', 'ware')
      const img = el('img')
      img.src = `../assets/decor-${id}.webp`
      img.alt = ''
      const text = el('span', 'info')
      text.append(el('b', '', t.decor[id]))
      const placed = !!guild.decor?.includes(id)
      const price = el('button', 'price', placed ? t.inTavern : `🪙 ${DECOR[id]}`)
      price.disabled = placed || guild.gold < DECOR[id]
      price.onclick = () => actions.buy(id)
      ware.append(img, text, price)
      tavern.append(ware)
    }

    root.replaceChildren(gear, pack, shop, tavern)
  }

  return { root, render }
}
