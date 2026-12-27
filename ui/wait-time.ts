/** An individual request is identified by a stable, opaque request ID. */
export type WaitEvent =
  | { type: 'request'; id: string; at: number }
  | { type: 'response'; id: string; at: number }
  | { type: 'close'; at: number }

export type WaitState = {
  open: Record<string, number>
  intervals: { start: number; end: number }[]
  /** IDs already observed, including completed requests, for replay deduplication. */
  seen: string[]
}

/** Apply ordered observations for one hero. A close ends every outstanding request. */
export function trackWaits(state: WaitState, event: WaitEvent): WaitState {
  if (!Number.isFinite(event.at)) return state
  const open = { ...state.open }
  const intervals = state.intervals.slice()
  const seen = state.seen.slice()
  if (event.type === 'request') {
    if (seen.includes(event.id)) return state
    seen.push(event.id)
    Object.defineProperty(open, event.id, { value: event.at, enumerable: true, configurable: true, writable: true })
  } else {
    const ids = event.type === 'close' ? Object.keys(open) : [event.id]
    for (const id of ids) {
      if (!Object.hasOwn(open, id) || event.at < open[id]) continue
      intervals.push({ start: open[id], end: event.at })
      delete open[id]
    }
  }
  return { open, intervals, seen }
}

/** Include open requests only through the observation time, without closing them. */
export function observedWaits(state: WaitState, at: number): { intervals: { start: number; end: number }[]; pending: number } {
  const starts = Object.values(state.open)
  return {
    intervals: state.intervals.concat(starts.filter(start => Number.isFinite(at) && at >= start).map(start => ({ start, end: at }))),
    pending: starts.filter(start => Number.isFinite(at) && at >= start).length,
  }
}

/** Split elapsed request time at local calendar midnights, including DST changes. */
export function waitedSlices(intervals: readonly { start: number; end: number }[]): { day: string; ms: number }[] {
  const totals = new Map<string, number>()
  for (const { start, end } of intervals) {
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || !Number.isFinite(new Date(start).getTime()) || !Number.isFinite(new Date(end).getTime())) continue
    let cursor = start
    while (cursor < end) {
      const date = new Date(cursor)
      const day = `${date.getFullYear().toString().padStart(4, '0')}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`
      const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime()
      if (!Number.isFinite(next) || next <= cursor) break
      const until = Math.min(end, next)
      totals.set(day, (totals.get(day) ?? 0) + until - cursor)
      cursor = until
    }
  }
  return [...totals].sort(([a], [b]) => a.localeCompare(b)).map(([day, ms]) => ({ day, ms }))
}
