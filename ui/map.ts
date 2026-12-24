import { el, walker } from './dom.ts'
import type { strings } from './i18n.ts'
import type { Guild } from './rpg.ts'
import { type Hero, type HeroClass, type Journal, moodOf } from './model.ts'
import { type RegionId, REGIONS, TAVERN, guildLevel } from './world.ts'

export type MapActions = { visit(key: string): void; home(): void }

export function mapView(t: ReturnType<typeof strings>, actions: MapActions) {
  const root = el('div', 'scene map')
  const background = el('img', 'bg')
  background.src = '../assets/worldmap.webp'
  background.alt = ''
  root.append(background)

  const pin = (x: number, y: number) => {
    const button = el('button', 'pin')
    button.style.left = `${x}%`
    button.style.top = `${y}%`
    const title = el('b')
    const name = el('span')
    // Left out of a narrow map, where there is only room for the region.
    const where = el('span', 'where')
    title.append(name, where)
    const note = el('small')
    button.append(title, note)
    root.append(button)
    return { button, name, where, note }
  }
  const tavern = pin(TAVERN.x, TAVERN.y)
  tavern.name.textContent = t.regions.tavern
  tavern.button.onclick = actions.home
  const pins = REGIONS.map((region) => ({ region, ...pin(region.x, region.y) }))
  const tokens = new Map<string, { button: HTMLButtonElement; body: ReturnType<typeof walker> }>()

  function render(
    agents: Hero[],
    cast: Map<string, { name: string; heroClass: HeroClass }>,
    places: Map<string, RegionId>,
    journal: Journal,
    guild: Guild
  ) {
    const top = guildLevel(journal)
    const away = agents.filter((agent) => moodOf(agent.state) !== 'rest')
    tavern.note.textContent = t.resting(agents.length - away.length)

    for (const { region, button, name, where, note } of pins) {
      const locked = top < region.unlock
      const living = agents.filter((agent) => places.get(agent.workspaceId) === region.id)
      const busy = away.filter((agent) => places.get(agent.workspaceId) === region.id)
      const help = busy.find((agent) => moodOf(agent.state) === 'help')
      const names = [...new Set(living.map((agent) => agent.workspace))]
      name.textContent = t.regions[region.id]
      where.textContent = names.length ? ` · ${names[0]}${names.length > 1 ? ` +${names.length - 1}` : ''}` : ''
      note.textContent = locked ? t.locked(region.unlock) : help ? t.bubble.help : busy.length ? t.fighting : t.free
      button.className = `pin${locked ? ' locked' : help ? ' help' : busy.length ? ' fight' : ''}`
      const target = help ?? busy[0] ?? living[0]
      button.disabled = !target
      button.onclick = target ? () => actions.visit(target.key) : null
    }

    // Tokens stay in the page so that a change of place is a walk across the island.
    for (const [key, token] of tokens) {
      if (!agents.some((agent) => agent.key === key)) {
        token.button.remove()
        tokens.delete(key)
      }
    }
    const crowd = new Map<string, number>()
    for (const agent of agents) {
      const who = cast.get(agent.key)!
      let token = tokens.get(agent.key)
      if (!token) {
        const button = el('button', 'token')
        token = { button, body: walker(button) }
        tokens.set(agent.key, token)
        root.append(button)
      }
      token.body.dress(who.heroClass, moodOf(agent.state) === 'help' ? 'help' : null, guild.equipped[agent.key]?.pet)
      const id = moodOf(agent.state) === 'rest' ? undefined : places.get(agent.workspaceId)
      const place = REGIONS.find((region) => region.id === id) ?? TAVERN
      const slot = crowd.get(id ?? 'tavern') ?? 0
      crowd.set(id ?? 'tavern', slot + 1)
      const { button, body } = token
      button.title = `${who.name} · ${agent.workspace}`
      button.setAttribute('aria-label', button.title)
      // Side by side above the pin, alternating left and right.
      body.go(place.x + Math.ceil(slot / 2) * (slot % 2 ? 4 : -4), place.y - 4)
      button.onclick = () => actions.visit(agent.key)
    }
  }

  return { root, render }
}
