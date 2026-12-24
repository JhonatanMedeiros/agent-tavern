import assert from 'node:assert/strict'
import activate from '../src/worker.ts'

/** Orca refuses a message that JSON would change, such as one with a field set to undefined. */
const json = <T>(value: T): T => {
  assert.deepStrictEqual(value, JSON.parse(JSON.stringify(value)), 'a non-JSON value')
  return value
}

export type World = { [workspace: string]: Record<string, unknown>[] }

/** The worker on a pretend Orca with the real storage and message limits. */
export async function start(world: World, stored: Record<string, unknown> = {}, rows: Record<string, object> = {}) {
  const handlers: Record<string, (input?: any) => any> = {}
  const posts: number[] = []
  const logs: string[] = []
  const focused: string[] = []
  const commands: Record<string, () => unknown> = {}
  // Failures to inject, for the keys that hold the gold.
  const faults = { set: 0, daily: false }
  const hooks: Record<string, (event: unknown) => unknown> = {}
  const size = (value: unknown) => Buffer.byteLength(JSON.stringify(value))
  await activate({
    host: {
      async call(method: string, params: any) {
        if (method === 'workspace.list') {
          return { workspaces: Object.keys(world).map((id) => ({ id, name: id, status: { state: 'working' }, ...rows[id] })), truncated: false }
        }
        if (method === 'agents.list') return { agents: structuredClone(world[params.workspaceId]) }
        if (method === 'terminal.focus') focused.push(params.terminalId)
        return { focused: true, opened: true }
      }
    },
    storage: {
      get: async (key: string) => structuredClone(stored[key] ?? null),
      set: async (key: string, value: unknown) => {
        await new Promise((done) => setTimeout(done, 5))
        if (faults.set > 0 && (key === 'guild' || key === 'save') && faults.set--) throw new Error('disk full')
        if (faults.daily && key === 'backup.daily') throw new Error('quota')
        if (size(value) > 256 * 1024) throw new Error(`value over 256 KiB: ${key}`)
        stored[key] = structuredClone(json(value))
      },
      delete: async (key: string) => void delete stored[key]
    },
    settings: { get: async () => false },
    events: { on: () => {} },
    hooks: { on: (name: string, handler: (event: unknown) => unknown) => (hooks[name] = handler) },
    panels: {
      handle: (name: string, handler: (input?: any) => any) => (handlers[name] = handler),
      post: (_: string, payload: unknown) => posts.push(size(json(payload)))
    },
    commands: { register: (name: string, handler: () => unknown) => (commands[name] = handler) },
    log: (message: string) => logs.push(message)
  } as never)
  const call = async (name: string, input: unknown = {}) => structuredClone(json(await handlers[name]!(input)))
  return { call, stored, posts, logs, focused, commands, faults, hooks, state: () => call('tavern.state') }
}
