import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import activate, { deactivate } from '../src/worker.ts'
import { activityOf } from '../ui/model.ts'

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
