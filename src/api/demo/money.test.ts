import * as demo from './money';

const K = 'k-12345678';
const closing = (id: number) => Number(demo.cash().rows.find((r) => r.accountId === id)!.closing);

describe('Money sample data (demo mode only)', () => {
  it('adds up', () => {
    const c = demo.cash();
    expect(c.totals.closing).toBe('2322000.00');
    expect(c.wallet?.difference).toBe('2200.00');
    expect(demo.ownerLoans().totalOwed).toBe('3250000.00');
    expect(demo.issues('all').counts).toEqual({ me: 3, staff: 3, courier: 2, statement: 2, all: 6 });
  });

  it('refuses to pay a supplier bill here, and a stale due', () => {
    expect(() => demo.payDue(-12, { amount: '1.00', accountId: 1, date: '2026-12-09', note: '', version: 1, key: K })).toThrow(/portal/);
    expect(() => demo.payDue(72, { amount: '1.00', accountId: 1, date: '2026-12-09', note: '', version: 9, key: K })).toThrow(/changed/);
  });

  it('records the owner’s loan that fixes B7, and the issue closes', () => {
    const hbl = closing(1);
    const v = demo.issue(7).version;
    const body = { lenderAccountId: 11, kind: 'lent' as const, amount: '25000.00', date: '2026-12-02', otherAccountId: 1, note: 'My deposit', issue: { id: 7, version: v }, key: K };
    expect(demo.recordLoan(body)).toMatchObject({ issueFixed: true, warning: null });
    // a second fix of the same issue is refused before anything posts
    expect(() => demo.recordLoan({ ...body, issue: { id: 7, version: demo.issue(7).version } })).toThrow(/closed already/);
    expect(closing(1)).toBe(hbl + 25_000);
    expect(demo.ownerLoans().lenders[0]!.owed).toBe('2475000.00');
    expect(demo.issue(7).state).toBe('fixed');
    expect(demo.issues('me').rows.some((r) => r.id === 7)).toBe(false);
  });

  it('pays an advance out of the account, with a warning past the salary', () => {
    const cash = closing(3);
    const a = demo.payAdvance({ accountId: 33, amount: '20000.00', fromAccountId: 3, date: '2026-12-09', reason: 'Family need', key: K });
    expect(a.countedAgainstSalary).toBe('14000.00');
    expect(a.warning).toMatch(/more than what is left/);
    expect(closing(3)).toBe(cash - 20_000);
    expect(() => demo.payAdvance({ accountId: 31, amount: '1.00', fromAccountId: 3, date: '2026-12-09', reason: 'x', key: K })).toThrow(/reason/);
  });

  it('raises a money issue for a count that differs, and posts nothing', () => {
    const before = closing(3);
    const r = demo.saveCashCount({ accountId: 3, countedOn: '2026-12-01', counted: String(before - 300), note: 'Counted with Imran' });
    expect(r.difference).toBe('-300.00');
    expect(demo.issue(r.issueId!).state).toBe('open');
    expect(closing(3)).toBe(before);
  });

  it('lets the owner close last month over the missing statement only with a reason', () => {
    const t = demo.todo();
    const m = demo.month(t.monthClose!.month);
    expect(m.canCloseWithReason).toBe(true);
    expect(() => demo.closeMonth(m.month, null)).toThrow(/Bank Alfalah/);
    expect(demo.closeMonth(m.month, 'Statement is late').version).toBe(m.version + 1);
    expect(demo.todo().monthClose).toBeNull();
  });
});
