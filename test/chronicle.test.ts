import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { type Edition, comparable, crowned, leadOf, nextWeek, tell, turn, unread, weekOf } from '../ui/chronicle.ts'
import { PORTRAIT_MS } from '../ui/legends.ts'
import { type Guild, type Loot, newGuild } from '../ui/rpg.ts'
import { newRoster } from '../ui/roster.ts'
import { type World, start } from './fake-orca.ts'

after(deactivate)

const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).getTime()
const MONDAY = at(21, 0)
const mage = { name: 'Hilda', heroClass: 'mage' as const }
const loot = (when: number, more: Partial<Loot> = {}): Loot =>
  ({ at: when, hero: 'a', monster: 'slime', gold: 20, item: null, potion: false, workedMs: 300_000, ...more })
const roster = { heroes: { a: mage }, sessions: {} }

test('a week goes from Monday to Sunday', () => {
  assert.deepEqual([at(21, 0), at(24), at(27, 23)].map(weekOf), [MONDAY, MONDAY, MONDAY])
  assert.equal(weekOf(at(28, 0)), nextWeek(MONDAY))
  assert.equal(weekOf(new Date(2027, 0, 2).getTime()), at(28, 0))
})

test('adds up the victories, and prints the week once it is over', () => {
  let guild = turn(newGuild(), roster, {}, at(21))
  assert.equal(guild.week!.from, undefined, 'a new guild misses nothing')
  let week = tell(guild.week!, loot(at(21)), mage, 20, 0, 'Cart')
  week = tell(week, loot(at(23), { boss: true, region: 'mine', gold: 90, workedMs: 1_500_000 }), mage, 60, 1, 'Payments')
  week = tell(week, loot(at(27), { hero: 'lost' }), undefined, 5, 0)
  assert.deepEqual([week.wins, week.gold, week.days], [3, 130, [1, 0, 1, 0, 0, 0, 1]])
  assert.deepEqual(week.heroes, { a: { ...mage, wins: 2, workedMs: 1_800_000, xp: 80, levels: 1 } })
  guild = { ...guild, week }
  assert.equal(turn(guild, roster, {}, at(27, 23)), guild)
  const after = turn(guild, roster, {}, at(28, 0))
  const [edition] = after.editions!
  assert.deepEqual([edition!.n, edition!.wins, edition!.hero!.name, edition!.best!.quest, leadOf(edition!)], [1, 3, 'Hilda', 'Payments', 'boss'])
  assert.deepEqual([after.week!.start, after.week!.wins], [at(28, 0), 0])
  assert.deepEqual([crowned(after), unread(after)?.n, unread({ ...after, read: 1 })], ['a', 1, undefined])
  assert.equal(turn(after, roster, {}, at(28 + 7)).editions!.length, 1, 'nothing won, nothing printed')
})

test('a guild from before starts with what the log remembers of the week', () => {
  const old: Guild = { ...newGuild(), log: [loot(at(20)), loot(at(22)), loot(at(23))], tally: { wins: 150, bosses: 0, dragons: 0, earned: 0 } }
  const { week } = turn(old, roster, {}, at(24))
  assert.deepEqual([week!.wins, week!.from, week!.heroes.a!.xp], [2, at(22), 40])
})

test('counts once what was won while an older version was at work', () => {
  const begun = turn(newGuild(), roster, {}, at(21))
  const week = tell(begun.week!, loot(at(22)), mage, 20, 0)
  const log = [loot(at(22)), loot(at(23)), loot(at(28, 1))]
  const after = turn({ ...begun, week, log }, roster, {}, at(28, 2))
  assert.deepEqual([after.editions![0]!.wins, after.week!.wins], [2, 1])
  assert.equal(turn(after, roster, {}, at(28, 3)), after)
})

test('tells who came, left, graduated and became a legend, and what was built', () => {
  const look = (name: string) => ({ name, heroClass: 'rogue' as const })
  const heroes = { old: look('Edric'), before: look('Odin'), guest: look('Nerys'), young: look('Freya'), away: look('Kael'), idle: look('Juno') }
  const trails = {
    old: { left: at(10), ended: at(22), clan: 'shop' }, before: { left: 1, ended: at(20) }, guest: { left: 1, ended: at(22) },
    young: { since: at(21), mentor: 'old', graduated: at(23) }, away: { since: 1, left: at(24) }, idle: { left: at(24) }
  }
  const one = (quests: number) => ({ entries: [], quests, seen: 0, xp: 0 })
  const career = { gold: 0, bosses: 0, dragons: 0, workedMs: PORTRAIT_MS }
  const guild: Guild = {
    ...newGuild(), careers: { old: career, before: career }, built: [{ id: 'bell', level: 1, at: at(20) }, { id: 'forge', level: 1, at: at(25) }],
    week: tell({ start: MONDAY, told: MONDAY - 1, wins: 0, workedMs: 0, gold: 0, days: [0, 0, 0, 0, 0, 0, 0], heroes: {} }, loot(at(22)), mage, 20, 0)
  }
  const [edition] = turn(guild, { heroes, sessions: {}, trails }, { old: one(84), away: one(2), idle: one(0) }, at(28)).editions!
  assert.deepEqual(edition!.legends.map(({ name, clan, quests }) => [name, clan, quests]), [['Edric', 'shop', 84]])
  assert.deepEqual(edition!.graduates.map(({ name, mentor }) => [name, mentor]), [['Freya', 'Edric']])
  assert.deepEqual([edition!.works.map((work) => work.id), edition!.arrived, edition!.left], [['forge'], { count: 1, names: ['Freya'] }, { count: 1, names: ['Kael'] }])
  assert.equal(leadOf(edition!), 'legend')
})

test('compares only whole weeks in a row', () => {
  const edition = (day: number, more = {}) => ({ n: day, start: at(day, 0), ...more }) as Edition
  const [a, b, d] = [edition(7), edition(14), edition(28)]
  assert.equal(comparable([a, b, d], b), a)
  assert.equal(comparable([a, b, d], d), undefined)
  assert.equal(comparable([edition(7, { from: at(9) }), b], b), undefined)
})

test('the worker prints the chronicle, with the first victory of Monday in the new week', async () => {
  const task = (state: string, when: number) => ({ sessionId: 's', terminalId: 't', title: 'Cart', agent: 'claude', state, stateStartedAt: when })
  const world: World = { w: [] }
  const real = Date.now
  let clock = at(27, 23)
  Date.now = () => clock
  try {
    const orca = await start(world, { save: { journal: {}, guild: newGuild(), roster: newRoster() } })
    const step = async (state: string, when: number) => {
      clock = when
      world.w = [task(state, when)]
      return orca.state()
    }
    await step('working', at(27, 23))
    await step('done', at(27, 23) + 120_000)
    await step('working', at(27, 23) + 180_000)
    const { guild, heroes } = await step('done', at(28, 0) + 1000)
    assert.deepEqual([guild.editions.length, guild.editions[0].wins, guild.week.wins, guild.week.best.quest], [1, 1, 1, 'Cart'])
    assert.equal(crowned(guild), heroes[0].key)
    assert.deepEqual(await orca.call('tavern.read'), { done: true })
    assert.equal(unread((await orca.state()).guild), undefined)
    assert.deepEqual(orca.logs, [])
  } finally {
    Date.now = real
  }
})
