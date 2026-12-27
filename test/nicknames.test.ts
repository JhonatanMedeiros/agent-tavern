import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { start, type World } from './fake-orca.ts'

after(deactivate)

const agent = (sessionId: string) => ({ sessionId, terminalId: sessionId, title: null, agent: 'claude', state: 'working', stateStartedAt: 1 })

test('nicknames follow the stable hero, stay isolated, and can be removed', async () => {
  const world: World = { a: [agent('first')], b: [agent('other')] }
  const stored: Record<string, unknown> = {}
  const orca = await start(world, stored)
  const initial = await orca.state()
  const first = initial.heroes.find((hero: any) => hero.key === 'a|claude|0')
  const other = initial.heroes.find((hero: any) => hero.key === 'b|claude|0')
  assert.ok(first && other)
  assert.deepEqual(await orca.call('tavern.hero', { key: first.key, name: first.name, heroClass: first.heroClass, nickname: '  Scout  ' }), { done: true })
  assert.deepEqual(await orca.call('tavern.hero', { key: other.key, name: other.name, heroClass: other.heroClass, nickname: 'Mage' }), { done: true })
  world.a = [agent('replacement')]
  const next = await orca.state()
  const returned = next.heroes.find((hero: any) => hero.key === first.key)
  assert.equal(returned.session, 'replacement')
  assert.equal(returned.name, first.name)
  assert.equal(next.guild.nicknames[first.key], 'Scout')
  assert.equal(next.guild.nicknames[other.key], 'Mage')
  assert.equal((stored.save as any).guild.nicknames[first.key], 'Scout')
  assert.deepEqual(await orca.call('tavern.hero', { key: first.key, name: first.name, heroClass: first.heroClass, nickname: '  ' }), { done: true })
  const removed = await orca.state()
  assert.equal(removed.guild.nicknames[first.key], undefined)
  assert.equal(removed.guild.nicknames[other.key], 'Mage')
  assert.equal(removed.heroes.find((hero: any) => hero.key === first.key).name, first.name)
})
