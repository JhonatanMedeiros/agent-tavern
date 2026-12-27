/** Optional tavern events. Time and random draws are supplied by the caller. */
import type { Guild } from './rpg.ts'

export const EVENT_INTERVAL = 4 * 60 * 60_000
export const EVENT_DURATION = 30 * 60_000
export const EVENT_KINDS = ['merchant', 'visitor', 'invasion'] as const
export type EventKind = (typeof EVENT_KINDS)[number]
export type TavernEvent = { next: number; active?: { kind: EventKind; start: number; success: boolean }; result?: 'won' | 'lost' | 'skipped' }

/** Missed events expire without a reward; a long absence never creates a backlog. */
export function advanceEvents(guild: Guild, now: number, random: () => number): Guild {
  const event = guild.event
  if (!event) return { ...guild, event: { next: now + EVENT_INTERVAL } }
  if (event.active) {
    if (now < event.active.start + EVENT_DURATION) return guild
    return { ...guild, event: { next: now + EVENT_INTERVAL, result: 'skipped' } }
  }
  if (now < event.next) return guild
  const kind = EVENT_KINDS[Math.min(EVENT_KINDS.length - 1, Math.max(0, Math.floor(random() * EVENT_KINDS.length)))]!
  return { ...guild, event: { next: now + EVENT_DURATION, active: { kind, start: now, success: random() < 0.7 } } }
}

/** The start time identifies the offer and prevents stale or repeated requests from paying. */
export function answerEvent(guild: Guild, start: number, accept: boolean, now: number): Guild | null {
  const active = guild.event?.active
  if (!active || active.start !== start || now >= active.start + EVENT_DURATION || now < active.start || typeof accept !== 'boolean') return null
  const won = accept && active.success
  return { ...guild, gold: guild.gold + (won ? 50 : 0), event: { next: now + EVENT_INTERVAL, result: accept ? (won ? 'won' : 'lost') : 'skipped' } }
}
