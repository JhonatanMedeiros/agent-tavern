import { after, test } from 'node:test'
import { deactivate } from '../src/worker.ts'

after(deactivate)
import { strict as assert } from 'node:assert'
import { welcomeEligible } from '../ui/onboarding.ts'
import { newGuild } from '../ui/rpg.ts'
import type { TavernState } from '../ui/model.ts'

const empty = (): TavernState => ({ heroes: [], journal: {}, guild: newGuild(), truncated: false })

test('offers the welcome only to an empty guild without progress', () => {
  assert.equal(welcomeEligible(empty()), true)
  assert.equal(welcomeEligible({ ...empty(), guild: { ...newGuild(), gold: 101 } }), false)
  assert.equal(welcomeEligible({ ...empty(), guild: { ...newGuild(), owned: { boots: 1 } } }), false)
  assert.equal(welcomeEligible({ ...empty(), journal: { old: { entries: [], quests: 1, seen: 1, xp: 4 } } }), false)
})

test('worker keeps tutorial dismissal outside an existing save across restarts', async () => {
  const { start } = await import('./fake-orca.ts')
  const stored: Record<string, unknown> = {
    save: { journal: {}, guild: { ...newGuild(), gold: 450 }, roster: { heroes: {}, sessions: {}, trails: {} } }
  }
  const first = await start({}, stored)
  assert.equal(welcomeEligible(await first.state()), false)
  const save = structuredClone(stored.save)
  assert.deepEqual(await first.call('tavern.tutorial.dismiss'), { done: true })
  assert.equal(stored['tutorial.dismissed'], true)
  assert.deepEqual(stored.save, save)
  const reopened = await start({}, stored)
  assert.equal((await reopened.state()).tutorialDismissed, true)
  assert.equal(welcomeEligible({ ...empty(), tutorialDismissed: true }), false)
  assert.deepEqual(stored.save, save)
})
