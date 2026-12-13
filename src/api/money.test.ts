import { api } from './client';
import * as m from './money';

jest.mock('@/config', () => ({ API_BASE: 'https://portal.growtize.com/api/v2', DEMO: false }));
jest.mock('./client', () => ({ api: { get: jest.fn(async () => ({})), post: jest.fn(async () => ({})), put: jest.fn(async () => ({})), del: jest.fn(async () => undefined) } }));

const get = api.get as jest.Mock;
const post = api.post as jest.Mock;
const put = api.put as jest.Mock;
const K = 'k-12345678';

describe('Money calls to Growtize (§8, /owner/money)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads from the §8 routes with their queries', async () => {
    await m.getCash('2026-12-09');
    await m.getOwnerLoans();
    await m.getExpenses('2026-12', 'shared');
    await m.getExpenses('2026-12', null);
    await m.getAdvances();
    await m.getMoneyTodo();
    await m.getIssues('staff');
    await m.getIssue(7);
    await m.getMonth('2026-11');
    await m.getDues('receive');
    await m.getCashCount(3);
    expect(get.mock.calls.map((c) => [c[0], c[1]?.query])).toEqual([
      ['/owner/money/cash', { date: '2026-12-09' }],
      ['/owner/money/loans', undefined],
      ['/owner/money/expenses', { month: '2026-12', store: 'shared' }],
      ['/owner/money/expenses', { month: '2026-12', store: undefined }],
      ['/owner/money/advances', undefined],
      ['/owner/money/todo', undefined],
      ['/owner/money/issues', { filter: 'staff' }],
      ['/owner/money/issues/7', undefined],
      ['/owner/money/months/2026-11', undefined],
      ['/owner/money/dues', { direction: 'receive' }],
      ['/owner/money/cash-count', { account: 3 }],
    ]);
  });

  it('posts exactly the strict bodies (unknown keys are refused with 422)', async () => {
    await m.recordLoan({ lenderAccountId: 11, kind: 'lent', amount: '25000.00', date: '2026-12-02', otherAccountId: 1, note: 'My deposit', issue: { id: 7, version: 3 }, key: K });
    await m.recordExpense({ amount: '3500.00', headId: 26, paidFromAccountId: null, ownerLenderAccountId: 11, storeId: null, date: '2026-12-09', note: 'Fuel', key: K });
    await m.payAdvance({ accountId: 31, amount: '5000.00', fromAccountId: 3, date: '2026-12-09', reason: 'Family need', key: K });
    await m.answerIssue(7, 'My money', 3);
    await m.askAboutIssue(7, 'Kamran', 'What is it?', 4);
    await m.dismissIssue(7, 'Bank error', 5);
    await m.closeMonth('2026-11', 2, null);
    await m.reopenMonth('2026-11', 3, 'A late bill');
    await m.payDue(72, { amount: '110000.00', accountId: 1, date: '2026-12-10', note: '', version: 1, key: K });
    await m.saveCashCount({ accountId: 3, countedOn: '2026-12-09', counted: '180000.00', note: null });
    expect(post.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ['/owner/money/loans', { lenderAccountId: 11, kind: 'lent', amount: '25000.00', date: '2026-12-02', otherAccountId: 1, note: 'My deposit', issue: { id: 7, version: 3 }, key: K }],
      ['/owner/money/expenses', { amount: '3500.00', headId: 26, paidFromAccountId: null, ownerLenderAccountId: 11, storeId: null, date: '2026-12-09', note: 'Fuel', key: K }],
      ['/owner/money/advances', { accountId: 31, amount: '5000.00', fromAccountId: 3, date: '2026-12-09', reason: 'Family need', key: K }],
      ['/owner/money/issues/7/answer', { answer: 'My money', version: 3 }],
      ['/owner/money/issues/7/ask', { askedOf: 'Kamran', question: 'What is it?', version: 4 }],
      ['/owner/money/issues/7/dismiss', { note: 'Bank error', version: 5 }],
      ['/owner/money/months/2026-11/close', { version: 2, reason: null }],
      ['/owner/money/months/2026-11/reopen', { version: 3, reason: 'A late bill' }],
      ['/owner/money/dues/72/pay', { amount: '110000.00', accountId: 1, date: '2026-12-10', note: '', version: 1, key: K }],
      ['/owner/money/cash-count', { accountId: 3, countedOn: '2026-12-09', counted: '180000.00', note: null }],
    ]);
  });

  it('sends an expense with a receipt as multipart: data (the JSON) and receipt (the file)', async () => {
    const body = { amount: '3500.00', headId: 26, paidFromAccountId: 3, ownerLenderAccountId: null, storeId: 1, date: '2026-12-09', note: 'Fuel', key: K };
    const file = { uri: 'file:///r.jpg', name: 'receipt.jpg', type: 'image/jpeg' };
    const append = jest.spyOn(FormData.prototype, 'append');
    await m.recordExpense(body, file);
    const [path, sent] = post.mock.calls[0];
    expect(path).toBe('/owner/money/expenses');
    expect(sent).toBeInstanceOf(FormData);
    expect(append.mock.calls.map((c) => c[0])).toEqual(['data', 'receipt']);
    expect(JSON.parse(append.mock.calls[0]![1] as unknown as string)).toEqual(body);
    expect(append.mock.calls[1]![1]).toEqual(file);
    append.mockRestore();
  });

  it('puts a salary that changes no books', async () => {
    await m.setSalary(35, '30000.00');
    expect(put.mock.calls[0].slice(0, 2)).toEqual(['/owner/money/advances/35/salary', { salary: '30000.00' }]);
  });

  it('knows a supplier bill by its negative id (paid in the portal)', () => {
    expect(m.isSupplierBill({ id: -12 } as m.Due)).toBe(true);
    expect(m.isSupplierBill({ id: 72 } as m.Due)).toBe(false);
  });
});

describe('Send money and money out of the wallet (§8.10)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads the beneficiaries, the fee, a payment and the payments-out log', async () => {
    await m.getBeneficiaries();
    await m.getSendFee(302, '15000.00');
    await m.getSendPayment(5001);
    await m.getPaymentsOut(2);
    expect(get.mock.calls.map((c) => [c[0], c[1]?.query])).toEqual([
      ['/owner/money/send/beneficiaries', undefined],
      ['/owner/money/send/fee', { beneficiaryId: 302, amount: '15000.00' }],
      ['/owner/money/send/5001', undefined],
      ['/owner/money/payments-out', { page: 2 }],
    ]);
  });

  it('sends with a key, confirms with the code alone, and books a payout by its Statement id', async () => {
    await m.sendMoney({ beneficiaryId: 302, amount: '15000.00', accountId: 31, memo: 'Spices', pin: '583920', key: K });
    await m.confirmSend(5001, '123456');
    await m.bookPayout(90037, { accountId: 25, memo: null, key: K });
    expect(post.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ['/owner/money/send', { beneficiaryId: 302, amount: '15000.00', accountId: 31, memo: 'Spices', pin: '583920', key: K }],
      ['/owner/money/send/5001/confirm', { code: '123456' }],
      ['/owner/money/payments-out/90037/book', { accountId: 25, memo: null, key: K }],
    ]);
    // every transfer and every confirm asks for the fingerprint again (owner, 10-12-2026); booking does not move money
    expect(post.mock.calls.map((c) => c[2]?.freshFingerprint)).toEqual([true, true, undefined]);
  });

  it('takes a texted code of 4 to 8 digits only', () => {
    expect(m.isSendCode('1234')).toBe(true);
    expect(m.isSendCode(' 12345678 ')).toBe(true);
    expect(m.isSendCode('123')).toBe(false);
    expect(m.isSendCode('123456789')).toBe(false);
    expect(m.isSendCode('12a4')).toBe(false);
  });
});

describe('The transfer PIN (§8.10, growtize-node #193)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads the PIN state and sets it with a fresh fingerprint; a send carries the PIN', async () => {
    await m.getSendPin();
    await m.setSendPin({ pin: '583920', password: 'secret' });
    await m.sendMoney({ beneficiaryId: 302, amount: '1.00', accountId: 31, memo: '', pin: '583920', key: K });
    expect(get.mock.calls[0][0]).toBe('/owner/money/send/pin');
    expect(post.mock.calls.map((c) => [c[0], c[1], c[2]?.freshFingerprint])).toEqual([
      ['/owner/money/send/pin', { pin: '583920', password: 'secret' }, true],
      ['/owner/money/send', { beneficiaryId: 302, amount: '1.00', accountId: 31, memo: '', pin: '583920', key: K }, true],
    ]);
  });

  it('says what is wrong with a PIN before it costs a try', () => {
    expect(m.pinProblem('58392')).toBe('The transfer PIN is 6 digits.');
    expect(m.pinProblem('58392a')).toBe('The transfer PIN is 6 digits.');
    expect(m.pinProblem('777777')).toMatch(/not all one digit/);
    expect(m.pinProblem('123456')).toMatch(/run/);
    expect(m.pinProblem('987654')).toMatch(/run/);
    expect(m.pinProblem('583920')).toBeNull();
  });
});

describe('pressPinKey: the in-app PIN keypad (no phone keyboard, autofill or password manager sees the PIN)', () => {
  it('adds digits up to 6, deletes the last one and ignores anything else', () => {
    expect(m.pressPinKey('', '5')).toBe('5');
    expect(m.pressPinKey('5839', '2')).toBe('58392');
    expect(m.pressPinKey('583920', '7')).toBe('583920');
    expect(m.pressPinKey('583', 'del')).toBe('58');
    expect(m.pressPinKey('', 'del')).toBe('');
    expect(m.pressPinKey('58', 'x')).toBe('58');
  });
});

describe('I paid something and Payments to OK (§8.11, /money/pay)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads the form and the waiting payments from /money/pay, not /owner/money', async () => {
    await m.getPayForm();
    await m.getWaitingPayments();
    expect(get.mock.calls.map((c) => c[0])).toEqual(['/money/pay', '/money/pay/waiting']);
  });

  it('posts exactly the §8.11 bodies, with a key on the payment', async () => {
    const pay = { categoryId: 11, accountId: 312, paidFromAccountId: 3, storeId: null, amount: '3800.00', date: '2026-12-10', note: '', key: K };
    await m.addPayChoice(11, 'Nayatel');
    await m.recordPayment(pay);
    await m.okPayment(4131, 1);
    await m.sendBackPayment(4131, 'Add the bill');
    await m.okPaymentsWithReceipts();
    expect(post.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ['/money/pay/choices', { categoryId: 11, name: 'Nayatel' }],
      ['/money/pay', pay],
      ['/money/pay/waiting/4131/ok', { version: 1 }],
      ['/money/pay/waiting/4131/send-back', { note: 'Add the bill' }],
      ['/money/pay/waiting/ok-with-receipts', undefined],
    ]);
    // the 15-minute fingerprint (as expenses): the client asks on 403, not before every call
    expect(post.mock.calls.map((c) => c[2]?.freshFingerprint)).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });

  it('sends a payment with a receipt as multipart', async () => {
    const pay = { categoryId: null, accountId: 320, paidFromAccountId: 1, storeId: 2, amount: '500.00', date: '2026-12-10', note: 'Bank fee', key: K };
    const file = { uri: 'file:///r.jpg', name: 'receipt.jpg', type: 'image/jpeg' };
    const append = jest.spyOn(FormData.prototype, 'append');
    await m.recordPayment(pay, file);
    expect(post.mock.calls[0][0]).toBe('/money/pay');
    expect(post.mock.calls[0][1]).toBeInstanceOf(FormData);
    expect(append.mock.calls.map((c) => c[0])).toEqual(['data', 'receipt']);
    expect(JSON.parse(append.mock.calls[0]![1] as unknown as string)).toEqual(pay);
    append.mockRestore();
  });

  it('shows the part of an account name after its category', () => {
    expect(m.choiceName('Internet – StormFiber')).toBe('StormFiber');
    expect(m.choiceName('Electricity')).toBe('Electricity');
  });
});

describe('payTarget: which account a payment goes to (meters, growtize-node 545)', () => {
  const cat = (c: Partial<m.PayCategory>): m.PayCategory => ({ id: 7, label: 'Electricity', kind: 'expense', noun: 'meter', accounts: [{ id: 50, name: 'Electricity', usual: null }], ...c });
  it('a category with meters goes to the chosen meter’s account and names the meter', () => {
    const c = cat({ refs: [{ id: 3, accountId: 50, label: 'Shop meter', description: 'Ref 0412', usual: '8200.00' }, { id: 4, accountId: 51, label: 'Godown meter', description: null, usual: null }] });
    expect(m.payTarget(c, 0, 4)).toEqual({ accountId: 51, refId: 4 });
  });
  it('with meters and none chosen there is no account yet', () => {
    const c = cat({ refs: [{ id: 3, accountId: 50, label: 'Shop meter', description: null, usual: null }] });
    expect(m.payTarget(c, 50, 0)).toEqual({ accountId: 0, refId: null });
  });
  it('one account and no meters: that account', () => {
    expect(m.payTarget(cat({}), 0, 0)).toEqual({ accountId: 50, refId: null });
  });
  it('several accounts: the picked one', () => {
    expect(m.payTarget(cat({ accounts: [{ id: 50, name: 'A', usual: null }, { id: 52, name: 'B', usual: null }] }), 52, 0)).toEqual({ accountId: 52, refId: null });
  });
  it('the meter is sent with the payment', async () => {
    await m.recordPayment({ categoryId: 7, accountId: 51, refId: 4, paidFromAccountId: 1, storeId: null, amount: '100.00', date: '2026-12-13', note: '', key: K });
    expect(post.mock.calls.at(-1)![1]).toMatchObject({ refId: 4, accountId: 51 });
  });
});

describe('Paying a vendor’s bills from the wallet (§8.10, 13-12-2026)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads a vendor’s open bills', async () => {
    await m.getVendorBills(14);
    expect(get.mock.calls[0]![0]).toBe('/owner/money/send/vendors/14/bills');
  });

  it('says what a payment pays: an account, or a vendor with the bills ticked (none: their oldest first)', () => {
    expect(m.payForTarget({ kind: 'account', accountId: 25 })).toEqual({ accountId: 25 });
    expect(m.payForTarget({ kind: 'vendor', supplierId: 14, billIds: [] })).toEqual({ supplierId: 14 });
    expect(m.payForTarget({ kind: 'vendor', supplierId: 14, billIds: [301, 302] })).toEqual({ supplierId: 14, billIds: [301, 302] });
  });

  it('is not ready until the account or vendor is picked', () => {
    expect(m.payForTarget({ kind: 'account', accountId: null })).toBeNull();
    expect(m.payForTarget({ kind: 'vendor', supplierId: null, billIds: [] })).toBeNull();
  });

  it('sends the vendor and bills, never with an account', async () => {
    await m.sendMoney({ beneficiaryId: 3, amount: '5000.00', accountId: null, supplierId: 14, billIds: [301], memo: '', pin: '482915', key: K });
    expect(post.mock.calls.at(-1)![1]).toMatchObject({ accountId: null, supplierId: 14, billIds: [301] });
    await m.bookPayout(90037, { supplierId: 14, memo: null, key: K });
    expect(post.mock.calls.at(-1)![1]).toEqual({ supplierId: 14, memo: null, key: K });
  });
});
