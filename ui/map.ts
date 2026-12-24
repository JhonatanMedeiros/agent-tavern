import { el } from './dom.ts'
import type { strings } from './i18n.ts'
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
    const name = el('b')
    const note = el('small')
    button.append(name, note)
    root.append(button)
    return { button, name, note }
  }
  const tavern = pin(TAVERN.x, TAVERN.y)
  tavern.name.textContent = t.regions.tavern
  tavern.button.onclick = actions.home
  const pins = REGIONS.map((region) => ({ region, ...pin(region.x, region.y) }))
  const tokens = new Map<string, HTMLButtonElement>()

  function render(
    agents: Hero[],
    cast: Map<string, { name: string; heroClass: HeroClass }>,
    places: Map<string, RegionId>,
    journal: Journal
  ) {
    const top = guildLevel(journal)
    const away = agents.filter((agent) => moodOf(agent.state) !== 'rest')
    tavern.note.textContent = t.resting(agents.length - away.length)

    for (const { region, button, name, note } of pins) {
      const locked = top < region.unlock
      const living = agents.filter((agent) => places.get(agent.workspaceId) === region.id)
      const busy = away.filter((agent) => places.get(agent.workspaceId) === region.id)
      const help = busy.find((agent) => moodOf(agent.state) === 'help')
      const names = [...new Set(living.map((agent) => agent.workspace))]
      name.textContent = names.length
        ? `${t.regions[region.id]} · ${names[0]}${names.length > 1 ? ` +${names.length - 1}` : ''}`
        : t.regions[region.id]
      note.textContent = locked ? t.locked(region.unlock) : help ? t.bubble.help : busy.length ? t.fighting : t.free
      button.className = `pin${locked ? ' locked' : help ? ' help' : busy.length ? ' fight' : ''}`
      const target = help ?? busy[0] ?? living[0]
      button.disabled = !target
      button.onclick = target ? () => actions.visit(target.key) : null
    }

    // Tokens stay in the page so that a change of place is a walk across the island.
    for (const [key, token] of tokens) {
      if (!agents.some((agent) => agent.key === key)) {
        token.remove()
        tokens.delete(key)
      }
    }
    const crowd = new Map<string, number>()
    for (const agent of agents) {
      const who = cast.get(agent.key)!
      let token = tokens.get(agent.key)
      if (!token) {
        token = el('button', 'token')
        token.append(el('img'))
        tokens.set(agent.key, token)
        root.append(token)
      }
      const id = moodOf(agent.state) === 'rest' ? undefined : places.get(agent.workspaceId)
      const place = REGIONS.find((region) => region.id === id) ?? TAVERN
      const slot = crowd.get(id ?? 'tavern') ?? 0
      crowd.set(id ?? 'tavern', slot + 1)
      token.title = `${who.name} · ${agent.workspace}`
      token.setAttribute('aria-label', token.title)
      const face = token.querySelector('img')!
      const src = `../assets/${who.heroClass}.webp`
      if (face.getAttribute('src') !== src) face.src = src
      // Side by side above the pin, alternating left and right.
      token.style.left = `${place.x + Math.ceil(slot / 2) * (slot % 2 ? 4 : -4)}%`
      token.style.top = `${place.y - 4}%`
      token.onclick = () => actions.visit(agent.key)
    }
  }

  return { root, render }
}
