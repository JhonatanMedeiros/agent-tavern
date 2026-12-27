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
