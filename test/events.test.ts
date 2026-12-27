import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advanceEvents, answerEvent, EVENT_DURATION, EVENT_INTERVAL } from '../ui/events.ts'
import { newGuild } from '../ui/rpg.ts'
import { decodeImport } from '../src/import-codec.ts'
import { newRoster } from '../ui/roster.ts'

test('schedules, draws each kind and resolves only once after reload', () => {
  for (const [draw, kind] of [[0, 'merchant'], [0.4, 'visitor'], [0.9, 'invasion']] as const) {
    const scheduled = advanceEvents(newGuild(), 1, () => { throw Error('early draw') })
    assert.equal(advanceEvents(scheduled, EVENT_INTERVAL, Math.random), scheduled)
    const draws = [draw, 0.1]
    const active = advanceEvents(scheduled, EVENT_INTERVAL + 1, () => draws.shift()!)
    assert.equal(active.event!.active!.kind, kind)
    const paid = answerEvent(active, EVENT_INTERVAL + 1, true, EVENT_INTERVAL + 2)!
    assert.equal(paid.gold, 150)
    assert.equal(answerEvent(JSON.parse(JSON.stringify(paid)), EVENT_INTERVAL + 1, true, EVENT_INTERVAL + 2), null)
  }
})

test('passing, failure, and expiry never pay or build a backlog', () => {
  const active = advanceEvents({ ...newGuild(), event: { next: 1 } }, 1, () => 0.9)
  assert.equal(answerEvent(active, 1, true, 2)!.gold, 100)
  assert.equal(answerEvent(active, 1, false, 2)!.event!.result, 'skipped')
  assert.equal(answerEvent(active, 1, true, 1 + EVENT_DURATION), null)
  const expired = advanceEvents(active, 10 * EVENT_INTERVAL, () => { throw Error('no backlog') })
  assert.equal(expired.event!.next, 11 * EVENT_INTERVAL)
  assert.equal(expired.event!.result, 'skipped')
})

test('portable saves accept event state and reject malformed or extra fields', () => {
  const active = advanceEvents({ ...newGuild(), event: { next: 1 } }, 1, () => 0)
  const wrap = (guild: unknown) => JSON.stringify({ format: 'agent-tavern', version: 1, save: { guild, journal: {}, roster: newRoster() } })
  assert.ok(decodeImport(wrap(active)))
  assert.ok(decodeImport(wrap(newGuild())))
  assert.equal(decodeImport(wrap({ ...active, event: { ...active.event, extra: true } })), null)
  assert.equal(decodeImport(wrap({ ...active, event: { ...active.event, next: 2 } })), null)
})

import { after } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { start } from './fake-orca.ts'
after(deactivate)

test('worker persists one decision and rejects repeated requests after reopen', async () => {
  const now = Date.now()
  const save = { journal: {}, guild: { ...newGuild(), event: { next: now + EVENT_DURATION, active: { kind: 'visitor', start: now, success: true } } }, roster: newRoster() }
  const orca = await start({}, { save })
  await orca.state()
  assert.deepEqual(await orca.call('tavern.event', { start: now, accept: true }), { done: true })
  assert.equal((orca.stored.save as typeof save).guild.gold, 150)
  deactivate()
  const reopened = await start({}, structuredClone(orca.stored))
  assert.deepEqual(await reopened.call('tavern.event', { start: now, accept: true }), { done: false })
  assert.equal((await reopened.state()).guild.gold, 150)
})
