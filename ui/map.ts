import { companionStage } from './companions.ts'
import { crestView } from './camp.ts'
import { type Clan, byRank } from './clans.ts'
import { el, walker } from './dom.ts'
import type { strings } from './i18n.ts'
import type { Guild } from './rpg.ts'
import { type Hero, type Journal, moodOf, xpOf } from './model.ts'
import { type RegionId, REGIONS, TAVERN, guildLevel } from './world.ts'

// In a crowded guild each camp, and the tavern, shows this many heroes and the count of them all.
const MAX_TOKENS = 3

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
    const crest = crestView()
    title.append(crest.root, name, where)
    const note = el('small')
    const words = el('span')
    // Like the workspace, only where there is room.
    const lit = el('span', 'where', ` · ${t.signal}`)
    note.append(words, lit)
    lit.hidden = true
    const troops = el('span', 'number')
    crest.root.hidden = troops.hidden = true
    button.append(title, note, troops)
    root.append(button)
    return { button, crest, name, where, note: words, lit, troops }
  }
  const tavern = pin(TAVERN.x, TAVERN.y)
  tavern.name.textContent = t.regions.tavern
  tavern.button.onclick = actions.home
  const pins = REGIONS.map((region) => ({ region, ...pin(region.x, region.y) }))
  const tokens = new Map<string, { button: HTMLButtonElement; body: ReturnType<typeof walker> }>()

  function render(
    agents: Hero[],
    names: Map<string, string>,
    places: Map<string, RegionId>,
    journal: Journal,
    guild: Guild,
    // Empty while the guild is small enough to show everyone.
    clans: Clan[]
  ) {
    const top = guildLevel(journal)
    const now = Date.now()
    const ranked = clans.length ? byRank(agents, clans) : agents
    const away = ranked.filter((agent) => moodOf(agent.state) !== 'rest')
    tavern.note.textContent = t.resting(agents.length - away.length)

    for (const { region, button, crest, name, where, note, lit, troops } of pins) {
      const locked = top < region.unlock
      const living = ranked.filter((agent) => places.get(agent.key) === region.id)
      const busy = away.filter((agent) => places.get(agent.key) === region.id)
      const help = busy.find((agent) => moodOf(agent.state) === 'help')
      const names = [...new Set(living.map((agent) => agent.workspace))]
      name.textContent = t.regions[region.id]
      where.textContent = names.length ? ` · ${names[0]}${names.length > 1 ? ` +${names.length - 1}` : ''}` : ''
      note.textContent = locked ? t.locked(region.unlock) : help ? t.bubble.help : busy.length ? t.fighting : t.free
      button.className = `pin${locked ? ' locked' : help ? ' help' : busy.length ? ' fight' : ''}`
      const target = help ?? busy[0] ?? living[0]
      const camps = clans.filter((clan) => places.get(clan.leader.key) === region.id)
      // The plate is that of the clan calling, or else of the largest.
      const clan = camps.find((one) => !!help && one.members.includes(help)) ?? camps[0]
      crest.root.hidden = troops.hidden = !clan
      lit.hidden = !clan || !help
      if (clan) {
        crest.show(clan.crest)
        name.textContent = clan.name
        where.textContent = camps.length > 1 ? ` ${t.moreClans(camps.length - 1)}` : ` · ${t.regions[region.id]}`
        troops.textContent = String(living.length)
        if (help) note.textContent = `🔥 ${t.time(now - help.stateStartedAt)}`
        else if (clan.raid) note.textContent = t.raiding
      }
      button.title = clan ? `${camps.map((one) => t.clan(one.name)).join(', ')} · ${t.regions[region.id]}` : ''
      button.disabled = !target
      button.onclick = target ? () => actions.visit(target.key) : null
    }

    const placeOf = (agent: Hero) => (moodOf(agent.state) === 'rest' ? undefined : places.get(agent.key))
    const crowd = new Map<string, number>()
    const shown = ranked.flatMap((agent) => {
      const id = placeOf(agent)
      const slot = crowd.get(id ?? 'tavern') ?? 0
      crowd.set(id ?? 'tavern', slot + 1)
      return clans.length && slot >= MAX_TOKENS ? [] : [{ agent, id, slot }]
    })
    // Tokens stay in the page so that a change of place is a walk across the island.
    for (const [key, token] of tokens) {
      if (!shown.some(({ agent }) => agent.key === key)) {
        token.button.remove()
        tokens.delete(key)
      }
    }
    for (const { agent, id, slot } of shown) {
      let token = tokens.get(agent.key)
      if (!token) {
        const button = el('button', 'token')
        token = { button, body: walker(button) }
        tokens.set(agent.key, token)
        root.append(button)
      }
      token.body.dress(agent, xpOf(journal[agent.key]), moodOf(agent.state) === 'help' ? 'help' : null, guild.equipped[agent.key]?.pet, companionStage(guild, agent.key))
      const place = REGIONS.find((region) => region.id === id) ?? TAVERN
      const { button, body } = token
      button.title = `${names.get(agent.key)} · ${agent.workspace}`
      button.setAttribute('aria-label', button.title)
      // Side by side above the pin, alternating left and right.
      body.go(place.x + Math.ceil(slot / 2) * (slot % 2 ? 4 : -4), place.y - 4)
      button.onclick = () => actions.visit(agent.key)
    }
  }

  return { root, render }
}
