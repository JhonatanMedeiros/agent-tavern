import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { newGuild } from '../ui/rpg.ts'
import { ACHIEVEMENTS } from '../ui/goals.ts'
import { newRoster } from '../ui/roster.ts'
import { decodeImport } from '../src/import-codec.ts'
import { deactivate } from '../src/worker.ts'
import { start } from './fake-orca.ts'

after(deactivate)

test('event decision and prestige settlement coexist across save, portable validation and reopen', async () => {
  const now = Date.now()
  const save = {
    journal: { hero: { entries: [], quests: 0, seen: now, xp: 900 } },
    roster: newRoster(),
    guild: { ...newGuild(), done: ACHIEVEMENTS.map(one => one.id), event: { next: now + 1_800_000, active: { kind: 'visitor' as const, start: now, success: true } } }
  }
  const orca = await start({}, { save })
  const state = await orca.state()
  assert.equal(state.guild.prestige.hero, 1)
  assert.equal(state.guild.gold, 350)
  assert.deepEqual(await orca.call('tavern.event', { start: now, accept: true }), { done: true })
  const snapshot = structuredClone(orca.stored.save) as typeof save
  assert.equal(snapshot.guild.gold, 400)
  assert.ok(decodeImport(JSON.stringify({ format: 'agent-tavern', version: 1, save: snapshot })))
  deactivate()
  const reopened = await start({}, { save: snapshot })
  const restored = await reopened.state()
  assert.equal(restored.guild.gold, 400)
  assert.equal(restored.guild.prestige.hero, 1)
  assert.equal(restored.guild.event.result, 'won')
  assert.deepEqual(await reopened.call('tavern.event', { start: now, accept: true }), { done: false })
})
