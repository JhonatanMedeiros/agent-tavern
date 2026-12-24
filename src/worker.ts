import type { OrcaWorkerApi } from 'orca/worker'
import {
  type Activity,
  CLASSES,
  type Hero,
  type Journal,
  type TavernState,
  activityOf,
  level,
  moodOf,
  record,
  xpOf
} from '../ui/model.ts'
import { cleanName } from '../ui/sheet.ts'
import { count, settle } from '../ui/goals.ts'
import { assign, guildLevel } from '../ui/world.ts'
import { type Placed, type Roster, adopt, enrol, newRoster } from '../ui/roster.ts'
import { type Guild, SLOTS, buy, equip, isItem, newGuild, reclass, reward, unequip } from '../ui/rpg.ts'

const JOURNAL_KEY = 'journal'
const GUILD_KEY = 'guild'
const ROSTER_KEY = 'roster'
const POLL_MS = 10_000
const ACTIVITY_MS = 30_000
const MAX_WORKSPACES = 40
const STATUS_ITEM = 'tavern-status'

let timer: ReturnType<typeof setInterval> | undefined

export default async function activate(orca: OrcaWorkerApi) {
  let state: TavernState = { heroes: [], journal: {}, guild: newGuild(), truncated: false }
  const activities = new Map<string, { activity: Activity; at: number }>()
  let synced = false
  // Only the worker writes the guild, and changes it in memory first, so two writers never race.
  let guild = ((await orca.storage.get(GUILD_KEY)) ?? newGuild()) as Guild
  state.guild = guild
  let roster = ((await orca.storage.get(ROSTER_KEY)) ?? newRoster()) as Roster
  let last = ''

  const withActivity = (hero: Hero): Hero => {
    const seen = hero.terminalId ? activities.get(hero.terminalId) : undefined
    const fresh = seen && hero.state === 'working' && Date.now() - seen.at < ACTIVITY_MS
    return { ...hero, activity: fresh ? seen.activity : null }
  }

  function publish() {
    state = { ...state, heroes: state.heroes.map(withActivity) }
    const text = JSON.stringify(state)
    if (text === last) return
    last = text
    orca.panels.post('tavern.changed', state)
  }

  async function updateStatusBar() {
    const help = state.heroes.filter((hero) => moodOf(hero.state) === 'help').length
    const busy = state.heroes.filter((hero) => hero.state === 'working').length
    await orca.host.call('statusBar.update', {
      id: STATUS_ITEM,
      text: help ? `⚔ ${busy}  ! ${help}` : `⚔ ${busy}`,
      tone: help ? 'warning' : 'neutral'
    })
  }

  async function collect() {
    const { workspaces, truncated } = await orca.host.call('workspace.list', { includeStatus: true })
    const live = workspaces.filter((workspace) => workspace.status?.state !== 'inactive')
    const found: (Placed & { workspace: string })[] = []
    for (const workspace of live.slice(0, MAX_WORKSPACES)) {
      let agents
      try {
        agents = (await orca.host.call('agents.list', { workspaceId: workspace.id })).agents
      } catch {
        // A workspace removed meanwhile, or a remote host that is away: keep the others.
        continue
      }
      // The home folder is listed as "~", which names nothing.
      const parts = new Set([workspace.project, workspace.name].filter((part) => part && part !== '~'))
      const name = [...parts].join(' · ') || 'home'
      for (const agent of agents) found.push({ ...agent, workspaceId: workspace.id, workspace: name })
    }
    return { found, truncated: truncated || live.length > MAX_WORKSPACES }
  }

  async function notify(previous: Hero[], next: Hero[]) {
    if ((await orca.settings.get('notify')) !== true) return
    for (const hero of next) {
      const before = previous.find((other) => other.key === hero.key)
      if (moodOf(hero.state) !== 'help' || (before && moodOf(before.state) === 'help')) continue
      await orca.host.call('notifications.show', { title: 'Agent Tavern', body: `${hero.workspace}: ! ${hero.agent ?? ''}` })
    }
  }

  async function load() {
    const { found, truncated } = await collect()
    const stored = ((await orca.storage.get(JOURNAL_KEY)) ?? {}) as Journal
    const enrolled = enrol(roster, found)
    roster = enrolled.roster
    if (enrolled.changed) await orca.storage.set(ROSTER_KEY, roster)
    const heroes: Hero[] = enrolled.heroes.map((hero) => ({ ...hero, activity: null }))
    const adopted = adopt(stored, guild, heroes)
    guild = adopted.guild
    const next = record(adopted.journal, heroes, Date.now())
    if (next.changed || adopted.changed) await orca.storage.set(JOURNAL_KEY, next.journal)
    const places = assign(heroes.map((hero) => hero.workspaceId), guildLevel(next.journal))
    for (const quest of next.finished) {
      const heroLevel = level(xpOf(next.journal[quest.key])).level
      const region = places.get(heroes.find((hero) => hero.key === quest.key)!.workspaceId)
      guild = reward(guild, quest.key, quest.seed, Date.now(), heroLevel, quest.workedMs, region)
      guild = count(guild, next.journal, guild.log.at(-1)!, quest.workedMs)
    }
    const settled = settle(guild, next.journal, Date.now())
    const paid = settled !== guild
    guild = settled
    if (next.finished.length || adopted.changed || paid) await orca.storage.set(GUILD_KEY, guild)
    const previous = state.heroes
    state = { heroes, journal: next.journal, guild, truncated }
    publish()
    await updateStatusBar()
    if (synced) await notify(previous, heroes)
    synced = true
  }

  // One refresh at a time, and at most one more waiting: events arrive in bursts.
  let running: Promise<void> | null = null
  let queued: Promise<void> | null = null
  function refresh(): Promise<void> {
    if (!running) {
      running = load()
        .catch((error) => orca.log(`refresh failed: ${error instanceof Error ? error.message : error}`))
        .finally(() => (running = null))
      return running
    }
    queued ??= running.then(() => {
      queued = null
      return refresh()
    })
    return queued
  }

  orca.events.on('agent.status.changed', () => void refresh())

  orca.hooks.on('agent.tool.after', (event) => {
    if (!event.terminalId) return
    activities.set(event.terminalId, { activity: activityOf(event.tool), at: Date.now() })
    publish()
  })

  orca.panels.handle('tavern.state', async () => {
    await refresh()
    return state
  })

  // A native chat has no terminal, so the closest Orca offers is showing its workspace.
  async function visit(hero: Hero): Promise<boolean> {
    if (hero.terminalId) return (await orca.host.call('terminal.focus', { terminalId: hero.terminalId })).focused
    return (await orca.host.call('workspace.open', { workspaceId: hero.workspaceId })).opened
  }

  orca.panels.handle('tavern.focus', async ({ key }) => {
    // Only a hero on screen can be visited.
    const hero = state.heroes.find((other) => other.key === key)
    return { focused: hero ? await visit(hero) : false }
  })

  async function change(next: Guild | null) {
    if (!next) return { done: false }
    guild = next
    state = { ...state, guild }
    await orca.storage.set(GUILD_KEY, guild)
    publish()
    return { done: true }
  }
  const present = () => state.heroes.map((hero) => hero.key)

  // Changes that a refresh under way would overwrite wait for it to finish.
  async function idle() {
    while (running) await running
  }

  orca.panels.handle('tavern.hero', async ({ key, name, heroClass }) => {
    await idle()
    const clean = typeof name === 'string' ? cleanName(name) : ''
    if (!clean || !CLASSES.includes(heroClass) || !present().includes(key)) return { done: false }
    const look = { name: clean, heroClass }
    roster = { ...roster, heroes: { ...roster.heroes, [key]: look } }
    state = { ...state, heroes: state.heroes.map((hero) => (hero.key === key ? { ...hero, ...look } : hero)) }
    await orca.storage.set(ROSTER_KEY, roster)
    return change(reclass(guild, key, heroClass))
  })

  orca.panels.handle('tavern.reset', async () => {
    await idle()
    // Held as the running task, so no refresh reads storage half erased.
    running = (async () => {
      guild = { ...newGuild(), sound: guild.sound }
      roster = newRoster()
      await orca.storage.set(JOURNAL_KEY, {})
      await orca.storage.set(GUILD_KEY, guild)
      await orca.storage.set(ROSTER_KEY, roster)
    })().finally(() => (running = null))
    await running
    await refresh()
    return { done: true }
  })

  orca.panels.handle('tavern.sound', async ({ on }) => change({ ...guild, sound: on === true }))
  orca.panels.handle('tavern.buy', async ({ item }) => change(isItem(item) && buy(guild, item) ? settle(buy(guild, item)!, state.journal, Date.now()) : null))
  orca.panels.handle('tavern.equip', async ({ key, item }) => {
    const hero = state.heroes.find((other) => other.key === key)
    return change(isItem(item) ? equip(guild, key, item, present(), hero?.heroClass) : null)
  })
  orca.panels.handle('tavern.unequip', async ({ key, slot }) =>
    change(SLOTS.includes(slot) && present().includes(key) ? unequip(guild, key, slot) : null)
  )

  orca.commands.register('next', async () => {
    await refresh()
    const hero = state.heroes.find((other) => moodOf(other.state) === 'help')
    if (!hero) return 'No agent needs you.'
    await visit(hero)
  })

  timer = setInterval(() => void refresh(), POLL_MS)
  void refresh()
}

export function deactivate() {
  clearInterval(timer)
}
