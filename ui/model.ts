/** Pure game rules: no DOM and no Orca calls, so `node --test` covers them. */
import { type Guild, questStart } from './rpg.ts'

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

export type Record_ = { entries: Entry[]; quests: number; seen: number; xp?: number }

export type Journal = { [heroKey: string]: Record_ }

export const CLASSES = ['mage', 'smith', 'ranger', 'knight', 'healer', 'rogue'] as const
export type HeroClass = (typeof CLASSES)[number]

export const NAMES = ['Lyra', 'Borin', 'Kael', 'Mira', 'Dorn', 'Sela', 'Theo', 'Nyx', 'Orin', 'Vela', 'Bram', 'Iris']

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
const MAX_HEROES = 100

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

/** Time spent working in the quest under way; waiting for an answer is not work. */
export function workedMs(entries: Entry[], end: number): number {
  let total = 0
  for (let i = entries.length - 1; i >= 0 && entries[i]!.mood !== 'rest'; i--) {
    if (entries[i]!.mood === 'adventure') total += (entries[i + 1]?.at ?? end) - entries[i]!.at
  }
  return total
}

/**
 * Adds each change of mood or quest to the journal. An entry is named by the state and when it
 * began, so two open views writing the same journal cannot count a quest twice.
 */
export function record(journal: Journal, agents: Agent[], now: number) {
  // Quests that ended in this pass, each with the name of the monster it fought.
  const finished: { key: string; seed: string; workedMs: number }[] = []
  const next: Journal = { ...journal }
  let changed = false
  for (const agent of agents) {
    const session = keyOf(agent)
    const key = (agent as Partial<Hero>).key ?? session
    if (!key) continue
    const hero = next[key] ?? { entries: [], quests: 0, seen: now }
    const id = `${agent.state}:${agent.stateStartedAt}`
    if (hero.entries.some((entry) => entry.id === id)) continue
    const mood = moodOf(agent.state)
    const previous = hero.entries.at(-1)
    const quest = agent.task?.title ?? agent.title ?? (agent as Partial<Hero>).workspace ?? null
    // Orca restamps a state that goes on; only a new mood or quest is worth a line.
    if (previous && previous.mood === mood && previous.quest === quest) continue
    // A quest counts when an adventure seen here ends, not for an agent that was already done.
    // Another session taking over the hero does not finish the one before.
    const same = !previous?.session || previous.session === session
    const won = mood === 'rest' && previous !== undefined && previous.mood !== 'rest' && same
    let xp = xpOf(hero)
    if (won) {
      const start = questStart(hero.entries)!
      const worked = workedMs(hero.entries, agent.stateStartedAt)
      xp += Math.round(XP_PER_QUEST * effort(worked))
      finished.push({ key, seed: `${key}:${start.id}`, workedMs: worked })
    }
    const entry = { id, at: agent.stateStartedAt, mood, quest, session }
    next[key] = {
      entries: [...hero.entries, entry].slice(-MAX_ENTRIES),
      quests: hero.quests + (won ? 1 : 0),
      seen: now,
      xp
    }
    changed = true
  }
  if (changed) {
    const keys = Object.keys(next)
    if (keys.length > MAX_HEROES) {
      keys.sort((a, b) => next[a]!.seen - next[b]!.seen)
      for (const key of keys.slice(0, keys.length - MAX_HEROES)) delete next[key]
    }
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
  workspaceId: string
  workspace: string
  activity: Activity | null
}

export type TavernState = { heroes: Hero[]; journal: Journal; guild: Guild; truncated: boolean }
