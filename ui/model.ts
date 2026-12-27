/** Pure game rules: no DOM and no Orca calls, so `node --test` covers them. */
import type { Backup } from '../src/store.ts'
import type { Garb } from './garb.ts'
import type { Gone } from './legends.ts'
import type { Mentor } from './mentors.ts'
import type { Visit } from './report.ts'
import type { Guild } from './rpg.ts'

export type AgentState = 'working' | 'blocked' | 'waiting' | 'done'

export type Agent = {
  terminalId: string | null
  title: string | null
  agent: string | null
  state: AgentState
  stateStartedAt: number
  sessionId?: string | null
  task?: { title: string } | null
}

export type Mood = 'adventure' | 'help' | 'rest'

export type Entry = { id: string; at: number; mood: Mood; quest: string | null; session?: string | null }

/**
 * The task under way. It is kept apart from the diary, whose old lines are dropped. `since` is
 * when the current stretch of work began, null while waiting; `seenAt` when it was last watched.
 */
export type Quest = {
  id: string
  session: string
  startedAt: number
  worked: number
  since: number | null
  seenAt: number
}

export type Record_ = { entries: Entry[]; quests: number; seen: number; xp?: number; open?: Quest | null }

export type Journal = { [heroKey: string]: Record_ }

export const CLASSES = ['mage', 'smith', 'ranger', 'knight', 'healer', 'rogue'] as const
export type HeroClass = (typeof CLASSES)[number]

// Heroes last, so absent ones hold a name too: enough of them that two on screen rarely share one.
export const NAMES = [
  'Lyra', 'Borin', 'Kael', 'Mira', 'Dorn', 'Sela', 'Theo', 'Nyx', 'Orin', 'Vela', 'Bram', 'Iris',
  'Alda', 'Cael', 'Dara', 'Eryn', 'Faro', 'Gwen', 'Hugo', 'Isla', 'Joren', 'Kira', 'Loth', 'Maeve',
  'Nerys', 'Odin', 'Petra', 'Quinn', 'Rurik', 'Saga', 'Tamsin', 'Ulric', 'Wren', 'Xara', 'Yorick', 'Zora',
  'Anselm', 'Bryn', 'Corin', 'Delia', 'Edric', 'Freya', 'Garrick', 'Hilda', 'Ivo', 'Juno', 'Leif', 'Runa'
]

// Five minutes of work is a full task: 20 XP and a monster's full pay.
export const FULL_TASK_MS = 5 * 60_000
export const XP_PER_QUEST = 20
// Shorter than this is a quick reply: it pays a little but does not count for missions.
export const MIN_TASK_MS = 60_000

/** How much of a full task this much work is worth: a fifth at least, triple at most. */
export const effort = (workedMs: number) => Math.min(3, Math.max(0.2, workedMs / FULL_TASK_MS))

/** Records from before XP followed the time worked keep what their quests gave them. */
export const xpOf = (record: Record_ | undefined) => record?.xp ?? (record?.quests ?? 0) * XP_PER_QUEST
export const XP_PER_LEVEL = 100
const MAX_ENTRIES = 30
// A longer silence than this means nobody was watching: Orca was closed or asleep.
const GAP_MS = 3 * 60_000
const SEEN_EVERY_MS = 60_000

export function moodOf(state: AgentState): Mood {
  if (state === 'working') return 'adventure'
  return state === 'done' ? 'rest' : 'help'
}

/** A session outlives its terminal, so it names the hero when the agent reports one. */
export function keyOf(agent: Agent): string | null {
  return agent.sessionId || agent.terminalId
}

export function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  }
  return h >>> 0
}

/** Each key keeps its preferred class and name; a taken one moves to the next free. */
export function cast(keys: string[]): Map<string, { name: string; heroClass: HeroClass }> {
  const result = new Map<string, { name: string; heroClass: HeroClass }>()
  const classes = new Set<number>()
  const names = new Set<number>()
  for (const key of [...keys].sort()) {
    const pick = (size: number, taken: Set<number>): number => {
      if (taken.size >= size) taken.clear()
      let i = hash(key) % size
      while (taken.has(i)) i = (i + 1) % size
      taken.add(i)
      return i
    }
    result.set(key, {
      heroClass: CLASSES[pick(CLASSES.length, classes)]!,
      name: NAMES[pick(NAMES.length, names)]!
    })
  }
  return result
}

export function level(total: number): { level: number; xp: number } {
  return { level: 1 + Math.floor(total / XP_PER_LEVEL), xp: total % XP_PER_LEVEL }
}

/** Records from before the quest was kept apart still have it in their last diary lines. */
function fromEntries(entries: Entry[], session: string, now: number): Quest | null {
  let first = entries.length
  while (first > 0 && entries[first - 1]!.mood !== 'rest') first--
  const open = entries.slice(first)
  if (!open.length) return null
  const last = open.at(-1)!
  let worked = 0
  for (let i = 0; i < open.length - 1; i++) {
    if (open[i]!.mood === 'adventure') worked += open[i + 1]!.at - open[i]!.at
  }
  const since = last.mood === 'adventure' ? last.at : null
  return { id: open[0]!.id, session: last.session ?? session, startedAt: open[0]!.at, worked, since, seenAt: now }
}

export function openQuest(record: Record_ | undefined, now: number): Quest | null {
  if (!record) return null
  return record.open !== undefined ? record.open : fromEntries(record.entries, '', now)
}

/** Time spent working; waiting for an answer is not work. */
export const workedSoFar = (quest: Quest, end: number) =>
  quest.worked + (quest.since === null ? 0 : Math.max(0, end - quest.since))

/**
 * Follows each hero's task and writes its diary. `changed` says whether the journal needs saving.
 * `xpPercent` is what the library and a mentor add, for each hero.
 */
export function record(journal: Journal, agents: Agent[], now: number, xpPercent = (_key: string) => 0) {
  // Quests that ended in this pass, each with the name of the monster it fought.
  const finished: { key: string; seed: string; workedMs: number }[] = []
  const next: Journal = { ...journal }
  let changed = false
  for (const agent of agents) {
    // The demo's heroes come with their session already named.
    const session = keyOf(agent) ?? (agent as Partial<Hero>).session
    const key = (agent as Partial<Hero>).key ?? session
    if (!session || !key) continue
    const hero = next[key] ?? { entries: [], quests: 0, seen: now }
    const mood = moodOf(agent.state)
    const at = agent.stateStartedAt

    let open = hero.open !== undefined ? hero.open : fromEntries(hero.entries, session, now)
    if (open && open.session !== session) {
      // An agent first known by its terminal keeps its quest when it reports a session.
      // Any other session taking over the hero does not finish the one before.
      open = agent.sessionId && open.session === agent.terminalId ? { ...open, session } : null
    }
    const unwatched = !!open && open.since !== null && now - open.seenAt > GAP_MS
    if (open && unwatched) open = { ...open, worked: workedSoFar(open, open.seenAt), since: null }

    let quests = hero.quests
    let xp = xpOf(hero)
    if (mood === 'rest') {
      // A quest counts when work seen here ends, not for an agent that was already done.
      if (open) {
        const worked = workedSoFar(open, at)
        quests += 1
        xp += Math.round((XP_PER_QUEST * effort(worked) * (100 + xpPercent(key))) / 100)
        finished.push({ key, seed: `${key}:${open.id}`, workedMs: worked })
      }
      open = null
    } else {
      open ??= { id: `${agent.state}:${at}`, session, startedAt: at, worked: 0, since: null, seenAt: now }
      if (mood === 'adventure' && open.since === null) {
        open = { ...open, since: unwatched ? now : at, seenAt: now }
      } else if (mood === 'help' && open.since !== null) {
        open = { ...open, worked: workedSoFar(open, at), since: null }
      }
      if (now - open.seenAt >= SEEN_EVERY_MS) open = { ...open, seenAt: now }
    }

    const id = `${agent.state}:${at}`
    const previous = hero.entries.at(-1)
    const quest = agent.task?.title ?? agent.title ?? (agent as Partial<Hero>).workspace ?? null
    // Orca restamps a state that goes on; only a new mood, quest or session is worth a line.
    const repeated =
      hero.entries.some((entry) => entry.id === id && (entry.session ?? session) === session) ||
      (previous?.mood === mood && previous.quest === quest && (previous.session ?? session) === session)
    const moved = quests !== hero.quests || JSON.stringify(open) !== JSON.stringify(hero.open ?? null)
    if (repeated && !moved) continue
    const entries = repeated ? hero.entries : [...hero.entries, { id, at, mood, quest, session }].slice(-MAX_ENTRIES)
    next[key] = { entries, quests, seen: now, xp, open }
    changed = true
  }
  return { journal: next, changed, finished }
}

export const ACTIVITIES = ['read', 'forge', 'run', 'search', 'other'] as const
export type Activity = (typeof ACTIVITIES)[number]

/** Only the category of a tool is kept. Agents name their tools differently, so match by word. */
export function activityOf(tool: string): Activity {
  const name = tool.toLowerCase()
  if (/search|grep|glob|find|fetch|web|browse/.test(name)) return 'search'
  if (/edit|write|patch|replace|create/.test(name)) return 'forge'
  if (/read|view|cat|list|^ls$/.test(name)) return 'read'
  if (/bash|shell|exec|command|terminal|run/.test(name)) return 'run'
  return 'other'
}

export type Hero = Agent & {
  key: string
  session: string
  name: string
  heroClass: HeroClass
  /** Clothes picked by hand, in place of the finest it has earned. */
  garb?: Garb
  workspaceId: string
  workspace: string
  /** Its project, shared by every workspace of the same one. */
  clan?: { id: string; name: string }
  /** Its last return from an absence, and when that began. */
  back?: { at: number; left: number }
  /** The legend who teaches it, while there is something to learn. */
  mentor?: Mentor
  activity: Activity | null
}

export type TavernState = {
  dungeons?: import('./dungeon.ts').Dungeon[]
  activity?: import('./activity.ts').ActivityRow[]
  heroes: Hero[]
  journal: Journal
  guild: Guild
  truncated: boolean
  /** Workspaces there was no room for, and how many of them wait for an answer. */
  leftOut?: { count: number; calling: number }
  visit?: Visit
  tutorialDismissed?: boolean
  /** Heroes who left. */
  gone?: Gone[]
  /** Those a legend of unknown origin may have come from; there only when one needs it. */
  projects?: { id: string; name: string }[]
  backups?: Backup[]
}
