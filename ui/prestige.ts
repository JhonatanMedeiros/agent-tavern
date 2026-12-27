/** Lasting milestones for each hero. Receipts follow the hero key across sessions. */
import { type Journal, level, xpOf } from './model.ts'
import type { Guild } from './rpg.ts'

export const PRESTIGE = [
  { level: 10, gold: 250 },
  { level: 20, gold: 500 },
  { level: 30, gold: 1000 }
] as const

/** Pay every newly reached milestone once, including milestones reached by older saves. */
export function settlePrestige(guild: Guild, journal: Journal): Guild {
  let receipts = guild.prestige
  let gold = 0
  for (const [key, record] of Object.entries(journal)) {
    const reached = PRESTIGE.filter(one => level(xpOf(record)).level >= one.level).length
    const paid = receipts?.[key] ?? 0
    if (reached <= paid) continue
    gold += PRESTIGE.slice(paid, reached).reduce((sum, one) => sum + one.gold, 0)
    receipts = { ...receipts, [key]: reached }
  }
  return gold ? { ...guild, gold: guild.gold + gold, prestige: receipts } : guild
}
