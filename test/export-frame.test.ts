import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { exportFrame } from '../src/export-frame.ts'
import type { OrcaFrameApi } from 'orca/frame'

test('frame adapter assembles chunks and invokes saveAs immediately with JSON', async () => {
  const calls: unknown[] = []
  const frame = {
    plugin: { request: async (_name: string, input: { index?: number }) => ({ id: 3, index: input.index ?? 0, total: 2, chunk: input.index ? '😀"}' : '{"name":"' }) },
    files: { saveAs: (options: unknown) => { calls.push(options); return Promise.resolve({ status: 'cancelled' as const }) } }
  } as unknown as OrcaFrameApi
  const adapter = exportFrame(frame)
  const data = await adapter.prepare()
  const pending = adapter.save!(data)
  assert.deepEqual(calls, [{ suggestedName: 'agent-tavern-guild.json', mimeType: 'application/json', data: '{"name":"😀"}' }])
  assert.deepEqual(await pending, { status: 'cancelled' })
  assert.equal(exportFrame({ ...frame, files: undefined }).save, undefined)
})
