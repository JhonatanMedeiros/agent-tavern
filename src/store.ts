/**
 * The only writer of the plugin's storage. Progress is one value, so a write keeps all of it or
 * none, and it is kept under Orca's size limit. Older copies are kept to go back to.
 */
import type { OrcaWorkerApi } from 'orca/worker'
import { dayOf } from '../ui/goals.ts'
import type { ActivityLedger } from '../ui/activity.ts'
import type { Journal } from '../ui/model.ts'
import { type Roster, newRoster } from '../ui/roster.ts'
import type { Visit } from '../ui/report.ts'
import { type Guild, newGuild } from '../ui/rpg.ts'

export type Save = { journal: Journal; guild: Guild; roster: Roster; activity?: ActivityLedger; dungeons?: import('../ui/dungeon.ts').Dungeon[] }
export const BACKUP_SLOTS = ['daily', 'reset', 'earlier', 'restore', 'upgrade'] as const
export type BackupSlot = (typeof BACKUP_SLOTS)[number]
export type Backup = { slot: BackupSlot; at: number; heroes: number; gold: number }
type Stored = { at: number; save: Save }

// Orca refuses a value over 256 KiB.
const MAX_BYTES = 220 * 1024
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length

/**
 * Makes the save fit: diary lines go first, oldest heroes first. Only if that is not enough do whole
 * activity rows and then whole heroes go, oldest first and never a present hero. Sizes are tallied piece by piece.
 */
export function fit(save: Save, present: ReadonlySet<string> = new Set()): Save {
  let size = bytes(save)
  if (size <= MAX_BYTES) return save
  const journal = { ...save.journal }
  const stale = Object.keys(journal).sort((a, b) => journal[a]!.seen - journal[b]!.seen)
  for (const keep of [8, 3, 0]) {
    for (const key of stale) {
      const entries = keep ? journal[key]!.entries.slice(-keep) : []
      size -= bytes(journal[key]!.entries) - bytes(entries)
      journal[key] = { ...journal[key]!, entries }
      if (size <= MAX_BYTES) return { ...save, journal }
    }
  }

  // An encounter nobody here belongs to costs less than the history of the guild.
  if (save.dungeons) {
    const dungeons = save.dungeons.filter((one) => one.members.some((key) => present.has(key)))
    if (dungeons.length < save.dungeons.length) {
      save = { ...save, dungeons }
      const next = { ...save, journal }
      if (bytes(next) <= MAX_BYTES) return next
    }
  }

  if (save.activity) {
    // A checkpoint must leave with its row. Keep completion receipts as long as possible,
    // even when their row is gone, so an observed task is not counted twice.
    const activity = structuredClone(save.activity)
    const oldest = [...activity.rows].sort((a, b) => a.day.localeCompare(b.day))
    for (const row of oldest) {
      activity.rows = activity.rows.filter(r => r !== row)
      activity.pending = activity.pending.filter(p => !(p.day === row.day && p.heroKey === row.heroKey && p.projectKey === row.projectKey))
      const next = { ...save, journal, activity }
      if (bytes(next) <= MAX_BYTES) return next
    }
    activity.completions.sort((a, b) => a.day.localeCompare(b.day))
    while (activity.completions.length) {
      activity.completions.shift()
      const next = { ...save, journal, activity }
      if (bytes(next) <= MAX_BYTES) return next
    }
    save = { ...save, activity }
  }

  const sessions = Object.fromEntries(Object.entries(save.roster.sessions).slice(-50))
  const heroes = { ...save.roster.heroes }
  const careers = { ...save.guild.careers }
  const prestige = { ...save.guild.prestige }
  const equipped = { ...save.guild.equipped }
  const companions = { ...save.guild.companions }
  const specializations = { ...save.guild.specializations }
  const trails = { ...save.roster.trails }
  const parts: Record<string, unknown>[] = [journal, heroes, careers, prestige, equipped, companions, specializations, trails]
  const trimmed = (): Save => ({ ...save, journal, guild: { ...save.guild, careers, equipped, companions, specializations, ...(save.guild.prestige && { prestige }) }, roster: { heroes, sessions, trails } })
  size = bytes(trimmed())
  const known = new Set(parts.flatMap(Object.keys))
  const gone = [...known].filter((key) => !present.has(key)).sort((a, b) => (journal[a]?.seen ?? 0) - (journal[b]?.seen ?? 0))
  for (const key of gone) {
    if (size <= MAX_BYTES) break
    for (const part of parts) {
      // The key, its quotes, a colon and a comma go with the value.
      if (part[key] !== undefined) size -= bytes(part[key]) + bytes(key) + 2
      delete part[key]
    }
    for (const [session, hero] of Object.entries(sessions)) {
      if (hero !== key) continue
      size -= bytes(session) + bytes(hero) + 2
      delete sessions[session]
    }
  }
  return trimmed()
}

/** Nothing a player would miss: no task finished, nothing bought, the starting gold. */
const untouched = ({ journal, guild, activity }: Save) =>
  !activity?.rows.some(row => row.completed || row.workedMs || row.waitedMs || row.pending) &&
  Object.values(journal).every((hero) => !hero.quests && !hero.xp) &&
  !guild.name &&
  !Object.keys(guild.nicknames ?? {}).length &&
  guild.gold === newGuild().gold &&
  !Object.keys(guild.owned).length &&
  !guild.emblem &&
  !guild.decor?.length &&
  !guild.works &&
  !guild.building

const summary = (slot: BackupSlot, { at, save }: Stored): Backup => ({
  slot,
  at,
  heroes: Object.keys(save.journal).length,
  gold: save.guild.gold
})

export async function openStore(storage: OrcaWorkerApi['storage'], log: (message: string) => void = () => {}) {
  const read = async <T>(key: string) => (await storage.get(key)) as T | null
  const put = (key: string, value: unknown) => storage.set(key, value as never)
  const kept = new Map<BackupSlot, Backup>()
  const days = new Map<BackupSlot, string>()
  for (const slot of BACKUP_SLOTS) {
    const stored = await read<Stored>(`backup.${slot}`)
    if (!stored) continue
    kept.set(slot, summary(slot, stored))
    days.set(slot, dayOf(stored.at))
  }

  async function keep(slot: BackupSlot, save: Save) {
    const stored = { at: Date.now(), save: fit(save) }
    await put(`backup.${slot}`, stored)
    kept.set(slot, summary(slot, stored))
    days.set(slot, dayOf(stored.at))
  }

  // Apart from the save: it is not progress, and going back to a copy must not change it.
  let visit = (await read<Visit>('visit')) ?? undefined
  let tutorialDismissed = (await read<boolean>('tutorial.dismissed')) === true

  const empty = (): Save => ({ journal: {}, guild: newGuild(), roster: newRoster() })
  let written = await read<Save>('save')
  let data = written ?? empty()

  if (!written) {
    // Before there was one value there were three.
    const [journal, guild, roster] = await Promise.all([read<Journal>('journal'), read<Guild>('guild'), read<Roster>('roster')])
    if (journal || guild || roster) {
      data = { journal: journal ?? {}, guild: guild ?? newGuild(), roster: roster ?? newRoster() }
      await keep('upgrade', data)
      await put('save', fit(data))
      written = data
      for (const key of ['journal', 'guild', 'roster']) await storage.delete(key)
    }
  }

  // Writes run one at a time; a failed one leaves `dirty` set, so the next refresh tries again.
  let chain = Promise.resolve()
  let dirty = false
  let revision = 0
  let generation = 0
  // Heroes on screen, which a save too large to keep everyone must not drop.
  let present: ReadonlySet<string> = new Set()
  function write(): Promise<void> {
    dirty = true
    const attempt = chain.then(async () => {
      if (!dirty) return
      // The first write of a day keeps what the day started with.
      if (written && days.get('daily') !== dayOf(Date.now())) {
        // Without its copy the day's progress is still worth saving.
        await keep('daily', written).catch((error) => log(`daily copy failed: ${error instanceof Error ? error.message : error}`))
      }
      dirty = false
      const next = fit(data, present)
      try {
        await put('save', next)
        written = next
      } catch (error) {
        dirty = true
        throw error
      }
    })
    chain = attempt.catch(() => {})
    return attempt
  }

  return {
    get data() {
      return data
    },
    set data(next: Save) {
      if (JSON.stringify(data) !== JSON.stringify(next)) generation++
      const { activity: _oldActivity, ...oldProgress } = data
      const { activity: _newActivity, ...newProgress } = next
      // An offer coming or going, and the day an encounter was last seen, are no progress.
      const meaningful = (value: typeof oldProgress) => ({ ...value,
        guild: { ...value.guild, event: undefined },
        dungeons: value.dungeons?.map(({ day: _day, ...dungeon }) => dungeon),
        journal: Object.fromEntries(
        Object.entries(value.journal).map(([key, hero]) => {
          const { seen: _seen, open, ...rest } = hero
          if (!open) return [key, { ...rest, open }]
          const { seenAt: _seenAt, ...quest } = open
          return [key, { ...rest, open: quest }]
        })
      ) })
      if (JSON.stringify(meaningful(oldProgress)) !== JSON.stringify(meaningful(newProgress))) revision++
      data = next
    },
    get visit() {
      return visit
    },
    async keepVisit(next: Visit) {
      visit = next
      await put('visit', next)
    },
    get tutorialDismissed() {
      return tutorialDismissed
    },
    async dismissTutorial() {
      await put('tutorial.dismissed', true)
      tutorialDismissed = true
    },
    get dirty() {
      return dirty
    },
    write,
    /** Cuts `next` to size before it is shown, so memory and disk agree. */
    fitFor(next: Save, onScreen: ReadonlySet<string>): Save {
      present = onScreen
      return fit(next, present)
    },
    backups: () => [...kept.values()].sort((a, b) => b.at - a.at),
    /** Capture this revision when presenting a preview. */
    get revision() { return revision },
    /** Replaces a validated save only if the preview still describes the current state. */
    async importSave(next: Save, expected: number): Promise<boolean> {
      // Never silently discard progress from an imported file.
      if (bytes(next) > MAX_BYTES) throw new Error('import exceeds save limit')
      const attempt = chain.then(async () => {
        if (revision !== expected) return false
        const before = data
        const started = generation
        await keep('restore', before)
        if (generation !== started) return false
        await put('save', next)
        if (generation !== started) {
          // A synchronous caller changed memory while storage was writing. Preserve that change
          // and leave a failed reconciliation dirty for the normal write retry.
          dirty = true
          while (true) {
            const current = data
            const version = generation
            const fitted = fit(current, present)
            await put('save', fitted)
            written = fitted
            if (version === generation && current === data) {
              dirty = false
              return false
            }
          }
        }
        data = next
        revision++
        generation++
        written = next
        dirty = false
        return true
      })
      chain = attempt.then(() => {}, () => {})
      return attempt
    },
    /** Keeps what an erase is about to remove, moving the copy of the erase before out of its way. */
    async keepBeforeReset() {
      if (untouched(data)) return
      const previous = await read<Stored>('backup.reset')
      if (previous) {
        await put('backup.earlier', previous)
        kept.set('earlier', summary('earlier', previous))
      }
      await keep('reset', data)
    },
    /** Goes back to a copy, keeping what is being replaced. */
    async restore(slot: BackupSlot): Promise<boolean> {
      const stored = await read<Stored>(`backup.${slot}`)
      if (!stored) return false
      await keep('restore', data)
      data = stored.save
      revision++
      generation++
      await write()
      return true
    }
  }
}
