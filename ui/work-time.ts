/** Half-open observed intervals, in epoch milliseconds. Group by stable hero key
 * before calling; merge sessions across projects before attributing work to a
 * project, so overlapping sessions do not count twice. Missing observations
 * must not be filled in as work. */
export function workedSlices(intervals: readonly { start: number; end: number }[]): { day: string; ms: number }[] {
  const sorted = intervals.filter(({ start, end }) => Number.isFinite(start) && Number.isFinite(end) && end > start && !Number.isNaN(new Date(start).getTime()) && !Number.isNaN(new Date(end).getTime()))
    .map(({ start, end }) => ({ start, end })).sort ( (a, b) => a.start - b.start || a.end - b.end);
  const merged: { start: number; end: number }[] = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
    else merged.push(interval);
  }
  const days = new Map<string, number>();
  for (const interval of merged) {
    let cursor = interval.start;
    while (cursor < interval.end) {
      const date = new Date(cursor);
      const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const midnight = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
      const end = Math.min(interval.end, midnight);
      if (!(end > cursor)) break;
      days.set(day, (days.get(day) ?? 0) + end - cursor);
      cursor = end;
    }
  }
  return [...days].map(([day, ms]) => ({ day, ms }));
}

/** Sum daily rows for an inclusive local-date period. Rows must already have
 * overlap removed across projects for each hero; daily aggregates cannot be
 * deduplicated after the original intervals have been discarded. */
export function heroPeriodTotals(rows: readonly { day: string; heroKey: string; workedMs: number; waitedMs: number }[], from: string, to: string): { heroKey: string; workedMs: number; waitedMs: number }[] {
  const totals = new Map<string, { heroKey: string; workedMs: number; waitedMs: number }>();
  for (const row of rows) {
    if (row.day < from || row.day > to) continue;
    const total = totals.get(row.heroKey) ?? { heroKey: row.heroKey, workedMs: 0, waitedMs: 0 };
    total.workedMs += row.workedMs;
    total.waitedMs += row.waitedMs;
    totals.set(row.heroKey, total);
  }
  return [...totals.values()];
}
