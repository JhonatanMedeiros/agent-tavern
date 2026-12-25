import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { GRACE_MS, PORTRAIT_MS } from '../ui/legends.ts'
import { apprentice, apprenticesOf, graduate, mentorOf, settleIn } from '../ui/mentors.ts'
import { newGuild } from '../ui/rpg.ts'
import type { Roster } from '../ui/roster.ts'
import { type World, start } from './fake-orca.ts'

after(deactivate)

const career = { gold: 0, bosses: 0, dragons: 0, workedMs: PORTRAIT_MS }
const record = (xp: number) => ({ entries: [], quests: 1, seen: 1, xp })
const look = (name: string) => ({ name, heroClass: 'mage' as const })
const shop = { clan: 'shop', clanId: 'p1' }
const roster = (): Roster => ({
  sessions: {},
  heroes: { old: look('Edric'), older: look('Mira'), other: look('Odin'), young: look('Freya'), adult: look('Bryn') },
  trails: {
    old: { ...shop, left: 1, ended: 1 }, older: { ...shop, left: 1, ended: 1 }, other: { clan: 'shop', clanId: 'p2', left: 1, ended: 1 },
    young: { ...shop }, adult: { ...shop }
  }
})
const journal = { old: record(1000), older: record(500), other: record(3000), young: record(150), adult: record(200) }
const guild = { ...newGuild(), careers: { old: career, older: career, other: career } }
const here = new Set(['young', 'adult'])
const now = 1 + GRACE_MS

test('the best legend of the project teaches those below level 3', () => {
  const taught = apprentice(roster(), here, journal, guild, now)
  assert.deepEqual([taught.trails!.young!.mentor, taught.trails!.adult!.mentor], ['old', undefined])
  assert.deepEqual([mentorOf(taught, 'young', journal, guild)!.percent, mentorOf(taught, 'adult', journal, guild)], [20, undefined])
  assert.equal(apprentice(taught, here, { ...journal, older: record(9000) }, guild, now), taught, 'and stays the mentor')
  const early = apprentice(roster(), here, journal, guild, now - 1)
  assert.equal(early.trails!.young!.mentor, undefined, 'a workspace just missed is no legend yet')
  assert.equal(apprentice(roster(), here, journal, newGuild(), now).trails!.young!.mentor, undefined, 'nor is a guest')
})

test('an apprentice graduates once, and stays in the story of the legend', () => {
  const taught = apprentice(roster(), here, journal, guild, now)
  assert.equal(graduate(taught, journal, 5), taught)
  const grown = { ...journal, young: record(200) }
  const done = graduate(taught, grown, 5)
  assert.equal(done.trails!.young!.graduated, 5)
  assert.equal(graduate(done, grown, 6), done)
  assert.equal(mentorOf(done, 'young', grown, guild), undefined)
  assert.deepEqual(apprenticesOf(done, 'old', new Set(), grown).map((one) => one.name), ['Freya'])
  assert.deepEqual(apprenticesOf(taught, 'old', new Set(), journal), [], 'whoever left halfway is not listed')
})

test('only a legend of unknown origin can be given a project', () => {
  const base = roster()
  base.trails!.old = { left: 1, ended: 1 }
  const settled = settleIn(base, 'old', { id: 'p9', name: 'docs' })!
  assert.deepEqual([settled.trails!.old!.clan, settled.trails!.old!.clanId], ['docs', 'p9'])
  assert.equal(settleIn(settled, 'old', { id: 'p1', name: 'shop' })!.trails!.old!.clan, 'shop', 'a slip can be mended')
  for (const key of ['other', 'young', 'nobody']) assert.equal(settleIn(base, key, { id: 'p9', name: 'docs' }), null)
})

test('the worker settles an old legend, who then adds to the XP of an apprentice', async () => {
  const task = (state: string, at: number) => ({ sessionId: 's', terminalId: 't', title: 'Cart', agent: 'claude', state, stateStartedAt: at })
  const began = Date.now() - 5 * 60_000
  const world: World = { ':local:w': [task('working', began)] }
  const old = ':local:gone|grok|0'
  const save = {
    journal: { [old]: record(1000) },
    guild: { ...newGuild(), careers: { [old]: career } },
    roster: { heroes: { [old]: look('Hugo') }, sessions: {}, trails: { [old]: { left: 1, ended: 1 } } }
  }
  const orca = await start(world, { save }, { ':local:w': { project: 'Shop', projectId: 'p1' } })
  const first = await orca.state()
  assert.deepEqual([first.projects, first.heroes[0].mentor], [[{ id: 'p1', name: 'Shop' }], undefined])
  assert.deepEqual(await orca.call('tavern.project', { key: old, project: '__proto__' }), { done: false })
  assert.deepEqual(await orca.call('tavern.project', { key: old, project: 'p1' }), { done: true })
  const { heroes: [hero], gone: [legend] } = await orca.state()
  assert.deepEqual([hero.mentor.name, hero.mentor.percent, legend.clan, legend.school.learning], ['Hugo', 20, 'Shop', 1])
  world[':local:w'] = [task('done', began + 5 * 60_000)]
  assert.equal((await orca.state()).journal[hero.key].xp, 24)
  assert.deepEqual(orca.logs, [])
})
