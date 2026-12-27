import { advanceDungeons, DUNGEON_GOLD } from '../ui/dungeon.ts'
import { chooseSpecialization } from '../ui/specialization.ts'
import { advanceCompanion } from '../ui/companions.ts'
import { advanceEvents, answerEvent } from '../ui/events.ts'
import { accumulateActivity, emptyActivity, pruneActivity } from '../ui/activity.ts'
import { workedSlices } from '../ui/work-time.ts'
import { waitedSlices } from '../ui/wait-time.ts'
import { renameGuild } from '../ui/guild-name.ts'
import { setEmblem } from '../ui/emblem.ts'
import type { OrcaWorkerApi } from 'orca/worker'
import {
  type Activity,
  CLASSES,
  type Hero,
  type Journal,
  type TavernState,
  MIN_TASK_MS,
  activityOf,
  level,
  moodOf,
  record,
  xpOf
} from '../ui/model.ts'
import { cleanName } from '../ui/sheet.ts'
import { tell, turn } from '../ui/chronicle.ts'
import { count, dayOf, settle } from '../ui/goals.ts'
import { settlePrestige } from '../ui/prestige.ts'
import { brew, build, effectOf, isWork, raise } from '../ui/works.ts'
import { byNeed, clansOf, crowded, raidOf, regionsOf } from '../ui/clans.ts'
import { type Sight, fateOf, follow, goneOf } from '../ui/legends.ts'
import { apprentice, graduate, mentorOf, settleIn } from '../ui/mentors.ts'
import { guildLevel } from '../ui/world.ts'
import { putOn } from '../ui/garb.ts'
import { type Look, type Placed, adopt, enrol, newRoster } from '../ui/roster.ts'
import { arrive, reportOf } from '../ui/report.ts'
import { isForged, outfit, smith, wearersOf } from '../ui/gear.ts'
import { portableChunks } from './portable.ts'
import { BACKUP_SLOTS, openStore, type Save } from './store.ts'
import { decodeImport, IMPORT_CHUNK, IMPORT_MAX } from './import-codec.ts'
import { type Guild, SLOTS, buy, equip, furnish, gainsOf, isDecor, isItem, newGuild, reclass, reward, unequip, wornBy } from '../ui/rpg.ts'

// Orca refuses a message over 256 KiB.
const MAX_MESSAGE_BYTES = 200 * 1024
const POLL_MS = 10_000
const MAX_IMPORTS = 8
const IMPORT_IDLE_MS = 5 * 60_000
// How long a finished tool stays on show, and a running one if its end is never reported.
const ACTIVITY_MS = 30_000
const RUNNING_MS = 30 * 60_000
const MAX_RUNNING = 20
const MAX_WORKSPACES = 40
// Diary lines sent of a hero who left.
const LAST_LINES = 3
const MAX_PROJECTS = 100
// Which workspaces are kept when there are more than that.
const URGENT = ['permission', 'working', 'active', 'done']
const STATUS_ITEM = 'tavern-status'

let timer: ReturnType<typeof setInterval> | undefined
let drawing: ReturnType<typeof setTimeout> | undefined

export default async function activate(orca: OrcaWorkerApi) {
  let state: TavernState = { heroes: [], journal: {}, guild: newGuild(), truncated: false }
  type Seen = { activity: Activity; until: number }
  // Per terminal: the tools under way, and the last one that ended.
  const tools = new Map<string, { running: Seen[]; last?: Seen }>()
  let observations = new Map<string, { hero: Hero; at: number }>()
  let synced = false
  // Every project Orca listed at the last look, by id.
  let projects = new Map<string, string>()
  // Only the worker writes, and changes memory first, so two writers never race.
  const store = await openStore(orca.storage, (message) => orca.log(message))
  state.guild = store.data.guild
  let ledger = store.data.activity ?? emptyActivity()
  let last = ''

  const withActivity = (hero: Hero): Hero => {
    const seen = hero.terminalId ? tools.get(hero.terminalId) : undefined
    if (!seen || hero.state !== 'working') return { ...hero, activity: null }
    const now = Date.now()
    const shown = seen.running.filter((one) => now < one.until).at(-1) ?? (seen.last && now < seen.last.until ? seen.last : null)
    return { ...hero, activity: shown?.activity ?? null }
  }

  const fits = (message: unknown) => new TextEncoder().encode(JSON.stringify(message)).length <= MAX_MESSAGE_BYTES

  /** What panels get: every hero's standing, and as much of the diaries on screen as fits. */
  function view(): TavernState {
    const present = new Set(state.heroes.map((hero) => hero.key))
    const left = new Set(state.gone?.map((hero) => hero.key))
    let sent = state
    for (const lines of [30, 8, 2, 0]) {
      const journal = Object.fromEntries(
        Object.entries(state.journal).map(([key, hero]) => {
          const shown = present.has(key) ? lines : left.has(key) ? Math.min(lines, LAST_LINES) : 0
          return [key, { ...hero, entries: shown ? hero.entries.slice(-shown) : [] }]
        })
      )
      sent = { ...sent, journal, backups: store.backups(), ...(store.tutorialDismissed && { tutorialDismissed: true }), ...(store.visit && { visit: store.visit }) }
      if (fits(sent)) return sent
    }
    // Only discard activity after trying to fit it alongside the trimmed diaries.
    sent = { ...sent, activity: [] }
    if (fits(sent)) return sent
    // Last resort: only those on screen.
    const journal = Object.fromEntries(Object.entries(sent.journal).filter(([key]) => present.has(key)))
    return { ...sent, journal, gone: [], projects: [], activity: [] }
  }

  function publish() {
    state = { ...state, heroes: state.heroes.map(withActivity) }
    const sent = view()
    const text = JSON.stringify(sent)
    if (text === last) return
    last = text
    orca.panels.post('tavern.changed', sent)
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
    const rows: Sight['rows'] = new Map()
    for (const workspace of workspaces) {
      // The home folder is listed as "~", which names nothing.
      const parts = new Set([workspace.project, workspace.name].filter((part) => part && part !== '~'))
      const place = [...parts].join(' · ') || 'home'
      const clan = workspace.project && workspace.project !== '~' ? workspace.project : place
      rows.set(workspace.id, { host: workspace.hostId ?? 'local', place, clan, clanId: workspace.projectId ?? clan })
    }
    const live = workspaces.filter((workspace) => workspace.status?.state !== 'inactive')
    // Where someone was at work at the last look, so that the end of a task is not missed.
    const watched = new Set(state.heroes.filter((hero) => hero.state !== 'done').map((hero) => hero.workspaceId))
    const rank = ({ id, status }: (typeof live)[number]) =>
      watched.has(id) ? 0 : status && URGENT.includes(status.state) ? URGENT.indexOf(status.state) : URGENT.length
    const kept = new Set(
      [...live]
        .sort((a, b) => rank(a) - rank(b) || (b.status?.lastActivityAt ?? 0) - (a.status?.lastActivityAt ?? 0))
        .slice(0, MAX_WORKSPACES)
    )
    const unseen = new Set(live.filter((one) => !kept.has(one)).map((one) => one.id))
    const found: (Placed & Pick<Hero, 'workspace' | 'clan'>)[] = []
    // In Orca's own order, so that heroes do not swap places as their states change.
    for (const workspace of live.filter((one) => kept.has(one))) {
      let agents
      try {
        agents = (await orca.host.call('agents.list', { workspaceId: workspace.id })).agents
      } catch {
        // A workspace removed meanwhile, or a remote host that is away: keep the others.
        unseen.add(workspace.id)
        continue
      }
      const { place, clan: project, clanId } = rows.get(workspace.id)!
      const clan = { id: clanId, name: project }
      for (const agent of agents) found.push({ ...agent, workspaceId: workspace.id, workspace: place, clan })
    }
    const out = live.filter((one) => !kept.has(one))
    // When Orca itself cut the list, nobody knows how many are missing.
    const leftOut = truncated ? undefined : { count: out.length, calling: out.filter((one) => one.status?.state === 'permission').length }
    // Orca refuses a message with a field set to undefined, so it is there or it is not.
    const sight: Sight = { rows, unseen, whole: !truncated }
    return { found, sight, truncated: truncated || out.length > 0, ...(leftOut && { leftOut }) }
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
    const { found, sight, ...room } = await collect()
    // No awaits until the new progress is whole in memory, so nothing sees it half done.
    const before = store.data
    const enrolled = enrol(before.roster, found)
    const present = new Set(enrolled.heroes.map((hero) => hero.key))
    const now = Date.now()
    ledger = pruneActivity(ledger, now)
    const followed = follow(enrolled.roster, enrolled.heroes, sight, before.journal, now)
    const heroes: Hero[] = enrolled.heroes.map((hero) => {
      const back = followed.roster.trails?.[hero.key]?.back
      return { ...hero, activity: null, ...(back && { back }) }
    })
    const adopted = adopt(before.journal, before.guild, heroes)
    const taught = apprentice(followed.roster, present, adopted.journal, adopted.guild, now)
    const library = effectOf(adopted.guild, 'library')
    const lessons = (key: string) => mentorOf(taught, key, adopted.journal, adopted.guild)?.percent ?? 0
    const next = record(adopted.journal, heroes, Date.now(), (key) => library + lessons(key) + gainsOf(wornBy(adopted.guild, key)).xp)
    // Only intervals bounded by two nearby observations are counted. A hero has one
    // checkpoint even if Orca lists the same hero through more than one session.
    const observed = new Map<string, Hero>()
    for (const hero of heroes) if (hero.clan && !observed.has(hero.key)) observed.set(hero.key, hero)
    for (const [key, hero] of observed) {
      const previous = observations.get(key)
      const project = hero.clan!
      if (previous?.hero.clan && previous.hero.clan.id !== project.id) {
        const d = new Date(now)
        const oldDay = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        ledger = accumulateActivity(ledger, { id: `${key}:${oldDay}:${now}:left`, day: oldDay, heroKey: key,
          projectKey: previous.hero.clan.id, projectName: previous.hero.clan.name, observedAt: now,
          workedMs: 0, waitedMs: 0, pending: 0, completions: [] }, now)
      }
      const intervals: { start: number; end: number; state: Hero['state'] }[] = []
      if (previous && previous.hero.session === hero.session && now >= previous.at && now - previous.at <= 180_000 && previous.hero.clan?.id === project.id) {
        const transition = Math.max(previous.at, Math.min(now, hero.stateStartedAt))
        if (hero.state === previous.hero.state) {
          // A later start reveals an unobserved transition. Only the current run is known.
          const start = hero.stateStartedAt > previous.hero.stateStartedAt ? transition : previous.at
          intervals.push({ start, end: now, state: hero.state })
        }
        else {
          // Earlier states may have changed more than once between observations.
          intervals.push({ start: transition, end: now, state: hero.state })
        }
      }
      const work = workedSlices(intervals.filter(i => i.state === 'working'))
      const wait = waitedSlices(intervals.filter(i => i.state === 'waiting' || i.state === 'blocked'))
      const day = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
      const today = day(now)
      const completionAt = Number.isFinite(hero.stateStartedAt) && hero.stateStartedAt <= now &&
        hero.stateStartedAt >= (adopted.journal[key]?.open?.startedAt ?? 0) ? hero.stateStartedAt : now
      const completionDay = day(completionAt)
      const completed = next.finished.filter(q => q.key === key).map(q => q.seed)
      const days = new Set([today, ...work.map(x => x.day), ...wait.map(x => x.day), ...(completed.length ? [completionDay] : [])])
      for (const date of days) {
        const isToday = date === today
        const [year, month, dayOfMonth] = date.split('-').map(Number) as [number, number, number]
        const midnight = new Date(year, month - 1, dayOfMonth + 1).getTime()
        const boundary = intervals.find(i => i.start < midnight && i.end >= midnight)
        const priorPending = ledger.rows.find(r => r.day === date && r.heroKey === key && r.projectKey === project.id)?.pending ?? 0
        ledger = accumulateActivity(ledger, { id: `${key}:${date}:${now}`, day: date, heroKey: key,
          projectKey: project.id, projectName: project.name, observedAt: now,
          workedMs: work.find(x => x.day === date)?.ms ?? 0, waitedMs: wait.find(x => x.day === date)?.ms ?? 0,
          pending: isToday ? Number(hero.state === 'waiting' || hero.state === 'blocked') : boundary ? Number(boundary.state === 'waiting' || boundary.state === 'blocked') : priorPending,
          completions: date === completionDay ? completed : [] }, now)
      }
    }
    observations = new Map([...observed].map(([key, hero]) => [key, { hero, at: now }]))
    const roster = graduate(taught, next.journal, now)
    // Before the victories of now, which belong to the new week.
    let guild = turn(adopted.guild, taught, adopted.journal, now)
    const places = regionsOf(heroes, guildLevel(next.journal))
    // As they stood until now, which is what the screens showed.
    const clans = next.finished.length && crowded(state.heroes) ? clansOf(state.heroes, state.journal) : []
    for (const quest of next.finished) {
      guild = advanceCompanion(guild, quest.key, quest.workedMs)
      const heroLevel = level(xpOf(next.journal[quest.key])).level
      const region = places.get(quest.key)
      guild = reward(guild, quest.key, quest.seed, Date.now(), heroLevel, quest.workedMs, region, !!raidOf(clans, quest.key))
      const loot = guild.log.at(-1)!
      guild = count(guild, next.journal, loot, quest.workedMs)
      const past = xpOf(adopted.journal[quest.key])
      const gained = xpOf(next.journal[quest.key]) - past
      const title = next.journal[quest.key]?.entries.at(-1)?.quest
      guild = { ...guild, week: tell(guild.week!, loot, roster.heroes[quest.key], gained, heroLevel - level(past).level, title) }
      // Like the missions, a work does not count quick replies.
      if (quest.workedMs >= MIN_TASK_MS) guild = raise(guild, Date.now())
    }
    const dungeonTurn = advanceDungeons(before.dungeons ?? [], heroes, next.journal, next.finished.filter((quest) => quest.workedMs >= MIN_TASK_MS), now, before.journal)
    if (dungeonTurn.paid.length) guild = { ...guild, gold: guild.gold + dungeonTurn.paid.length * DUNGEON_GOLD }
    guild = brew(settlePrestige(settle(guild, next.journal, now), next.journal), dayOf(now))
    guild = advanceEvents(guild, now, Math.random)
    if (guild.auto) {
      const { roster: { heroes: known, trails } } = before
      const arrived = heroes.filter(({ key }) => !known[key] || trails?.[key]?.left !== undefined)
      guild = outfit(guild, wearersOf(arrived, next.journal), [...present])
    }
    const activityChanged = JSON.stringify(before.activity ?? emptyActivity()) !== JSON.stringify(ledger)
    const save = { journal: next.journal, guild, roster, activity: ledger, dungeons: dungeonTurn.dungeons }
    const fitted = store.fitFor(save, present)
    store.data = fitted
    ledger = fitted.activity ?? emptyActivity()
    const changed = JSON.stringify(before.dungeons ?? []) !== JSON.stringify(dungeonTurn.dungeons) || activityChanged || fitted !== save || enrolled.changed || followed.changed || roster !== followed.roster || adopted.changed || next.changed || guild !== adopted.guild
    // A finished turn has no tool left running, whether or not its end was reported.
    for (const hero of heroes) if (hero.state === 'done' && hero.terminalId) tools.delete(hero.terminalId)

    const previous = state.heroes
    const gone = goneOf(fitted.roster, fitted.journal, fitted.guild, present, now)
    projects = new Map([...sight.rows.values()].map((row) => [row.clanId, row.clan]))
    const lost = gone.some((one) => fateOf(one) === 'legend' && (!one.clan || one.chosen))
    const known = [...projects].slice(0, MAX_PROJECTS).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))
    const shown = heroes.map((hero) => {
      const mentor = mentorOf(fitted.roster, hero.key, fitted.journal, fitted.guild)
      return mentor ? { ...hero, mentor } : hero
    })
    state = { heroes: shown, journal: fitted.journal, guild: fitted.guild, dungeons: fitted.dungeons ?? [], activity: ledger.rows, gone, ...(lost && { projects: known }), ...room }
    if (changed || store.dirty) {
      // A failed write is tried again on the next refresh; the screen need not wait for it.
      await store.write().catch((error) => orca.log(`save failed: ${error instanceof Error ? error.message : error}`))
    }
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

  // Orca waits on the hook before a tool, so the drawing waits for its own turn.
  function redraw() {
    drawing ??= setTimeout(() => {
      drawing = undefined
      try {
        publish()
      } catch (error) {
        orca.log(`redraw failed: ${error instanceof Error ? error.message : error}`)
      }
    }, 0)
  }
  function toolsOf(terminalId: string) {
    let seen = tools.get(terminalId)
    if (!seen) tools.set(terminalId, (seen = { running: [] }))
    return seen
  }
  // Both return nothing, always: this plugin watches tools and never refuses one.
  orca.hooks.on('agent.tool.before', (event) => {
    if (!event.terminalId) return
    const seen = toolsOf(event.terminalId)
    seen.running = [...seen.running, { activity: activityOf(event.tool), until: Date.now() + RUNNING_MS }].slice(-MAX_RUNNING)
    redraw()
  })
  orca.hooks.on('agent.tool.after', (event) => {
    if (!event.terminalId) return
    const seen = toolsOf(event.terminalId)
    const activity = activityOf(event.tool)
    const ended = seen.running.map((one) => one.activity).lastIndexOf(activity)
    if (ended >= 0) seen.running.splice(ended, 1)
    seen.last = { activity, until: Date.now() + ACTIVITY_MS }
    redraw()
  })

  orca.panels.handle('tavern.state', async () => {
    await refresh()
    return view()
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
    store.data = { ...store.data, guild: next }
    state = { ...state, guild: next }
    await store.write()
    publish()
    return { done: true }
  }
  const present = () => state.heroes.map((hero) => hero.key)

  /** Changes how a hero looks, in its record and on the screens. */
  function restyle(key: string, look: Look) {
    const { roster } = store.data
    store.data = { ...store.data, roster: { ...roster, heroes: { ...roster.heroes, [key]: look } } }
    // An outfit no longer picked by hand has to go from both.
    const restyled = ({ garb: _, ...hero }: Hero): Hero => ({ ...hero, ...look })
    state = { ...state, heroes: state.heroes.map((hero) => (hero.key === key ? restyled(hero) : hero)) }
  }

  orca.panels.handle('tavern.specialize', async ({ key, specialization }) => {
    if (!present().includes(key)) return { done: false }
    const path = chooseSpecialization(level(xpOf(store.data.journal[key])).level, specialization)
    if (!path) return { done: false }
    return change({ ...store.data.guild, specializations: { ...store.data.guild.specializations, [key]: path } })
  })

  orca.panels.handle('tavern.hero', async ({ key, name, heroClass, nickname }) => {
    const clean = typeof name === 'string' ? cleanName(name) : ''
    if (!clean || !CLASSES.includes(heroClass) || !present().includes(key)) return { done: false }
    restyle(key, { ...store.data.roster.heroes[key], name: clean, heroClass })
    const guild = reclass(store.data.guild, key, heroClass)
    if (typeof nickname !== 'string') return change(guild)
    const nicknames = { ...guild.nicknames }
    const cleaned = cleanName(nickname)
    if (cleaned) nicknames[key] = cleaned
    else delete nicknames[key]
    return change({ ...guild, nicknames })
  })

  orca.panels.handle('tavern.garb', async ({ key, garb }) => {
    const look = present().includes(key) ? store.data.roster.heroes[key] : undefined
    const dressed = look && putOn(look, garb, xpOf(store.data.journal[key]))
    if (!dressed) return { done: false }
    restyle(key, dressed)
    return change(store.data.guild)
  })

  orca.panels.handle('tavern.project', async ({ key, project }) => {
    const name = projects.get(project)
    const roster = name === undefined ? null : settleIn(store.data.roster, key, { id: project, name })
    if (!roster) return { done: false }
    store.data = { ...store.data, roster }
    await store.write()
    // The newcomers of that project meet their mentor.
    await refresh()
    return { done: true }
  })

  /** Shows progress that was swapped wholesale. */
  async function reload() {
    ledger = store.data.activity ?? emptyActivity()
    observations = new Map()
    state = { ...state, journal: store.data.journal, guild: store.data.guild, activity: ledger.rows }
    await refresh()
    publish()
  }

  let importId = 0
  // The sidebar and each open editor can prepare different files at the same time.
  type PendingImport = { expires: number } & ({ text: string } | { save: Save; revision: number })
  const imports = new Map<number, PendingImport>()
  function expireImports() {
    const now = Date.now()
    for (const [id, entry] of imports) if (entry.expires <= now) imports.delete(id)
  }
  orca.panels.handle('tavern.import.start', async () => {
    expireImports()
    if (imports.size >= MAX_IMPORTS) imports.delete(imports.keys().next().value!)
    const id = ++importId
    imports.set(id, { text: '', expires: Date.now() + IMPORT_IDLE_MS })
    return { id }
  })
  orca.panels.handle('tavern.import.chunk', async ({ id, chunk }) => {
    expireImports()
    const upload = imports.get(id)
    if (!upload || !('text' in upload) || typeof chunk !== 'string' ||
        chunk.length > IMPORT_CHUNK || upload.text.length + chunk.length > IMPORT_MAX) return { done: false }
    upload.text += chunk
    upload.expires = Date.now() + IMPORT_IDLE_MS
    return { done: true }
  })
  orca.panels.handle('tavern.import.preview', async ({ id }) => {
    expireImports()
    const upload = imports.get(id)
    if (!upload || !('text' in upload)) return { valid: false }
    const save = decodeImport(upload.text)
    if (!save) {
      imports.delete(id)
      return { valid: false }
    }
    imports.set(id, { save, revision: store.revision, expires: Date.now() + IMPORT_IDLE_MS })
    return { valid: true, heroes: Object.keys(save.roster.heroes).length, gold: save.guild.gold }
  })
  orca.panels.handle('tavern.import.cancel', async ({ id }) => {
    imports.delete(id)
    return { done: true }
  })
  orca.panels.handle('tavern.import.confirm', async ({ id }) => {
    expireImports()
    const preview = imports.get(id)
    if (!preview || !('save' in preview)) return { result: 'stale' as const }
    const { save, revision } = preview
    imports.delete(id)
    try {
      if (!(await store.importSave(save, revision))) return { result: 'stale' as const }
      await reload()
      return { result: 'done' as const }
    } catch { return { result: 'failed' as const } }
  })

  orca.panels.handle('tavern.reset', async () => {
    // Without a copy of what is there, nothing is erased.
    await store.keepBeforeReset()
    const { sound, auto } = store.data.guild
    store.data = { journal: {}, guild: { ...newGuild(), ...(sound !== undefined && { sound }), ...(auto && { auto }) }, roster: newRoster() }
    await store.write()
    await reload()
    return { done: true }
  })

  let exportId = 0
  const exports = new Map<number, string[]>()
  orca.panels.handle('tavern.export', async ({ id, index }) => {
    if (id === undefined) {
      const snapshot = store.data
      id = ++exportId
      exports.set(id, portableChunks(snapshot.activity ? { ...snapshot, activity: pruneActivity(snapshot.activity, Date.now()) } : snapshot))
      if (exports.size > 8) exports.delete(exports.keys().next().value!)
    }
    const chunks = exports.get(id)
    const part = index ?? 0
    if (!chunks || !Number.isInteger(part) || part < 0 || part >= chunks.length) throw new Error('Invalid export')
    const result = { id, index: part, total: chunks.length, chunk: chunks[part]! }
    if (part === chunks.length - 1) exports.delete(id)
    return result
  })

  orca.panels.handle('tavern.restore', async ({ slot }) => {
    if (!BACKUP_SLOTS.includes(slot) || !(await store.restore(slot))) return { done: false }
    await reload()
    return { done: true }
  })

  orca.panels.handle('tavern.tutorial.dismiss', async () => {
    try {
      await store.dismissTutorial()
      publish()
      return { done: true }
    } catch (error) {
      orca.log(`tutorial preference not saved: ${error instanceof Error ? error.message : error}`)
      return { done: false }
    }
  })
  orca.panels.handle('tavern.visit', async ({ close }) => {
    const now = Date.now()
    // Before the first look at the agents nobody can say that there is no news.
    const next = close === true ? { seen: now } : arrive(store.visit, now, (span) => !synced || !!reportOf(state, span))
    await store.keepVisit(next).catch((error) => orca.log(`visit not saved: ${error instanceof Error ? error.message : error}`))
    publish()
    return { done: true }
  })
  orca.panels.handle('tavern.read', async () => {
    const last = store.data.guild.editions?.at(-1)
    return change(last ? { ...store.data.guild, read: last.n } : null)
  })
  orca.panels.handle('tavern.event', async ({ start, accept }) => change(answerEvent(store.data.guild, start, accept, Date.now())))
  orca.panels.handle('tavern.guildName', async ({ name }) => change(renameGuild(store.data.guild, name)))
  orca.panels.handle('tavern.emblem', async ({ emblem }) => change(setEmblem(store.data.guild, emblem)))
  orca.panels.handle('tavern.sound', async ({ on }) => change({ ...store.data.guild, sound: on === true }))
  orca.panels.handle('tavern.buy', async ({ item }) => {
    const bought = isItem(item) ? buy(store.data.guild, item) : isDecor(item) ? furnish(store.data.guild, item) : null
    return change(bought && settle(bought, store.data.journal, Date.now()))
  })
  orca.panels.handle('tavern.build', async ({ work }) => change(isWork(work) ? build(store.data.guild, work) : null))
  orca.panels.handle('tavern.equip', async ({ key, item }) => {
    const hero = state.heroes.find((other) => other.key === key)
    return change(isItem(item) ? equip(store.data.guild, key, item, present(), hero?.heroClass) : null)
  })
  orca.panels.handle('tavern.unequip', async ({ key, slot }) =>
    change(SLOTS.includes(slot) && present().includes(key) ? unequip(store.data.guild, key, slot) : null)
  )
  orca.panels.handle('tavern.outfit', async () => {
    const { guild, journal } = store.data
    const next = outfit(guild, wearersOf(state.heroes, journal), present())
    return change(next === guild ? null : next)
  })
  orca.panels.handle('tavern.auto', async ({ on }) => change({ ...store.data.guild, auto: on === true }))
  orca.panels.handle('tavern.smith', async ({ item }) => {
    const made = isForged(item) ? smith(store.data.guild, item, present()) : null
    return change(made && settle(made, store.data.journal, Date.now()))
  })

  orca.commands.register('next', async () => {
    await refresh()
    const [hero] = [...state.heroes].sort(byNeed)
    if (!hero || moodOf(hero.state) !== 'help') return 'No agent needs you.'
    await visit(hero)
  })

  clearInterval(timer)
  clearTimeout(drawing)
  drawing = undefined
  timer = setInterval(() => {
    expireImports()
    void refresh()
  }, POLL_MS)
  void refresh()
}

export function deactivate() {
  clearInterval(timer)
  clearTimeout(drawing)
  drawing = undefined
}
