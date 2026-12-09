import { advanceLeft, afterPaying, barPct, closeState, countResult, issuesFor, staffLine } from './logic';
import type { IssueList } from '@/api/money';

describe('salary advances', () => {
  it('works out what is left of the salary, as the canvas shows it', () => {
    expect(advanceLeft(40_000, 15_000, 10_000)).toEqual({ left: 15_000, low: true, beyond: false });
    expect(advanceLeft(30_000, 0, 5_000)).toEqual({ left: 25_000, low: false, beyond: false });
    // more than the rest of the salary: shows Rs 0, and the rest comes off next month
    expect(advanceLeft(26_000, 5_000, 25_000)).toEqual({ left: 0, low: true, beyond: true });
  });

  it('marks half the salary or more as high', () => {
    expect(staffLine(40_000, 15_000)).toEqual({ pct: 38, high: false, left: 25_000 });
    expect(staffLine(28_000, 14_000)).toEqual({ pct: 50, high: true, left: 14_000 });
    expect(staffLine(30_000, 0)).toEqual({ pct: 0, high: false, left: 30_000 });
  });
});

describe('paying from an account', () => {
  it('says the balance after, or that it is not enough', () => {
    expect(afterPaying(1_840_000, 186_000)).toEqual({ enough: true, after: 1_654_000 });
    expect(afterPaying(180_000, 186_000)).toEqual({ enough: false, after: -6_000 });
    expect(afterPaying(180_000, 180_000)).toEqual({ enough: true, after: 0 });
  });
});

describe('counting the cash', () => {
  it('compares the count with the books', () => {
    expect(countResult(180_000, 179_700)).toEqual({ kind: 'short', diff: 300 });
    expect(countResult(180_000, 180_000)).toEqual({ kind: 'match', diff: 0 });
    expect(countResult(180_000, 181_000)).toEqual({ kind: 'over', diff: 1_000 });
    expect(countResult(180_000, null)).toBeNull();
  });
});

describe('expense bars', () => {
  it('scales each head against the largest, one decimal', () => {
    expect(barPct(120_000, 280_000)).toBe(42.9);
    expect(barPct(280_000, 280_000)).toBe(100);
    expect(barPct(5, 0)).toBe(0);
  });
});

describe('money issue tabs', () => {
  const list: IssueList = {
    counts: { you: 2, staff: 12, sonic: 6, statement: 4, all: 24 },
    rows: [
      { code: 'B7', tab: 'you', title: 'a', amount: null, state: 'open', sub: '' },
      { code: 'W2', tab: 'you', title: 'b', amount: null, state: 'ready', sub: '' },
      { code: 'E3', tab: 'staff', title: 'c', amount: null, state: 'waiting', sub: '' },
    ],
  };
  it('shows a tab’s rows and says when there are more than listed', () => {
    expect(issuesFor(list, 'you')).toEqual({ rows: list.rows.slice(0, 2), total: 2, more: false });
    expect(issuesFor(list, 'staff')).toMatchObject({ total: 12, more: true });
    expect(issuesFor(list, 'all').rows).toHaveLength(3);
  });
});

describe('closing a month', () => {
  const ok = { label: '', sub: '', state: 'ok' as const };
  const warn = { ...ok, state: 'warn' as const };
  const stop = { ...ok, state: 'stop' as const };
  it('is blocked by any stop, whatever the reason says', () => {
    expect(closeState([ok, stop, warn], 'A good reason')).toEqual({ blocked: true, needsReason: true, reasonOk: true, canClose: false });
  });
  it('needs a reason of 5–300 characters only when closing over warnings', () => {
    expect(closeState([ok, warn], ' abc ')).toMatchObject({ needsReason: true, reasonOk: false, canClose: false });
    expect(closeState([ok, warn], 'Fine to close')).toMatchObject({ canClose: true });
    expect(closeState([ok, warn], 'x'.repeat(301))).toMatchObject({ reasonOk: false, canClose: false });
    expect(closeState([ok, ok], '')).toMatchObject({ needsReason: false, canClose: true });
  });
});
