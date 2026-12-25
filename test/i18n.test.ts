import assert from 'node:assert/strict'
import { test } from 'node:test'
import { strings } from '../ui/i18n.ts'

test('tells how long in the largest unit that fits', () => {
  const minute = 60_000
  const { time } = strings('pt-BR')
  // A clock slightly behind the agent's must not show a negative wait.
  assert.deepEqual([0, 59, 112, 600, 31 * 60 + 5].map((n) => strings('en').lasting(n * minute)), ['0 min', '59 min', '1 h 52 min', '10 h', '31 h'])
  assert.deepEqual([-minute, 0, minute, 59 * minute, 60 * minute, 24 * 60 * minute].map(time), ['agora', 'agora', '1 min', '59 min', '1 h', '1 d'])
})
