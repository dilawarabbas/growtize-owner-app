import * as demo from './demo/money';

describe('Money calls outside demo mode', () => {
  beforeEach(() => jest.resetModules());

  it('refuse with NOT_YET and never call Growtize (no contract yet)', async () => {
    jest.doMock('@/config', () => ({ API_BASE: 'https://portal.growtize.com/api/v2', DEMO: false }));
    const fetchSpy = jest.fn();
    global.fetch = fetchSpy as unknown as typeof fetch;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m = require('./money') as typeof import('./money');
    expect(m.MONEY_ON).toBe(false);
    await expect(m.getCashPosition()).rejects.toMatchObject({ status: 404, code: 'NOT_YET' });
    await expect(m.payDue(2291, { amount: '1.00', accountId: 1, on: '2026-12-09', note: '', key: 'k-12345678' })).rejects.toMatchObject({ code: 'NOT_YET' });
    await expect(m.recordLoan({ ownerId: 1, kind: 'lent', amount: '1.00', accountId: 1, on: '2026-12-09', note: '', key: 'k-12345678' })).rejects.toMatchObject({ code: 'NOT_YET' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('Money sample data', () => {
  it('adds up as the canvas shows it', () => {
    expect(demo.cashPosition().total).toBe('2790400.00');
    expect(demo.ownerLoans().total).toBe('3250000.00');
    expect(demo.advances().total).toBe('46000.00');
    expect(demo.expenses(null).total).toBe('642800.00');
    expect(demo.dues().dueThisWeek).toBe('438500.00');
    const t = demo.todo();
    expect(t.count).toBe(14);
    expect(t.dues).toMatchObject({ bills: '328500.00', salaries: '110000.00' });
    expect(demo.issues().counts).toEqual({ you: 9, staff: 12, sonic: 6, statement: 4, all: 31 });
  });

  it('refuses to pay a bill that may be posted twice', () => {
    expect(() => demo.payDue(2287, { amount: '142500.00', accountId: 1, on: '2026-12-09', note: '', key: 'k-12345678' })).toThrow(/posted twice/);
  });

  it('keeps November from closing while the Alfalah statement is missing', () => {
    expect(() => demo.closeMonth('2026-11', 'A good reason')).toThrow(/Bank Alfalah/);
  });

  it('records the owner’s loan that fixes B7, and the issue closes', () => {
    const hbl = Number(demo.accounts().find((a) => a.id === 1)!.balance);
    demo.recordLoan({ ownerId: 1, kind: 'lent', amount: '25000.00', accountId: 1, on: '2026-12-02', note: 'My deposit', issue: 'B7', key: 'k-12345678' });
    expect(Number(demo.accounts().find((a) => a.id === 1)!.balance)).toBe(hbl + 25_000);
    expect(demo.ownerLoans().owners[0]!.owed).toBe('2475000.00');
    expect(demo.issues().rows.find((r) => r.code === 'B7')).toBeUndefined();
    expect(demo.issues().counts.you).toBe(8);
  });

  it('pays an advance off the next salaries and the account', () => {
    demo.payAdvance({ staffId: 5, amount: '5000.00', accountId: 3, on: '2026-12-09', reason: '', key: 'k-12345678' });
    expect(demo.advances().total).toBe('51000.00');
    expect(demo.dues().toPay.find((d) => d.kind === 'salaries')!.amount).toBe('105000.00');
    expect(demo.accounts().find((a) => a.id === 3)!.balance).toBe('175000.00');
  });

  it('raises a money issue for a count that differs, and posts nothing', () => {
    const before = demo.accounts().find((a) => a.id === 3)!.balance;
    const e = demo.saveCashCount(3, String(Number(before) - 300), 'Counted with Imran');
    expect(e.diff).toBe('-300.00');
    expect(e.issue).toMatch(/^C\d+$/);
    expect(demo.issues().rows.some((r) => r.code === e.issue)).toBe(true);
    expect(demo.accounts().find((a) => a.id === 3)!.balance).toBe(before);
  });
});
