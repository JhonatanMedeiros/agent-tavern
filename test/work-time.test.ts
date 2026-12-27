import { test } from 'node:test';
import { deepStrictEqual } from 'node:assert';
import { workedSlices, heroPeriodTotals } from '../ui/work-time.ts';

test('unions overlapping sessions and preserves pauses and resumed work', () => {
  const start = new Date(2025, 0, 2, 10).getTime();
  deepStrictEqual(workedSlices([{ start: start + 30, end: start + 90 }, { start, end: start + 60 }, { start: start + 120, end: start + 150 }, { start, end: start }]), [{ day: '2025-01-02', ms: 120 }]);
});

test('splits at local midnight and handles daylight saving transitions', () => {
  const start = new Date(2025, 2, 8, 23).getTime();
  const midnight = new Date(2025, 2, 9).getTime();
  const end = new Date(2025, 2, 10).getTime();
  deepStrictEqual(workedSlices([{ start, end }]), [{ day: '2025-03-08', ms: midnight - start }, { day: '2025-03-09', ms: end - midnight }]);
});

test('totals inclusive days by stable hero across projects', () => {
  const rows = [
    { day: '2025-01-01', heroKey: 'a', projectKey: 'x', workedMs: 10, waitedMs: 2 },
    { day: '2025-01-02', heroKey: 'a', projectKey: 'y', workedMs: 20, waitedMs: 3 },
    { day: '2025-01-02', heroKey: 'b', projectKey: 'x', workedMs: 4, waitedMs: 5 },
    { day: '2025-01-03', heroKey: 'a', projectKey: 'x', workedMs: 100, waitedMs: 100 },
  ];
  deepStrictEqual(heroPeriodTotals(rows, '2025-01-01', '2025-01-02'), [{ heroKey: 'a', workedMs: 30, waitedMs: 5 }, { heroKey: 'b', workedMs: 4, waitedMs: 5 }]);
});
