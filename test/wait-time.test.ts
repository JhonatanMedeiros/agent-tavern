import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { trackWaits, observedWaits, waitedSlices, type WaitState } from '../ui/wait-time.ts'

test('deduplicates requests and responses, and closes outstanding requests', () => {
  let state: WaitState = { open: {}, intervals: [], seen: [] }
  state = trackWaits(state, { type: 'request', id: 'a', at: 10 })
  state = trackWaits(state, { type: 'request', id: 'a', at: 20 })
  state = trackWaits(state, { type: 'request', id: 'b', at: 30 })
  assert.deepEqual(observedWaits(state, 40), { intervals: [{ start: 10, end: 40 }, { start: 30, end: 40 }], pending: 2 })
  state = trackWaits(state, { type: 'response', id: 'a', at: 50 })
  state = trackWaits(state, { type: 'response', id: 'a', at: 60 })
  state = trackWaits(state, { type: 'request', id: 'a', at: 70 })
  state = trackWaits(state, { type: 'close', at: 80 })
  assert.deepEqual(observedWaits(state, 90), { intervals: [{ start: 10, end: 50 }, { start: 30, end: 80 }], pending: 0 })
})

test('splits intervals at local midnight and adds overlapping requests', () => {
  const start = new Date(2025, 0, 1, 23, 30).getTime()
  const end = new Date(2025, 0, 2, 0, 30).getTime()
  assert.deepEqual(waitedSlices([{ start, end }, { start, end }]), [
    { day: '2025-01-01', ms: 3600000 }, { day: '2025-01-02', ms: 3600000 },
  ])
})
