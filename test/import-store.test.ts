import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openStore } from '../src/store.ts'
import { newGuild } from '../ui/rpg.ts'
import { newRoster } from '../ui/roster.ts'

const save = (gold: number) => ({ journal: {}, guild: { ...newGuild(), gold }, roster: newRoster() })

async function fixture() {
  const disk: Record<string, any> = { save: save(100) }
  let fail = ''
  let hook: ((key: string) => Promise<void>) | undefined
  const storage = {
    async get(key: string) { return structuredClone(disk[key] ?? null) },
    async set(key: string, value: unknown) {
      if (hook) await hook(key)
      if (key === fail) throw new Error('disk full')
      disk[key] = structuredClone(value)
    },
    async delete(key: string) { delete disk[key] }
  }
  const store = await openStore(storage as never)
  return { store, disk, fail: (key: string) => { fail = key }, hook: (fn: typeof hook) => { hook = fn } }
}

test('import keeps recovery copy and publishes only after save succeeds', async () => {
  const { store, disk } = await fixture()
  const before = store.data
  const next = save(250)
  assert.equal(await store.importSave(next, store.revision), true)
  assert.deepEqual(disk['backup.restore'].save, before)
  assert.deepEqual(disk.save, next)
  assert.equal(store.data, next)
})

test('import leaves progress intact when backup or save fails', async () => {
  for (const key of ['backup.restore', 'save']) {
    const f = await fixture()
    const before = f.store.data
    f.fail(key)
    await assert.rejects(f.store.importSave(save(250), f.store.revision), /disk full/)
    assert.equal(f.store.data, before)
    assert.deepEqual(f.disk.save, before)
    if (key === 'save') assert.deepEqual(f.disk['backup.restore'].save, before)
  }
})

test('import rejects a stale preview and preserves concurrent updates during a save', async () => {
  const f = await fixture()
  const stale = f.store.revision
  f.store.data = save(110)
  assert.equal(await f.store.importSave(save(250), stale), false)
  assert.equal(f.disk['backup.restore'], undefined)
  let once = true
  f.hook(async (key) => {
    if (key === 'save' && once) {
      once = false
      f.store.data = save(120)
    }
  })
  assert.equal(await f.store.importSave(save(250), f.store.revision), false)
  assert.equal(f.store.data.guild.gold, 120)
  assert.equal(f.disk.save.guild.gold, 120)
})

test('import waits for an earlier queued write', async () => {
  const f = await fixture()
  let release!: () => void
  let entered!: () => void
  const blocked = new Promise<void>((resolve) => { release = resolve })
  const writing = new Promise<void>((resolve) => { entered = resolve })
  let once = true
  f.hook(async (key) => {
    if (key === 'save' && once) { once = false; entered(); await blocked }
  })
  f.store.data = save(140)
  const prior = f.store.write()
  await writing
  const importing = f.store.importSave(save(250), f.store.revision)
  release()
  await prior
  assert.equal(await importing, true)
  assert.equal(f.disk['backup.restore'].save.guild.gold, 140)
  assert.equal(f.disk.save.guild.gold, 250)
})

import { accumulateActivity, emptyActivity } from '../ui/activity.ts'
import { fit } from '../src/store.ts'

function activity() {
  const now = Date.now(), d = new Date(now)
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return accumulateActivity(emptyActivity(), { id: 'one', day, heroKey: 'hero', projectKey: 'project', projectName: 'Project', observedAt: now, workedMs: 5, waitedMs: 0, pending: 0, completions: ['task'] }, now)
}

test('activity survives writes, backups, restore and reopen', async () => {
  const f = await fixture()
  const ledger = activity()
  f.store.data = { ...f.store.data, activity: ledger }
  await f.store.write()
  await f.store.keepBeforeReset()
  f.store.data = save(200)
  await f.store.write()
  assert.equal(await f.store.restore('reset'), true)
  assert.deepEqual(f.disk.save.activity, ledger)
  const storage = { get: async (key: string) => structuredClone(f.disk[key] ?? null), set: async (key: string, value: unknown) => { f.disk[key] = structuredClone(value) }, delete: async (key: string) => { delete f.disk[key] } }
  const reopened = await openStore(storage as never)
  assert.deepEqual(reopened.data.activity, ledger)
})

test('diary is trimmed before metrics and metrics do not stale an import preview', async () => {
  const f = await fixture()
  const revision = f.store.revision
  f.store.data = { ...f.store.data, activity: activity() }
  assert.equal(f.store.revision, revision)
  assert.equal(await f.store.importSave(save(300), revision), true)
  const large = { ...save(100), journal: { hero: { entries: [{ id: 'x', at: 1, mood: 'rest' as const, quest: '', session: null }], quests: 0, seen: 1 } }, activity: activity() }
  const without = { journal: large.journal, guild: large.guild, roster: large.roster }
  large.journal.hero.entries[0]!.quest = 'q'.repeat(220 * 1024 - Buffer.byteLength(JSON.stringify(without)) - 100)
  const fitted = fit(large)
  assert.deepEqual(fitted.activity, large.activity)
  assert.deepEqual(fitted.journal.hero!.entries, [])
})

test('failed activity write can be retried without losing it', async () => {
  const f = await fixture()
  f.store.data = { ...f.store.data, activity: activity() }
  f.fail('save')
  await assert.rejects(f.store.write())
  assert.equal(f.store.dirty, true)
  f.fail('')
  await f.store.write()
  assert.deepEqual(f.disk.save.activity, f.store.data.activity)
})

test('import protects activity and quest checkpoints changed during either storage write', async () => {
  for (const blockedKey of ['backup.restore', 'save']) {
    const f = await fixture()
    const open = { id: 'long', session: 'session', startedAt: 1, worked: 0, since: 1, seenAt: 100 }
    f.store.data = { ...f.store.data, journal: { hero: { entries: [], quests: 0, seen: 100, open } } }
    await f.store.write()
    const revision = f.store.revision
    const ledger = activity()
    let once = true
    f.hook(async (key) => {
      if (key !== blockedKey || !once) return
      once = false
      f.store.data = { ...f.store.data, activity: ledger, journal: { hero: { entries: [], quests: 0, seen: 200, open: { ...open, seenAt: 200 } } } }
    })
    assert.equal(await f.store.importSave(save(250), revision), false)
    assert.equal(f.store.data.journal.hero!.open!.seenAt, 200)
    assert.deepEqual(f.store.data.activity, ledger)
    if (blockedKey === 'backup.restore') await f.store.write()
    assert.deepEqual(f.disk.save, f.store.data)
  }
})

test('an unchanged refresh during import does not reject it', async () => {
  const f = await fixture()
  f.hook(async (key) => { if (key === 'backup.restore') f.store.data = structuredClone(f.store.data) })
  assert.equal(await f.store.importSave(save(250), f.store.revision), true)
})
