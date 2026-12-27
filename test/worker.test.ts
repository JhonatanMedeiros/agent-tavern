import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import activate, { deactivate } from '../src/worker.ts'
import { activityOf } from '../ui/model.ts'
import { type World, start } from './fake-orca.ts'

after(deactivate)

test('sorts the tools of different agents into activities', () => {
  assert.equal(activityOf('Read'), 'read')
  assert.equal(activityOf('apply_patch'), 'forge')
  assert.equal(activityOf('run_shell_command'), 'run')
  assert.equal(activityOf('WebFetch'), 'search')
  assert.equal(activityOf('TodoList'), 'read')
  assert.equal(activityOf('Agent'), 'other')
})

test('gathers every workspace and keeps no tool input', async () => {
  const handlers: Record<string, (input: any) => any> = {}
  const stored: Record<string, unknown> = {}
  const focused: string[] = []
  let toolHook: (event: unknown) => void = () => {}
  const agent = (terminalId: string, state: string) => ({ terminalId, title: 'Task', agent: 'codex', state, stateStartedAt: 1 })
  const orca = {
    host: {
      async call(method: string, params: any) {
        if (method === 'workspace.list') {
          const row = (id: string, state: string) => ({ id, name: id, status: { state } })
          return { workspaces: [row('a', 'working'), row('b', 'permission'), row('c', 'inactive')], truncated: false }
        }
        if (method === 'agents.list') {
          assert.notEqual(params.workspaceId, 'c')
          return { agents: [params.workspaceId === 'a' ? agent('t-a', 'working') : agent('t-b', 'waiting')] }
        }
        if (method === 'terminal.focus') focused.push(params.terminalId)
        return { focused: true }
      }
    },
    storage: { get: async (k: string) => stored[k] ?? null, set: async (k: string, v: unknown) => void (stored[k] = v) },
    settings: { get: async () => false },
    events: { on: () => {} },
    hooks: { on: (name: string, handler: typeof toolHook) => void (name === 'agent.tool.after' && (toolHook = handler)) },
    panels: { handle: (name: string, handler: (input: any) => any) => (handlers[name] = handler), post: () => {} },
    commands: { register: (id: string, handler: (input: any) => any) => (handlers[id] = handler) },
    log: (message: string) => assert.fail(message)
  }
  await activate(orca as never)
  toolHook({ terminalId: 't-a', tool: 'Edit', input: { secret: 'do-not-keep' } })
  const state = await handlers['tavern.state']!({})
  assert.deepEqual(state.heroes.map((h: any) => [h.terminalId, h.activity]), [['t-a', 'forge'], ['t-b', null]])
  assert.ok(!JSON.stringify([state, stored]).includes('do-not-keep'))
  assert.deepEqual(await handlers['tavern.focus']!({ key: 'not-a-hero' }), { focused: false })
  await handlers['next']!(undefined)
  assert.deepEqual(focused, ['t-b'])
  assert.equal(state.journal['a|codex|0'].entries[0].quest, 'Task')
  assert.deepEqual(await handlers['tavern.buy']!({ item: 'boots' }), { done: true })
  assert.deepEqual(await handlers['tavern.buy']!({ item: 'staff' }), { done: false })
  assert.deepEqual(await handlers['tavern.buy']!({ item: '__proto__' }), { done: false })
  assert.deepEqual(await handlers['tavern.equip']!({ key: 'a|codex|0', item: 'boots' }), { done: true })
  assert.deepEqual(await handlers['tavern.equip']!({ key: 'b|codex|0', item: 'boots' }), { done: false })
  assert.equal((stored.save as any).guild.gold, 10)
})

test('with too many workspaces, keeps those that need someone and answers the longest wait', async () => {
  const world: World = {}
  const rows: Record<string, object> = {}
  const one = (id: string, state: string, at = Date.now()) => ({ sessionId: id, terminalId: `t-${id}`, title: null, agent: 'claude', state, stateStartedAt: at })
  for (let n = 0; n < 45; n++) {
    world[`idle-${n}`] = [one(`idle-${n}`, 'done')]
    rows[`idle-${n}`] = { status: { state: 'done' }, project: 'Mobile App', projectId: 'p1' }
  }
  world.late = [one('late', 'waiting', Date.now() - 60_000)]
  world.early = [one('early', 'waiting', Date.now() - 600_000)]
  rows.late = rows.early = { status: { state: 'permission' }, project: 'Billing', projectId: 'p2' }
  const orca = await start(world, {}, rows)
  const state = await orca.state()
  assert.equal(state.heroes.length, 40)
  assert.equal(state.truncated, true)
  assert.deepEqual(state.leftOut, { count: 7, calling: 0 })
  assert.deepEqual(state.heroes.filter((hero: any) => hero.state === 'waiting').map((hero: any) => hero.clan), [{ id: 'p2', name: 'Billing' }, { id: 'p2', name: 'Billing' }])
  await orca.commands.next!()
  assert.deepEqual(orca.focused, ['t-early'])

  // Everyone else gets busy as this one ends: its victory is paid all the same.
  for (let n = 0; n < 45; n++) rows[`idle-${n}`] = { status: { state: 'working' }, project: 'Mobile App', projectId: 'p1' }
  world.late = [one('late', 'done')]
  rows.late = { status: { state: 'done' }, project: 'Billing', projectId: 'p2' }
  const after = await orca.state()
  assert.equal(after.journal['late|claude|0'].quests, 1)
})

test('a victory beside the clan is kept as a raid, in the region of the clan', async () => {
  const world: World = {}
  const rows: Record<string, object> = {}
  const one = (id: string, state: string) => ({ sessionId: id, terminalId: `t-${id}`, title: null, agent: 'claude', state, stateStartedAt: Date.now() })
  for (let n = 0; n < 13; n++) {
    world[`w${n}`] = [one(`w${n}`, 'working')]
    rows[`w${n}`] = { project: n < 5 ? 'Mobile App' : `solo-${n}`, projectId: n < 5 ? 'p1' : `solo-${n}` }
  }
  const orca = await start(world, {}, rows)
  await orca.state()
  world.w0 = [one('w0', 'done')]
  world.w9 = [one('w9', 'done')]
  const { guild } = await orca.state()
  const won = (key: string) => guild.log.find((loot: any) => loot.hero === key)
  assert.equal(won('w0|claude|0').raid, true)
  assert.equal(won('w9|claude|0').raid, undefined)
  world.w1 = [one('w1', 'done')]
  const later = (await orca.state()).guild.log.find((loot: any) => loot.hero === 'w1|claude|0')
  assert.deepEqual([later.raid, later.region], [undefined, won('w0|claude|0').region])
})

test('a shared dungeon survives a worker restart and pays each participant once', async () => {
  const world: World = {}
  const rows: Record<string, object> = {}
  const stored: Record<string, unknown> = {}
  const one = (id: string, state: string) => ({ sessionId: id, terminalId: `t-${id}`, title: null, agent: 'claude', state, stateStartedAt: Date.now() - (state === 'working' ? 120_000 : 0) })
  for (let n = 0; n < 13; n++) {
    world[`d${n}`] = [one(`d${n}`, n < 5 ? 'working' : 'done')]
    rows[`d${n}`] = { project: n < 5 ? 'Raid' : `other${n}`, projectId: n < 5 ? 'raid' : `other${n}` }
  }
  let orca = await start(world, stored, rows)
  assert.equal((await orca.state()).dungeons[0].members.length, 5)
  world.d0 = [one('d0', 'done')]
  assert.equal((await orca.state()).dungeons[0].contributions, 1)
  deactivate()
  orca = await start(world, stored, rows)
  assert.equal((await orca.state()).dungeons[0].contributions, 1)
  const baseline = structuredClone(stored) as any
  baseline.save.dungeons = []
  for (let n = 1; n < 5; n++) world[`d${n}`] = [one(`d${n}`, 'done')]
  const cleared = await orca.state()
  assert.equal(cleared.dungeons[0].defeated, true)
  const gold = cleared.guild.gold
  deactivate()
  const comparison = await start(world, baseline, rows)
  assert.equal(gold - (await comparison.state()).guild.gold, 50)
  deactivate()
  orca = await start(world, stored, rows)
  assert.equal((await orca.state()).guild.gold, gold)
})

test('a quick reply deals no blow to the dungeon', async () => {
  const world: World = {}
  const rows: Record<string, object> = {}
  const one = (id: string, state: string) => ({ sessionId: id, terminalId: `t-${id}`, title: null, agent: 'claude', state, stateStartedAt: Date.now() })
  for (let n = 0; n < 13; n++) {
    world[`q${n}`] = [one(`q${n}`, n < 5 ? 'working' : 'done')]
    rows[`q${n}`] = { project: n < 5 ? 'Raid' : `other${n}`, projectId: n < 5 ? 'raid' : `other${n}` }
  }
  const orca = await start(world, {}, rows)
  await orca.state()
  world.q0 = [one('q0', 'done')]
  assert.equal((await orca.state()).dungeons[0].contributions, 0)
  deactivate()
})
