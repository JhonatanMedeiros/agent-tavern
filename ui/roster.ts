/** Heroes that last: one per agent in each workspace, whichever session is playing them. Pure rules. */
import { type Agent, type HeroClass, type Journal, CLASSES, NAMES, cast, keyOf, xpOf } from './model.ts'
import type { Garb } from './garb.ts'
import type { Trail } from './legends.ts'
import type { Guild } from './rpg.ts'

const MAX_SESSIONS = 300
const MAX_ENTRIES = 30

/** `garb` is there only when one was picked by hand. */
export type Look = { name: string; heroClass: HeroClass; garb?: Garb }
export type Roster = { heroes: { [heroKey: string]: Look }; sessions: { [session: string]: string }; trails?: { [heroKey: string]: Trail } }
export const newRoster = (): Roster => ({ heroes: {}, sessions: {} })

export type Placed = Agent & { workspaceId: string }
export type Cast = Placed & Look & { key: string; session: string }

/** The preferred value unless another hero has it, then the next one free. */
function free<T>(all: readonly T[], preferred: T, used: T[]): T {
  const taken = used.length % all.length
  const recent = new Set(taken ? used.slice(-taken) : [])
  const start = all.indexOf(preferred)
  for (let i = 0; i < all.length; i++) {
    const value = all[(start + i) % all.length]!
    if (!recent.has(value)) return value
  }
  return preferred
}

/**
 * Gives each agent its hero. Those at work come first, each with a hero of its own; a finished
 * session whose hero is already on duty is left out rather than becoming a second character.
 */
export function enrol<T extends Placed>(roster: Roster, agents: T[]) {
  const next: Roster = { ...roster, heroes: { ...roster.heroes }, sessions: { ...roster.sessions } }
  const present = agents.flatMap((agent) => {
    const session = keyOf(agent)
    return session ? [{ agent, session }] : []
  })
  const looks = cast(present.map((one) => one.session))
  const onDuty = new Map<string, T & Look & { key: string; session: string }>()
  const busy = (one: { agent: T }) => (one.agent.state === 'done' ? 1 : 0)
  present.sort((a, b) => busy(a) - busy(b) || b.agent.stateStartedAt - a.agent.stateStartedAt)
  const groupOf = (agent: T) => `${agent.workspaceId}|${agent.agent ?? 'agent'}|`

  // Heroes already at work are spoken for before any newcomer picks one.
  const reserved = new Map<string, string>()
  for (const { agent, session } of present) {
    // A session first known by its terminal keeps that hero.
    const key = next.sessions[session] ?? (agent.terminalId ? next.sessions[agent.terminalId] : undefined)
    if (agent.state !== 'done' && key?.startsWith(groupOf(agent)) && !reserved.has(key)) reserved.set(key, session)
  }
  const taken = (key: string, session: string) => onDuty.has(key) || (reserved.get(key) ?? session) !== session

  for (const { agent, session } of present) {
    const group = groupOf(agent)
    let key = next.sessions[session] ?? (agent.terminalId ? next.sessions[agent.terminalId] : undefined)
    if (!key?.startsWith(group) || taken(key, session)) {
      if (agent.state === 'done' && onDuty.has(`${group}0`)) continue
      let n = 0
      while (taken(`${group}${n}`, session)) n++
      key = `${group}${n}`
    }
    if (!next.heroes[key]) {
      const known = Object.values(next.heroes)
      const look = looks.get(session)!
      next.heroes[key] = {
        name: free(NAMES, look.name, known.map((hero) => hero.name)),
        heroClass: free(CLASSES, look.heroClass, known.map((hero) => hero.heroClass))
      }
    }
    delete next.sessions[session]
    next.sessions[session] = key
    onDuty.set(key, { ...agent, ...next.heroes[key]!, key, session })
  }

  for (const old of Object.keys(next.sessions).slice(0, -MAX_SESSIONS)) delete next.sessions[old]
  return { roster: next, heroes: [...onDuty.values()], changed: JSON.stringify(next) !== JSON.stringify(roster) }
}

/** Progress saved under a session, from before heroes lasted, moves to its hero. */
export function adopt(journal: Journal, guild: Guild, heroes: { key: string; session: string }[]) {
  const nextJournal = { ...journal }
  let nextGuild = guild
  let changed = false
  for (const { key, session } of heroes) {
    const old = nextJournal[session]
    const gear = nextGuild.equipped[session]
    if (!old && !gear) continue
    changed = true
    if (old) {
      const kept = nextJournal[key]
      nextJournal[key] = {
        entries: [...(kept?.entries ?? []), ...old.entries].sort((a, b) => a.at - b.at).slice(-MAX_ENTRIES),
        quests: (kept?.quests ?? 0) + old.quests,
        seen: Math.max(kept?.seen ?? 0, old.seen),
        xp: xpOf(kept) + xpOf(old)
      }
      const open = kept?.open ?? old.open
      if (open !== undefined) nextJournal[key] = { ...nextJournal[key]!, open }
      delete nextJournal[session]
    }
    // A legacy session may already have been paid before it was matched to its hero.
    const prestige = nextGuild.prestige && { ...nextGuild.prestige }
    if (prestige && prestige[session] !== undefined) {
      prestige[key] = Math.max(prestige[key] ?? 0, prestige[session]!)
      delete prestige[session]
    }
    const equipped = { ...nextGuild.equipped }
    if (gear) equipped[key] = { ...gear, ...equipped[key] }
    delete equipped[session]
    const log = nextGuild.log.map((loot) => (loot.hero === session ? { ...loot, hero: key } : loot))
    nextGuild = { ...nextGuild, equipped, log, ...(prestige && { prestige }) }
  }
  return { journal: nextJournal, guild: nextGuild, changed }
}
