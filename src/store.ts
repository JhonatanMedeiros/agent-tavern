/**
 * The only writer of the plugin's storage. Progress is one value, so a write keeps all of it or
 * none, and it is kept under Orca's size limit. Older copies are kept to go back to.
 */
import type { OrcaWorkerApi } from 'orca/worker'
import { dayOf } from '../ui/goals.ts'
import type { Journal } from '../ui/model.ts'
import { type Roster, newRoster } from '../ui/roster.ts'
import { type Guild, newGuild } from '../ui/rpg.ts'

export type Save = { journal: Journal; guild: Guild; roster: Roster }
export const BACKUP_SLOTS = ['daily', 'reset', 'restore', 'upgrade'] as const
export type BackupSlot = (typeof BACKUP_SLOTS)[number]
export type Backup = { slot: BackupSlot; at: number; heroes: number; gold: number }
type Stored = { at: number; save: Save }

// Orca refuses a value over 256 KiB.
const MAX_BYTES = 220 * 1024
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length

/** Gives up diary lines, oldest heroes first, until the save fits. Levels and items stay. */
export function fit(save: Save): Save {
  if (bytes(save) <= MAX_BYTES) return save
  const journal = { ...save.journal }
  const stale = Object.keys(journal).sort((a, b) => journal[a]!.seen - journal[b]!.seen)
  for (const keep of [8, 3, 0]) {
    for (const key of stale) {
      journal[key] = { ...journal[key]!, entries: keep ? journal[key]!.entries.slice(-keep) : [] }
      if (bytes({ ...save, journal }) <= MAX_BYTES) return { ...save, journal }
    }
  }
  const sessions = Object.fromEntries(Object.entries(save.roster.sessions).slice(-50))
  return { ...save, journal, roster: { ...save.roster, sessions } }
}

const summary = (slot: BackupSlot, { at, save }: Stored): Backup => ({
  slot,
  at,
  heroes: Object.keys(save.journal).length,
  gold: save.guild.gold
})

export async function openStore(storage: OrcaWorkerApi['storage']) {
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
  function write(): Promise<void> {
    dirty = true
    const attempt = chain.then(async () => {
      if (!dirty) return
      // The first write of a day keeps what the day started with.
      if (written && days.get('daily') !== dayOf(Date.now())) await keep('daily', written)
      dirty = false
      const next = fit(data)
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
      data = next
    },
    get dirty() {
      return dirty
    },
    write,
    backups: () => [...kept.values()].sort((a, b) => b.at - a.at),
    /** Keeps the current progress under `slot`. */
    keep: (slot: BackupSlot) => keep(slot, data),
    /** Goes back to a copy, keeping what is being replaced. */
    async restore(slot: BackupSlot): Promise<boolean> {
      const stored = await read<Stored>(`backup.${slot}`)
      if (!stored) return false
      await keep('restore', data)
      data = stored.save
      await write()
      return true
    }
  }
}
