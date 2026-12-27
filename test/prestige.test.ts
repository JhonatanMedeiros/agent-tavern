import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { settlePrestige } from '../ui/prestige.ts'
import { newGuild } from '../ui/rpg.ts'
import type { Journal } from '../ui/model.ts'

const journal = (xp: number): Journal => ({ hero: { xp, quests: 5, seen: 1, entries: [] } })

test('prestige pays each milestone once per lasting hero and preserves progress', () => {
  const original = { ...newGuild(), done: ['first' as const] }
  assert.equal(settlePrestige(original, journal(899)), original)
  const first = settlePrestige(original, journal(900))
  assert.equal(first.gold, 350)
  assert.deepEqual(first.prestige, { hero: 1 })
  assert.equal(settlePrestige(first, journal(900)), first)
  const later = settlePrestige(first, journal(2900))
  assert.equal(later.gold, 1850)
  assert.deepEqual(later.done, original.done)
  assert.equal(settlePrestige(later, journal(2900)), later)
  assert.equal(settlePrestige(newGuild(), journal(2900)).gold, 1850)
  assert.equal(settlePrestige(later, { other: journal(900).hero! }).gold, 2100)
})

import { after } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { newRoster } from '../ui/roster.ts'
import { start } from './fake-orca.ts'
after(deactivate)

test('worker persists retroactive awards and does not pay again after reopening', async () => {
  const saved = { journal: journal(2900), guild: { ...newGuild(), done: ['first'] }, roster: newRoster() }
  const orca = await start({}, { save: saved })
  const first = await orca.state()
  assert.deepEqual(first.guild.prestige, { hero: 3 })
  const gold = first.guild.gold
  assert.ok(gold >= 1850)
  deactivate()
  const reopened = await start({}, structuredClone(orca.stored))
  const next = await reopened.state()
  assert.equal(next.guild.gold, gold)
  assert.deepEqual(next.guild.prestige, { hero: 3 })
  assert.deepEqual(next.journal.hero, saved.journal.hero)
  assert.ok(next.guild.done?.includes('first'))
})

import { fit } from '../src/store.ts'
import { ACHIEVEMENTS } from '../ui/goals.ts'
import { adopt } from '../ui/roster.ts'
import { RETURN_MS, GRACE_MS, PORTRAIT_MS } from '../ui/legends.ts'

const KEY = 'w|agent|0'
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value))

test('replacement session and return from retirement keep the same paid hero', async (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const agent = { sessionId: 'first', terminalId: 'one', title: null, agent: 'agent', state: 'working', stateStartedAt: now }
  const world = { w: [agent], x: [] as typeof agent[] }
  const saved = { journal: { [KEY]: journal(2900).hero! }, guild: { ...newGuild(), careers: { [KEY]: { gold: 0, bosses: 0, dragons: 0, workedMs: PORTRAIT_MS } } }, roster: newRoster() }
  const orca = await start(world, { save: saved })
  let state = await orca.state()
  assert.equal(state.heroes[0].key, KEY)
  const gold = state.guild.gold
  assert.deepEqual(state.guild.prestige, { [KEY]: 3 })
  agent.sessionId = 'replacement'; agent.terminalId = 'two'
  now += 1000
  state = await orca.state()
  assert.equal(state.heroes[0].key, KEY)
  assert.equal(state.guild.gold, gold)
  assert.equal(state.guild.prestige[KEY], 3)
  world.w = []
  now += 1000
  await orca.state()
  delete (world as Partial<typeof world>).w
  await orca.state()
  now += GRACE_MS
  state = await orca.state()
  assert.ok(state.gone.some((hero: any) => hero.key === KEY && hero.ended))
  now += RETURN_MS
  world.w = [{ ...agent, sessionId: 'return', terminalId: 'three', stateStartedAt: now }]
  state = await orca.state()
  assert.equal(state.heroes[0].key, KEY)
  assert.ok(state.heroes[0].back)
  assert.equal(state.journal[KEY].xp, 2900)
  assert.equal(state.guild.gold, gold)
  assert.equal(state.guild.prestige[KEY], 3)
  deactivate()
})

test('trimming diary and activity preserves veteran receipts and XP on reopen', async () => {
  const now = Date.now()
  const d = new Date(now)
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const entries = Array.from({ length: 10 }, (_, i) => ({ id: `e${i}`, at: now, mood: 'rest' as const, quest: 'q'.repeat(1000) }))
  const rows = Array.from({ length: 20 }, (_, i) => ({ day, heroKey: KEY, projectKey: `p${i}`, projectName: 'p'.repeat(1000), completed: 0, workedMs: 1, waitedMs: 0, pending: 0 }))
  const save = { journal: { [KEY]: { ...journal(2900).hero!, entries } }, guild: { ...newGuild(), gold: 1850, done: ACHIEVEMENTS.map(one => one.id), prestige: { [KEY]: 3 }, name: 'g'.repeat(215 * 1024 - 1000) }, roster: newRoster(), activity: { rows, pending: [], completions: [] } }
  assert.ok(bytes(save) > 220 * 1024 && bytes(save) < 256 * 1024)
  const fitted = fit(save, new Set([KEY]))
  assert.ok(bytes(fitted) <= 220 * 1024)
  assert.ok(fitted.journal[KEY]!.entries.length < entries.length)
  assert.ok(fitted.activity!.rows.length < rows.length)
  assert.equal(fitted.journal[KEY]!.xp, 2900)
  assert.equal(fitted.guild.prestige![KEY], 3)
  const orca = await start({}, { save: fitted })
  const state = await orca.state()
  const gold = state.guild.gold
  assert.equal(gold, 1850)
  assert.equal((orca.stored.save as any).journal[KEY].xp, 2900)
  assert.equal(state.guild.prestige[KEY], 3)
  deactivate()
  const reopened = await start({}, structuredClone(orca.stored))
  const again = await reopened.state()
  assert.equal(again.guild.gold, gold)
  assert.equal((reopened.stored.save as any).journal[KEY].xp, 2900)
  assert.equal(again.guild.prestige[KEY], 3)
  deactivate()
})

test('adopting a previously awarded legacy session does not award it again', async () => {
  const legacy = { journal: { old: journal(900).hero! }, guild: newGuild(), roster: newRoster() }
  const world = { w: [] as any[] }
  const orca = await start(world, { save: legacy })
  let state = await orca.state()
  const gold = state.guild.gold
  assert.equal(state.guild.prestige.old, 1)
  world.w = [{ sessionId: 'old', terminalId: 'terminal', title: null, agent: 'agent', state: 'working', stateStartedAt: Date.now() }]
  state = await orca.state()
  assert.equal(state.journal[KEY].xp, 900)
  assert.equal(state.guild.gold, gold)
  assert.equal(state.guild.prestige[KEY], 1)
  deactivate()
})


test('adoption retains the greater existing receipt when records merge', () => {
  const guild = { ...newGuild(), prestige: { old: 1, [KEY]: 2 } }
  const result = adopt({ old: journal(1000).hero!, [KEY]: journal(1900).hero! }, guild, [{ key: KEY, session: 'old' }])
  assert.deepEqual(result.guild.prestige, { [KEY]: 2 })
  assert.equal(settlePrestige(result.guild, result.journal).gold, guild.gold + 1000)
})
