import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { LEGENDARY_IDS } from '../ui/legendary-gear.ts'
import { FORGED_IDS, RECIPES, idle, makeable, outfit, smith } from '../ui/gear.ts'
import { type Agent, xpOf } from '../ui/model.ts'
import { type Guild, ITEMS, ITEM_IDS, buy, gainsOf, newGuild, reward, spare, stats, wornBy } from '../ui/rpg.ts'
import { newForgings } from '../ui/victory.ts'
import { type World, start } from './fake-orca.ts'

after(deactivate)

const guildWith = (more: Partial<Guild>): Guild => ({ ...newGuild(), ...more })
const hero = (key: string, xp = 0, heroClass = 'mage' as const) => ({ key, xp, heroClass })

test('attack on a piece pays gold and defense teaches, whatever the level gives', () => {
  const pay = (equipped: Guild['equipped'], level = 1) => reward(guildWith({ equipped }), 'a', 'seed', 1, level).gold - 100
  assert.equal(pay({ a: { weapon: 'runesword' } }), Math.round(pay({}) * 1.15))
  assert.equal(pay({ a: { weapon: 'sword', book: 'book' } }), Math.round(pay({}) * 1.16))
  assert.equal(pay({ a: { head: 'helmet' } }), pay({}), 'defense is not gold')
  assert.equal(pay({}, 7), pay({}), 'nor is the attack of the level, or of a skill')
  const worn = guildWith({ equipped: { a: { head: 'steelhelm', feet: 'boots', ring: 'ring' } } })
  assert.deepEqual(gainsOf(wornBy(worn, 'a')), { gold: 0, xp: 10 })
  assert.deepEqual(gainsOf(wornBy(worn, 'nobody')), { gold: 0, xp: 0 })
  assert.equal(stats(worn, 'a', 1).defense, 3 + 10)
})

test('each piece the smith makes is better than what it is made of, and is not for sale', () => {
  for (const id of FORGED_IDS) {
    const [made, from] = [ITEMS[id], ITEMS[RECIPES[id].from]] as { slot: string; attack?: number; defense?: number }[]
    assert.equal(made!.slot, from!.slot)
    assert.ok((made!.attack ?? 0) + (made!.defense ?? 0) > (from!.attack ?? 0) + (from!.defense ?? 0), id)
    assert.equal(buy(guildWith({ gold: 1e6 }), id), null)
  }
  assert.deepEqual(ITEM_IDS.filter((id) => !buy(guildWith({ gold: 1e6 }), id)), [...FORGED_IDS, ...LEGENDARY_IDS])
})

test('the smith melts three spare and equal pieces, and none in use', () => {
  const guild = guildWith({ owned: { sword: 4, steelsword: 3 }, works: { forge: 1 }, equipped: { a: { weapon: 'sword' } } })
  assert.equal(smith({ ...guild, works: {} }, 'steelsword', ['a']), null, 'there is no forge')
  assert.equal(smith(guild, 'runesword', ['a']), null, 'the forge is too small')
  assert.equal(smith(guild, 'steelhelm', ['a']), null, 'there are no helmets')
  const made = smith(guild, 'steelsword', ['a'])!
  assert.deepEqual([made.owned, made.gold, made.equipped], [{ sword: 1, steelsword: 4 }, guild.gold, guild.equipped])
  assert.equal(smith(made, 'steelsword', ['a']), null, 'the last one is in use')
  assert.equal(smith({ ...guild, owned: { sword: 3 } }, 'steelsword', ['a']), null, 'two are not enough')
  assert.deepEqual([makeable({ ...guild, owned: { sword: 8 } }, 'steelsword', ['a']), makeable(guild, 'runesword', ['a'])], [2, 0])
  assert.deepEqual(newForgings(guild, made), [{ kind: 'forged', id: 'steelsword' }])
  assert.deepEqual(newForgings(made, made), [])
})

test('who is away loses only the pieces that were melted', () => {
  const equipped = { a: { weapon: 'sword', head: 'helmet' }, b: { weapon: 'sword' }, here: { weapon: 'sword' } } as const
  const made = smith(guildWith({ owned: { sword: 5, helmet: 1 }, works: { forge: 1 }, equipped }), 'steelsword', ['here'])!
  assert.deepEqual(made.equipped, { a: { head: 'helmet' }, b: { weapon: 'sword' }, here: { weapon: 'sword' } })
  assert.equal(spare(made, 'sword', ['here']), 1)
})

test('dresses everyone, the most experienced first, and never with something worse', () => {
  const guild = guildWith({
    owned: { sword: 2, steelsword: 1, staff: 1, helmet: 1, hp: 3, wolf: 1, archstaff: 1, oathblade: 1 },
    equipped: { young: { weapon: 'staff' } }
  })
  const heroes = [hero('young', 10), hero('old', 500), { key: 'smith', xp: 90, heroClass: 'smith' as const }]
  const present = heroes.map((one) => one.key)
  const dressed = outfit(guild, heroes, present)
  assert.deepEqual(dressed.equipped, { old: { weapon: 'archstaff', head: 'helmet' }, smith: { weapon: 'steelsword' }, young: { weapon: 'staff' } })
  assert.deepEqual([idle(guild, present), idle(dressed, present)], [6, 3], 'two swords and a blade for knights are left; potions and pets are not pieces')
  assert.equal(outfit(dressed, heroes, present), dressed, 'nothing left to do')
  assert.equal(outfit(newGuild(), heroes, present).gold, 100)
})

test('what one hero leaves serves another', () => {
  const guild = guildWith({ owned: { staff: 1, oathblade: 1 }, equipped: { knight: { weapon: 'staff' } } })
  const heroes = [hero('mage', 900), { key: 'knight', xp: 10, heroClass: 'knight' as const }]
  assert.deepEqual(outfit(guild, heroes, ['mage', 'knight']).equipped, { knight: { weapon: 'oathblade' }, mage: { weapon: 'staff' } })
})

const MIN = 60_000
const agent = (id: string, state: Agent['state'], at: number) => ({ sessionId: id, terminalId: `t-${id}`, title: null, agent: 'claude', state, stateStartedAt: at })
const saved = (guild: Partial<Guild>) => ({ save: { journal: {}, guild: guildWith(guild), roster: { heroes: {}, sessions: {} } } })

test('the worker dresses, forges and pays for what is worn', async () => {
  const now = Date.now()
  const world: World = { a: [agent('a', 'working', now - 2 * MIN)], b: [agent('b', 'working', now - 2 * MIN)] }
  const orca = await start(world, saved({ owned: { sword: 5, helmet: 1 }, works: { forge: 1 } }))
  await orca.state()
  assert.deepEqual(await orca.call('tavern.smith', { item: 'sword' }), { done: false })
  assert.deepEqual(await orca.call('tavern.smith', { item: 'toString' }), { done: false })
  assert.deepEqual(await orca.call('tavern.smith', { item: 'steelsword' }), { done: true })
  assert.deepEqual(await orca.call('tavern.outfit'), { done: true })
  assert.deepEqual(await orca.call('tavern.outfit'), { done: false }, 'everyone has the best there is')
  const { guild } = await orca.state()
  assert.deepEqual(guild.owned, { sword: 2, helmet: 1, steelsword: 1 })
  assert.deepEqual(Object.values(guild.equipped), [{ weapon: 'steelsword', head: 'helmet' }, { weapon: 'sword' }])
  assert.deepEqual((orca.stored.save as any).guild.equipped, guild.equipped)

  // Two equal tasks of five minutes: the one with the helmet learns 4% more.
  for (const id of ['a', 'b']) world[id] = [agent(id, 'done', now + 3 * MIN)]
  const { journal } = await orca.state()
  assert.deepEqual(['a', 'b'].map((id) => xpOf(journal[`${id}|claude|0`])), [21, 20])
})

test('whoever arrives is dressed when asked to, and what is taken off stays off', async () => {
  const now = Date.now()
  const world: World = { a: [agent('a', 'working', now)], b: [] }
  const orca = await start(world, saved({ owned: { sword: 1, helmet: 3 } }))
  const worn = async (id: string) => (await orca.state()).guild.equipped[`${id}|claude|0`]
  assert.equal(await worn('a'), undefined, 'not unless asked')
  assert.deepEqual(await orca.call('tavern.auto', { on: true }), { done: true })
  assert.equal(await worn('a'), undefined, 'it was here already')
  world.b = [agent('b', 'working', now)]
  assert.deepEqual(await worn('b'), { weapon: 'sword', head: 'helmet' })
  await orca.call('tavern.unequip', { key: 'b|claude|0', slot: 'head' })
  assert.deepEqual(await worn('b'), { weapon: 'sword' }, 'someone wanted it so')
  // The same after a restart of Orca, when every hero is new to the worker.
  const again = await start(world, orca.stored)
  assert.deepEqual((await again.state()).guild.equipped['b|claude|0'], { weapon: 'sword' })

  const back = world.a
  world.a = []
  await again.state()
  world.a = back
  assert.deepEqual((await again.state()).guild.equipped['a|claude|0'], { head: 'helmet' }, 'the sword is in use')
  await again.call('tavern.reset')
  assert.equal((await again.state()).guild.auto, true, 'a choice, not progress')
})

test('the worker persists legendary equipment while forging other pieces', async () => {
  const now = Date.now()
  const world: World = { a: [agent('a', 'working', now)] }
  const orca = await start(world, saved({ owned: { dawnblade: 1, sword: 3 }, works: { forge: 1 } }))
  await orca.state()
  assert.deepEqual(await orca.call('tavern.outfit'), { done: true })
  assert.deepEqual(await orca.call('tavern.smith', { item: 'steelsword' }), { done: true })
  const { guild } = await orca.state()
  assert.equal(guild.owned.dawnblade, 1)
  assert.equal(Object.values(guild.equipped)[0]!.weapon, 'dawnblade')
  assert.equal(guild.owned.steelsword, 1)
  assert.deepEqual((orca.stored.save as any).guild, guild)
})

test('more points do not take away the defense of a relic', () => {
  const guild = { ...newGuild(), owned: { anvil: 1, dawnblade: 1 }, equipped: { smith: { weapon: 'anvil' as const } } }
  assert.equal(outfit(guild, [{ key: 'smith', heroClass: 'smith', xp: 0 }], ['smith']).equipped.smith?.weapon, 'anvil')
})
