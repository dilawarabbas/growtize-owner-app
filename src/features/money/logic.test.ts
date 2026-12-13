import { advanceLeft, afterPaying, barPct, closeState, countDue, countResult, moneyNow, staffLine, toReceipt, todoCount } from './logic';
import type { Cash, MoneyTodo } from '@/api/money';

describe('salary advances', () => {
  it('works out what is left of this month’s salary', () => {
    expect(advanceLeft(25_000, 10_000)).toEqual({ left: 15_000, beyond: false });
    expect(advanceLeft(20_000, 25_000)).toEqual({ left: 0, beyond: true });
    expect(advanceLeft(null, 5_000)).toBeNull();
  });

  it('marks half the salary or more as high, and nothing with no salary', () => {
    expect(staffLine(40_000, 15_000)).toEqual({ pct: 38, high: false });
    expect(staffLine(28_000, 14_000)).toEqual({ pct: 50, high: true });
    expect(staffLine(null, 5_000)).toBeNull();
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

describe('closing a month', () => {
  const m = (blockers: string[], canCloseWithReason: boolean, closed = false) => ({ closed, blockers, canCloseWithReason });
  it('closes as it is with no blockers', () => {
    expect(closeState(m([], false), '')).toEqual({ blocked: false, needsReason: false, reasonOk: false, canClose: true });
  });
  it('needs a reason of 5–300 characters to close over what a reason may close over', () => {
    expect(closeState(m(['No statement'], true), ' abc ')).toMatchObject({ needsReason: true, reasonOk: false, canClose: false });
    expect(closeState(m(['No statement'], true), 'Fine to close')).toMatchObject({ canClose: true });
    expect(closeState(m(['No statement'], true), 'x'.repeat(301))).toMatchObject({ reasonOk: false, canClose: false });
  });
  it('cannot close over drafts or an unended month, whatever the reason; nor close twice', () => {
    expect(closeState(m(['2 drafts'], false), 'A good reason')).toMatchObject({ blocked: true, canClose: false });
    expect(closeState(m([], false, true), 'A good reason')).toMatchObject({ blocked: true, canClose: false });
  });
});

describe('the money to-do', () => {
  const t: MoneyTodo = {
    issues: { me: 2, staff: 3, courier: 1, statement: 1, all: 6 },
    monthClose: { month: '2026-11', blockers: [] },
    dues: { overdue: 1, overdueAmount: '186000.00', thisWeek: 2, thisWeekAmount: '128000.00', noDate: 1 },
    cashCounts: [
      { accountId: 3, name: 'Cash in hand', lastCountedOn: '2026-12-09', daysAgo: 0 },
      { accountId: 4, name: 'Rider float cash', lastCountedOn: '2026-11-29', daysAgo: 10 },
      { accountId: 5, name: 'Petty cash', lastCountedOn: null, daysAgo: null },
    ],
  };
  it('counts what needs the owner: issues, the month, dues due now, cash not counted today', () => {
    expect(t.cashCounts.map(countDue)).toEqual([false, true, true]);
    expect(todoCount(t)).toBe(2 + 1 + 3 + 2);
    expect(todoCount({ ...t, monthClose: null, cashCounts: [] })).toBe(5);
  });
});

describe('a receipt photo', () => {
  it('goes as Growtize takes it, named by its type', () => {
    expect(toReceipt({ uri: 'file:///a.jpg', mimeType: 'image/jpeg', fileSize: 800_000 })).toEqual({ uri: 'file:///a.jpg', name: 'receipt.jpg', type: 'image/jpeg' });
    expect(toReceipt({ uri: 'file:///b', fileName: 'IMG_1.png', mimeType: 'image/png' })).toEqual({ uri: 'file:///b', name: 'IMG_1.png', type: 'image/png' });
  });
  it('refuses what Growtize would refuse: over 5 MB, or not JPG/PNG/WebP', () => {
    expect(toReceipt({ uri: 'x', mimeType: 'image/jpeg', fileSize: 5 * 1024 * 1024 + 1 })).toMatch(/over 5 MB/);
    expect(toReceipt({ uri: 'x', mimeType: 'image/heic' })).toMatch(/JPG, PNG or WebP/);
  });
});

describe('the money headline (cash and bank plus the LogiPay wallet)', () => {
  const row = (accountId: number, closing: string) => ({ accountId, name: `A${accountId}`, opening: closing, in: '0.00', out: '0.00', closing, entries: 0 });
  const cash = (rows: ReturnType<typeof row>[], wallet: Cash['wallet']): Cash => ({ date: '2026-12-13', rows, totals: { opening: '0.00', in: '0.00', out: '0.00', closing: rows.reduce((a, r) => a + Number(r.closing), 0).toFixed(2), entries: 0 }, wallet });
  const w = (accountId: number | null, walletBalance: string | null) => ({ accountId, account: 'Courier payouts', walletBalance, booksBalance: '480000.00', difference: walletBalance === null ? null : '0.00', at: null });

  it('adds the wallet when it is not a pay-from account', () => {
    expect(moneyNow(cash([row(1, '100000.00')], w(9, '486200.00')))).toEqual({ cashBank: 100000, wallet: 486200, total: 586200 });
  });

  it('counts the wallet once when it is also a pay-from row (its books row is replaced by what LogiPay says)', () => {
    expect(moneyNow(cash([row(1, '100000.00'), row(9, '480000.00')], w(9, '486200.00')))).toEqual({ cashBank: 100000, wallet: 486200, total: 586200 });
  });

  it('does not count an unread wallet balance as Rs 0', () => {
    expect(moneyNow(cash([row(1, '100000.00')], w(9, null)))).toEqual({ cashBank: 100000, wallet: null, total: 100000 });
    expect(moneyNow(cash([row(1, '100000.00'), row(9, '480000.00')], w(9, null)))).toEqual({ cashBank: 100000, wallet: null, total: 580000 });
  });

  it('is cash and bank alone without LogiPay', () => {
    expect(moneyNow(cash([row(1, '100000.00')], null))).toEqual({ cashBank: 100000, wallet: null, total: 100000 });
  });
});

describe('cash counts due (growtize-node money/home.ts COUNT_AFTER_DAYS = 3)', () => {
  it('asks for a count after 3 days or when never counted, as the portal does', () => {
    const c = (daysAgo: number | null) => ({ accountId: 1, name: 'Cash', lastCountedOn: null, daysAgo });
    expect([null, 0, 1, 2, 3, 10].map((d) => countDue(c(d)))).toEqual([true, false, false, false, true, true]);
  });
});
