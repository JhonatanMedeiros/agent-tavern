import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { portableChunks } from '../src/portable.ts'
import { newGuild } from '../ui/rpg.ts'
import { newRoster } from '../ui/roster.ts'
import type { Save } from '../src/store.ts'

test('portable chunks preserve large saves and fit in messages', () => {
  const save = { journal: { hero: { entries: [{ quest: '😀"\\'.repeat(90000), at: 1, mood: 'win' }], seen: 1 } }, guild: newGuild(), roster: newRoster() } as unknown as Save
  const chunks = portableChunks(save)
  assert.ok(chunks.length > 1)
  for (const [index, chunk] of chunks.entries()) {
    const message = { id: 1, index, total: chunks.length, chunk }
    assert.ok(new TextEncoder().encode(JSON.stringify(message)).length < 256 * 1024)
  }
  assert.deepEqual(JSON.parse(chunks.join('')), { format: 'agent-tavern', version: 1, save })
})
