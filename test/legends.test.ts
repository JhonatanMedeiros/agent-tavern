import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { bestOf, count } from '../ui/goals.ts'
import { GRACE_MS, PORTRAIT_MS, RETURN_MS, type Sight, fateOf, follow, frameOf, goneOf, newTrips, partsOf } from '../ui/legends.ts'
import { type Loot, newGuild } from '../ui/rpg.ts'
import type { Roster } from '../ui/roster.ts'
import { type World, start } from './fake-orca.ts'

after(deactivate)

const KEY = 'w|claude|0'
const row = { host: 'local', place: 'shop · cart', clan: 'shop' }
const sight = (ids: string[], more: Partial<Sight> = {}): Sight =>
  ({ rows: new Map(ids.map((id) => [id, row])), unseen: new Set(), whole: true, ...more })
const roster = (): Roster => ({ heroes: { [KEY]: { name: 'Hugo', heroClass: 'mage' } }, sessions: {} })
const here = new Set([KEY])
const none = new Set<string>()
const journal = { [KEY]: { entries: [], quests: 2, seen: 5, xp: 20 } }
const known = () => follow(roster(), here, sight(['w', 'x']), {}, 1000).roster

test('a hero whose agent closed is travelling, and a legend once the workspace is gone', () => {
  const worked = { ...newGuild(), careers: { [KEY]: { gold: 0, bosses: 0, dragons: 0, workedMs: PORTRAIT_MS } } }
  const left = follow(known(), none, sight(['w', 'x']), journal, 2000).roster
  assert.deepEqual(goneOf(left, journal, worked, none, 2000 + GRACE_MS - 1), [], 'not yet a farewell')
  const [away] = goneOf(left, journal, worked, none, 2000 + GRACE_MS)
  assert.deepEqual([away!.place, away!.since, away!.left, fateOf(away!)], ['shop · cart', 1000, 2000, 'away'])
  const over = follow(left, none, sight(['x']), journal, 9000).roster
  const [legend] = goneOf(over, journal, worked, none, 9000 + GRACE_MS)
  assert.deepEqual([legend!.place, legend!.left, fateOf(legend!)], ['shop · cart', 2000, 'legend'])
  assert.equal(fateOf({ ...legend!, workedMs: PORTRAIT_MS - 1 }), 'guest')
  assert.deepEqual(newTrips([away!], [legend!]).map((trip) => trip.kind), ['legend'])
  assert.deepEqual(newTrips([], [away!]).map((trip) => trip.kind), ['away'])
  assert.deepEqual(newTrips([], [{ ...away!, quests: 0 }]), [])
  assert.deepEqual(newTrips([legend!], [legend!]), [])
})

test('what nobody could see is not a farewell', () => {
  const left = (more: Sight) => follow(known(), none, more, journal, 2000).roster.trails![KEY]!
  assert.equal(left(sight(['w', 'x'], { unseen: new Set(['w']) })).left, undefined, 'agents not listed')
  assert.equal(left(sight(['x'], { whole: false })).left, undefined, 'list cut short')
  assert.equal(left(sight([])).ended, undefined, 'its machine is away')
  const elsewhere = { rows: new Map([['x', { ...row, host: 'ssh:other' }]]), unseen: none, whole: true }
  assert.deepEqual([left(elsewhere).left, left(elsewhere).ended], [2000, undefined])
})

test('a return is told only after a real absence, and undoes the farewell', () => {
  const left = follow(known(), none, sight(['x']), journal, 2000).roster
  const soon = follow(left, here, sight(['w']), journal, 3000).roster.trails![KEY]!
  assert.deepEqual([soon.left, soon.ended, soon.back], [undefined, undefined, undefined])
  const late = follow(left, here, sight(['w']), journal, 2000 + RETURN_MS).roster.trails![KEY]!
  assert.deepEqual([late.left, late.ended, late.back], [undefined, undefined, { at: 2000 + RETURN_MS, left: 2000 }])
})

test('heroes from before trails were kept left when last seen', () => {
  const trail = follow(roster(), none, sight(['w']), journal, 2000).roster.trails![KEY]!
  assert.deepEqual([trail.left, trail.since, trail.place], [5, undefined, 'shop · cart'])
  const old = 'wt2:local:1|claude|0'
  const past = follow({ heroes: { [old]: roster().heroes[KEY]! }, sessions: {} }, none, sight(['x']), { [old]: journal[KEY]! }, 2000)
  assert.equal(past.roster.trails![old]!.ended, 5, 'old legends are not news')
  assert.equal(follow(known(), here, sight(['w', 'x']), {}, 9999).changed, false)
})

test('reads a workspace with the separator in its name, and frames by level', () => {
  assert.deepEqual(partsOf('a|b|codex|12'), { workspaceId: 'a|b', agent: 'codex' })
  assert.deepEqual([0, 200, 400, 900].map(frameOf), ['wood', 'bronze', 'silver', 'gold'])
})

test('a career keeps its greatest fight after the log forgets it', () => {
  const loot = (at: number, minutes: number, boss = false): Loot =>
    ({ at, hero: KEY, monster: 'golem', gold: 1, item: null, potion: false, boss, workedMs: minutes * 60_000 })
  let guild = newGuild()
  for (const [one, quest] of [[loot(1, 9), 'long'], [loot(2, 25, true), 'boss'], [loot(3, 2), 'short']] as const) {
    guild = count({ ...guild, log: [one] }, { [KEY]: { entries: [{ id: '', at: 0, mood: 'rest', quest }], quests: 1, seen: 0 } }, one, one.workedMs!)
  }
  const best = bestOf(guild, KEY)!
  assert.deepEqual([best.at, best.quest, best.boss], [2, 'boss', true])
})

test('the worker sends those who left, with the end of their diary, and keeps them when renamed or gone', async () => {
  const one = (state: string) => ({ sessionId: 's', terminalId: 't', title: 'Cart', agent: 'claude', state, stateStartedAt: Date.now() - 700_000 })
  const world: World = { w: [one('working')], x: [] }
  const rows = { w: { project: 'Shop', name: 'cart' } }
  const orca = await start(world, {}, rows)
  await orca.state()
  await orca.call('tavern.hero', { key: KEY, name: 'Rosa', heroClass: 'knight' })
  world.w = [{ ...one('done'), stateStartedAt: Date.now() }]
  await orca.state()
  world.w = []
  assert.deepEqual((await orca.state()).gone, [], 'an agent that restarts has not left')
  const real = Date.now
  try {
    Date.now = () => real() + 2 * GRACE_MS
    const { gone: [hero], journal: diaries } = await orca.state()
    assert.deepEqual([hero.name, hero.place, hero.quests, fateOf(hero)], ['Rosa', 'Shop · cart', 1, 'away'])
    assert.equal(diaries[KEY].entries.at(-1).quest, 'Cart')
    delete world.w
    await orca.state()
    Date.now = () => real() + 4 * GRACE_MS
    assert.equal(fateOf((await orca.state()).gone[0]), 'legend')
    assert.equal((orca.stored.save as any).roster.trails[KEY].clan, 'Shop')
  } finally {
    Date.now = real
  }
  assert.deepEqual(orca.logs, [])
})
