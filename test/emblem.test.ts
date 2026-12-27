import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { COLORS, SYMBOLS, setEmblem } from '../ui/emblem.ts'
import { newGuild } from '../ui/rpg.ts'

test('guild emblem validates selections and survives serialization', () => {
  const guild = newGuild()
  const emblem = { symbol: SYMBOLS[1]!, color: COLORS[2]! }
  const next = setEmblem(guild, emblem)!
  assert.deepEqual(JSON.parse(JSON.stringify(next)).emblem, emblem)
  assert.equal(guild.emblem, undefined)
  assert.equal(setEmblem(next, { ...emblem, color: '#fff' }), null)
})

import { after } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { clansOf } from '../ui/clans.ts'
import { start } from './fake-orca.ts'

after(deactivate)

test('worker saves, reopens, resets and restores the guild emblem without changing clan crests', async () => {
  const agent = (sessionId: string) => ({ sessionId, terminalId: sessionId, title: null, agent: 'claude', state: 'working', stateStartedAt: Date.now() })
  const world = { a: [agent('a')], b: [agent('b')] }
  const orca = await start(world)
  const before = await orca.state()
  const crests = (state: typeof before) => clansOf(state.heroes, state.journal).map(({ id, crest }) => ({ id, crest }))
  const originalCrests = crests(before)
  const emblem = { symbol: SYMBOLS[2]!, color: COLORS[1]! }
  assert.deepEqual(await orca.call('tavern.emblem', { emblem }), { done: true })
  assert.deepEqual((orca.stored.save as { guild: { emblem: unknown } }).guild.emblem, emblem)
  assert.deepEqual(await orca.call('tavern.emblem', { emblem: { ...emblem, color: '#fff' } }), { done: false })
  deactivate()
  const reopened = await start(world, structuredClone(orca.stored))
  let state = await reopened.state()
  assert.deepEqual(state.guild.emblem, emblem)
  assert.deepEqual(crests(state), originalCrests)
  await reopened.call('tavern.reset')
  state = await reopened.state()
  assert.equal(state.guild.emblem, undefined)
  assert.deepEqual(crests(state), originalCrests)
  assert.deepEqual(await reopened.call('tavern.restore', { slot: 'reset' }), { done: true })
  state = await reopened.state()
  assert.deepEqual(state.guild.emblem, emblem)
  assert.deepEqual(crests(state), originalCrests)
})


test('every emblem color has at least 4.5:1 contrast with its white symbol', () => {
  for (const color of COLORS) {
    const channels = color.match(/[0-9a-f]{2}/gi)!.map((part) => {
      const value = parseInt(part, 16) / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    })
    const luminance = 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!
    assert.ok(1.05 / (luminance + 0.05) >= 4.5, color)
  }
})
