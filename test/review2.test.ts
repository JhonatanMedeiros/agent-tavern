// The second review: each of these failed before its fix.
import assert from 'node:assert/strict'
import { after, mock, test } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { record } from '../ui/model.ts'
import { DECOR_IDS, isItem, newGuild } from '../ui/rpg.ts'
import { newRoster } from '../ui/roster.ts'
import { start } from './fake-orca.ts'

after(deactivate)

const agent = (state = 'working') => ({
  sessionId: 's', terminalId: 't', title: null, agent: 'claude', state, stateStartedAt: Date.now()
})
const save = (guild = {}, journal = {}) => ({ save: { journal, guild: { ...newGuild(), ...guild }, roster: newRoster() } })
const later = () => new Promise((done) => setTimeout(done, 20))

test('1: every decoration can be bought, and none is taken for an item', async () => {
  assert.deepEqual(DECOR_IDS.filter(isItem), [])
  const orca = await start({ w: [] }, save({ gold: 10_000 }))
  for (const item of DECOR_IDS) await orca.call('tavern.buy', { item })
  assert.deepEqual((await orca.state()).guild.decor, DECOR_IDS)
})

test('2: a hero with no session id still writes a diary', () => {
  const demo = { key: 'demo-1', session: 'demo-1', terminalId: null, title: 'x', agent: 'claude', state: 'working' as const, stateStartedAt: 1 }
  assert.equal(record({}, [demo], 1).journal['demo-1']!.entries.length, 1)
})

test('3: a very large guild still saves, giving up the heroes gone longest', async () => {
  const id = (n: number) => `identity:wt2:local:${String(n).padStart(36, '0')}|claude|0`
  const many = Array.from({ length: 2000 }, (_, n) => n)
  const journal = Object.fromEntries(many.map((n) => [id(n), { entries: [], quests: 1, xp: 20, seen: n }]))
  const careers = Object.fromEntries(many.map((n) => [id(n), { gold: 1, bosses: 0, dragons: 0, workedMs: 1 }]))
  const heroes = Object.fromEntries(many.map((n) => [id(n), { name: 'Lyra', heroClass: 'mage' }]))
  const stored = { save: { journal, guild: { ...newGuild(), careers }, roster: { heroes, sessions: {} } } }
  const orca = await start({ w: [agent()] }, stored)
  const state = await orca.state()
  assert.deepEqual(orca.logs, [])
  assert.ok(Buffer.byteLength(JSON.stringify(orca.stored.save)) <= 220 * 1024)
  assert.ok(state.journal['w|claude|0'], 'the hero on screen stays')
  assert.ok(state.journal[id(1999)], 'the most recent stay')
  assert.equal(state.journal[id(0)], undefined)
  assert.ok(orca.posts.every((bytes) => bytes <= 256 * 1024))
})

test('4: erasing again keeps what the first erase kept', async () => {
  const orca = await start({ w: [agent()] }, save({ gold: 5000 }))
  await orca.state()
  await orca.call('tavern.reset')
  await orca.call('tavern.reset')
  let copy = (await orca.state()).backups.find((one: any) => one.slot === 'reset')
  assert.equal(copy.gold, 5000)
  // Something bought since is worth a copy of its own, and the older one is not lost.
  await orca.call('tavern.buy', { item: 'boots' })
  await orca.call('tavern.reset')
  const backups = (await orca.state()).backups
  assert.equal(backups.find((one: any) => one.slot === 'reset').gold, 10)
  assert.equal(backups.find((one: any) => one.slot === 'earlier').gold, 5000)
})

test('6: a failed daily copy does not stop the save', async () => {
  const orca = await start({ w: [] }, save({ gold: 500 }))
  orca.faults.daily = true
  await orca.call('tavern.buy', { item: 'boots' })
  assert.equal((orca.stored.save as any).guild.gold, 410)
})

test('7: a shorter tool does not hide one still running', async () => {
  let now = 1_000_000
  mock.method(Date, 'now', () => now)
  const orca = await start({ w: [agent()] })
  await orca.state()
  const hook = (name: string, tool: string) => orca.hooks[`agent.tool.${name}`]!({ terminalId: 't', tool })
  const doing = async () => (await orca.state()).heroes[0].activity
  hook('before', 'Bash')
  hook('before', 'Read')
  assert.equal(await doing(), 'read')
  hook('after', 'Read')
  assert.equal(await doing(), 'run')
  now += 60_000
  assert.equal(await doing(), 'run')
  hook('after', 'Bash')
  now += 31_000
  assert.equal(await doing(), null)
  mock.restoreAll()
})

test('8: the hook returns to Orca before anything is redrawn', async () => {
  const orca = await start({ w: [agent()] })
  await orca.state()
  await later()
  const posts = orca.posts.length
  orca.hooks['agent.tool.before']!({ terminalId: 't', tool: 'Bash' })
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(orca.posts.length, posts)
  await later()
  assert.equal(orca.posts.length, posts + 1)
})
