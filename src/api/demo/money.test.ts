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

describe('Send money sample (demo mode only)', () => {
  beforeAll(() => {
    demo.resetSendPin();
    demo.setSendPin({ pin: '583920', password: 'secret' });
  });
  it('texts a code, refuses a wrong one, sends on the right one, and the same key sends nothing new', () => {
    const before = Number(demo.cash().wallet!.walletBalance);
    const body = { beneficiaryId: 302, amount: '15000.00', accountId: 31, memo: 'Spices', pin: '583920', key: 'send-key-1' };
    const p = demo.sendMoney(body);
    expect(p).toMatchObject({ status: 'code_sent', fee: '25.00', accountName: 'Suppliers payable' });
    expect(demo.sendMoney(body).id).toBe(p.id);
    expect(() => demo.confirmSend(p.id, '000000')).toThrow(/not right/);
    expect(demo.sendPayment(p.id).status).toBe('code_sent');
    expect(demo.confirmSend(p.id, demo.DEMO_SEND_CODE).status).toBe('sent');
    expect(() => demo.confirmSend(p.id, demo.DEMO_SEND_CODE)).toThrow(/sent already/);
    expect(Number(demo.cash().wallet!.walletBalance)).toBe(before - 15025);
    expect(demo.paymentsOut(1).rows[0]).toMatchObject({ txnId: null, state: 'on_its_way', to: 'Al-Sajid Pansar' });
  });

  it('refuses a payee the wallet has not confirmed, and a payment with no account to book to', () => {
    expect(() => demo.sendMoney({ beneficiaryId: 304, amount: '100.00', accountId: 31, memo: '', pin: '583920', key: 'send-key-2' })).toThrow(/Beneficiary Management/);
    expect(() => demo.sendMoney({ beneficiaryId: 303, amount: '100.00', accountId: null, memo: '', pin: '583920', key: 'send-key-3' })).toThrow(/account/);
  });

  it('books a payment made in the wallet once, and refuses anything else', () => {
    const before = demo.paymentsOut(1).toBook;
    const v = demo.bookPayout(90037, { accountId: 25, memo: null, key: 'book-key-1' });
    expect(demo.bookPayout(90037, { accountId: 25, memo: null, key: 'book-key-1' })).toEqual(v);
    expect(demo.paymentsOut(1).toBook).toBe(before - 1);
    expect(() => demo.bookPayout(90037, { accountId: 25, memo: null, key: 'book-key-2' })).toThrow(/Booked already/);
    expect(() => demo.bookPayout(88710, { accountId: 25, memo: null, key: 'book-key-3' })).toThrow();
    expect(() => demo.bookPayout(1, { accountId: 25, memo: null, key: 'book-key-4' })).toThrow(/not a payment out/);
  });
});

describe('Transfer PIN sample (demo mode only)', () => {
  it('needs a PIN set with the password, counts wrong PINs, locks on the 5th and a right PIN starts again', () => {
    const send = (pin: string, key: string) => demo.sendMoney({ beneficiaryId: 302, amount: '100.00', accountId: 31, memo: '', pin, key });
    demo.resetSendPin();
    expect(demo.sendPin()).toEqual({ set: false, lockedUntil: null, triesLeft: 5 });
    expect(() => send('583920', 'pin-key-0')).toThrow(/Set your transfer PIN first/);
    expect(() => demo.setSendPin({ pin: '583920' })).toThrow(/password/);
    expect(demo.setSendPin({ pin: '583920', password: 'secret' }).set).toBe(true);
    expect(() => send('111222', 'pin-key-1')).toThrow(/4 tries left/);
    // a refused start frees the key: the same key with the right PIN goes on
    expect(send('583920', 'pin-key-1').status).toBe('code_sent');
    expect(demo.sendPin().triesLeft).toBe(5);
    for (let i = 0; i < 4; i++) expect(() => send('111222', `pin-key-w${i}`)).toThrow(/not right/);
    expect(() => send('111222', 'pin-key-w5')).toThrow(/locked for 30 minutes/);
    expect(demo.sendPin().lockedUntil).not.toBeNull();
    expect(() => send('583920', 'pin-key-2')).toThrow(/locked until/);
    demo.resetSendPin();
  });
});

describe('I paid something sample (demo mode only)', () => {
  it('posts an owner’s payment at once, once per key, and remembers the amount as usual', () => {
    const cashBefore = closing(3);
    const body = { categoryId: 11, accountId: 312, paidFromAccountId: 3, storeId: null, amount: '3900.00', date: '2026-12-10', note: '', key: 'pay-key-1' };
    const a = demo.recordPayment(body);
    expect(a).toMatchObject({ waiting: false, warning: null });
    expect(demo.recordPayment(body)).toEqual(a);
    expect(closing(3)).toBe(cashBefore - 3900);
    expect(demo.payForm().categories.find((c) => c.id === 11)!.accounts.find((x) => x.id === 312)!.usual).toBe('3900.00');
    expect(demo.expenses('2026-12', null).items[0]).toMatchObject({ entryId: a.entryId, store: 'Shared', description: 'Internet – Wateen' });
  });

  it('refuses an account that is not the item’s, and a name already in the chart', () => {
    expect(() => demo.recordPayment({ categoryId: 11, accountId: 308, paidFromAccountId: 3, storeId: null, amount: '1.00', date: '2026-12-10', note: '', key: 'pay-key-2' })).toThrow(/which one/);
    expect(demo.addPayChoice(11, ' Nayatel ')).toMatchObject({ name: 'Internet – Nayatel' });
    expect(() => demo.addPayChoice(11, 'nayatel')).toThrow(/already/);
    expect(() => demo.addPayChoice(1, 'Ali')).toThrow(/paid to an account/);
  });

  it('OKs, sends back and OKs all with a receipt', () => {
    const rows = demo.waitingPayments().rows;
    expect(rows.map((r) => r.entryId)).toEqual([4128, 4131, 4133, 4136]);
    expect(() => demo.okPayment(4136, 9)).toThrow(/changed/);
    demo.okPayment(4136, 1);
    expect(() => demo.okPayment(4136, 1)).toThrow(/not waiting/);
    expect(() => demo.sendBackPayment(4131, 'no')).toThrow(/3 to 300/);
    demo.sendBackPayment(4131, 'Which bike?');
    // 4131 was sent back and 4128 has no receipt: only 4133 is OK'd
    expect(demo.okPaymentsWithReceipts()).toEqual({ posted: 1, failed: [] });
    expect(demo.waitingPayments().rows.map((r) => r.entryId)).toEqual([4128, 4131]);
  });
});

describe('demo: paying a vendor’s bills (Growtize 13-12-2026)', () => {
  it('lists a vendor’s open bills, oldest first', () => {
    expect(demo.vendorBills(14).map((b) => b.code)).toEqual(['BILL-2611', 'BILL-2640', 'BILL-2652']);
  });
  it('refuses an account and a vendor together, or bills without their vendor', () => {
    expect(() => demo.bookPayout(90029, { accountId: 25, supplierId: 14, memo: null, key: 'vb-1' })).toThrow(/not both/);
    expect(() => demo.bookPayout(90029, { billIds: [401], memo: null, key: 'vb-2' })).toThrow(/not both/);
    expect(() => demo.bookPayout(90029, { supplierId: 14, billIds: [411], memo: null, key: 'vb-3' })).toThrow(/own open bills/);
  });
});
