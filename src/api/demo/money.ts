import { ApiError } from '../client';
import type {
  AdvanceEntry,
  Advances,
  CashCount,
  CashCountEntry,
  CashPosition,
  Due,
  Dues,
  Expense,
  Expenses,
  IssueDetail,
  IssueList,
  IssueRow,
  IssueTab,
  LoanEntry,
  MoneyAccount,
  MoneyTodo,
  MonthClose,
  OwnerLoans,
  PayAdvanceBody,
  PayDueBody,
  RecordExpenseBody,
  RecordLoanBody,
} from '../money';

/**
 * Sample data from the design canvas (Cash position, Owner loans, Expenses, Salary advances, Money to-do, Money issues,
 * Close the month, Due to pay / to receive, Count the cash). Not real figures. What the owner records in demo mode
 * changes these figures until the app restarts, so the screens can be tried end to end.
 */

const money = (n: number) => n.toFixed(2);
const num = (s: string) => Number(s);
const rsText = (n: number) => `Rs ${Math.round(n).toLocaleString('en-US')}`;
const dm = (ymd: string) => `${ymd.slice(8, 10)}-${ymd.slice(5, 7)}`;
let nextId = 1000;

/* ------------------------------------------------------------------ accounts */

type Acc = MoneyAccount & { opened: number; in: number; out: number; sub?: string };
const accs: Acc[] = [
  { id: 1, name: 'HBL', kind: 'bank', balance: money(1_840_000), opened: 1_792_000, in: 86_500, out: 38_500 },
  { id: 2, name: 'Easypaisa', kind: 'wallet', balance: money(290_000), opened: 281_200, in: 12_800, out: 4_000 },
  { id: 3, name: 'Cash in hand', kind: 'cash', balance: money(180_000), opened: 194_600, in: 0, out: 14_600, sub: 'counted 08-12 · matches the books' },
];
const acc = (id: number) => {
  const a = accs.find((x) => x.id === id);
  if (!a) throw new ApiError(422, 'VALIDATION', 'Choose an account.');
  return a;
};
function move(id: number, amount: number) {
  const a = acc(id);
  a.balance = money(num(a.balance) + amount);
  if (amount >= 0) a.in += amount;
  else a.out -= amount;
}
const cashAndBank = () => accs.reduce((t, a) => t + num(a.balance), 0);

export const accounts = (): MoneyAccount[] => accs.map(({ id, name, kind, balance }) => ({ id, name, kind, balance }));

/* ------------------------------------------------------------------ owner loans */

const owners = [
  { id: 1, name: 'Kamran', owed: 2_450_000, lent: 600_000, repaid: 150_000 },
  { id: 2, name: 'Ayesha', owed: 800_000, lent: 200_000, repaid: 0 },
];
const loanLog: LoanEntry[] = [
  { id: 5, ownerId: 1, owner: 'Kamran', kind: 'lent', on: '2026-12-05', where: 'into HBL', note: 'supplier payment cover', issue: null, amount: money(250_000) },
  { id: 4, ownerId: 1, owner: 'Kamran', kind: 'repaid', on: '2026-11-28', where: 'from HBL', note: null, issue: null, amount: money(150_000) },
  { id: 3, ownerId: 2, owner: 'Ayesha', kind: 'lent', on: '2026-11-20', where: 'into Cash in hand', note: null, issue: null, amount: money(200_000) },
  { id: 2, ownerId: 1, owner: 'Kamran', kind: 'lent', on: '2026-11-14', where: 'paid directly', note: null, issue: 'O3', amount: money(35_000) },
  { id: 1, ownerId: 1, owner: 'Kamran', kind: 'lent', on: '2026-11-02', where: 'into Easypaisa', note: null, issue: null, amount: money(315_000) },
];

export const ownerLoans = (): OwnerLoans => ({
  total: money(owners.reduce((t, o) => t + o.owed, 0)),
  taxYearFrom: '2026-07-01',
  owners: owners.map((o) => ({ id: o.id, name: o.name, owed: money(o.owed), lentThisYear: money(o.lent), repaidThisYear: money(o.repaid) })),
  recent: loanLog.slice(0, 8),
});

function addLoan(ownerId: number, kind: 'lent' | 'repaid', amount: number, on: string, where: string, note: string | null): LoanEntry {
  const o = owners.find((x) => x.id === ownerId);
  if (!o) throw new ApiError(422, 'VALIDATION', 'Choose who lent it.');
  if (kind === 'repaid' && amount > o.owed) throw new ApiError(422, 'VALIDATION', `The business owes ${o.name} only ${rsText(o.owed)}.`);
  o.owed += kind === 'lent' ? amount : -amount;
  if (kind === 'lent') o.lent += amount;
  else o.repaid += amount;
  const e: LoanEntry = { id: nextId++, ownerId, owner: o.name, kind, on, where, note: note || null, issue: null, amount: money(amount) };
  loanLog.unshift(e);
  return e;
}

export function recordLoan(b: RecordLoanBody): LoanEntry {
  const amount = num(b.amount);
  if (!(amount > 0)) throw new ApiError(422, 'VALIDATION', 'Enter the amount.');
  let where: string;
  if (b.accountId === null) {
    if (b.kind !== 'lent' || !b.bill) throw new ApiError(422, 'VALIDATION', 'Choose where the money went.');
    where = `paid ${b.bill} directly`;
    addExpenseRow(b.bill, amount, b.on, 'Shared', `${owners.find((o) => o.id === b.ownerId)?.name ?? 'Owner'}'s own money`, b.note || b.bill, false);
  } else {
    const a = acc(b.accountId);
    if (b.kind === 'repaid' && num(a.balance) < amount) throw new ApiError(422, 'VALIDATION', `${a.name} has only ${rsText(num(a.balance))}.`);
    move(a.id, b.kind === 'lent' ? amount : -amount);
    where = `${b.kind === 'lent' ? 'into' : 'from'} ${a.name}`;
  }
  const e = addLoan(b.ownerId, b.kind, amount, b.on, where, b.note.trim());
  if (b.issue) closeIssue(b.issue, `Recorded as ${e.owner}'s loan ${where}`);
  return e;
}

/* ------------------------------------------------------------------ expenses */

const heads: [string, number][] = [
  ['Salaries', 280_000],
  ['Rent', 120_000],
  ['Courier charges', 96_400],
  ['Utilities', 58_200],
  ['Packing material', 41_700],
  ['Fuel and travel', 23_500],
  ['Other', 23_000],
];
const expenseLog: (Expense & { storeId: number | null })[] = [
  { id: 5, what: 'Electricity, November', on: '2026-12-09', store: 'Pansari', storeId: 1, from: 'Cash in hand', amount: money(14_600), receipt: true },
  { id: 4, what: 'Fuel for the rider bike', on: '2026-12-08', store: 'Shared', storeId: null, from: 'Cash in hand', amount: money(3_500), receipt: false },
  { id: 3, what: 'Office rent, December', on: '2026-12-07', store: 'Shared', storeId: null, from: 'HBL', amount: money(120_000), receipt: true },
  { id: 2, what: 'Packing tape, 40 rolls', on: '2026-12-06', store: 'Pansari', storeId: 1, from: 'Easypaisa', amount: money(6_200), receipt: true },
  { id: 1, what: 'Internet, December', on: '2026-12-05', store: 'Shared', storeId: null, from: 'HBL', amount: money(4_999), receipt: false },
];
/** each store's share of the month's spending, for the store chips */
const storeShare: Record<number, number> = { 1: 0.71, 2: 0.18, 3: 0.11 };
const STORE: Record<number, string> = { 1: 'Pansari', 2: 'Organic Kitchen', 3: 'Aansa' };

export function expenses(store: number | null): Expenses {
  const f = store ? (storeShare[store] ?? 1) : 1;
  const hs = heads.map(([name, amount]) => ({ name, amount: money(Math.round(amount * f)) })).sort((a, b) => num(b.amount) - num(a.amount));
  return {
    month: '2026-12',
    total: money(hs.reduce((t, h) => t + num(h.amount), 0)),
    vsLastMonthPct: 7,
    heads: hs,
    recent: expenseLog.filter((e) => !store || e.storeId === store).slice(0, 8).map(({ storeId: _s, ...e }) => e),
  };
}

function addExpenseRow(head: string, amount: number, on: string, store: string, from: string, what: string, receipt: boolean): Expense {
  const h = heads.find(([n]) => n === head) ?? heads.find(([n]) => n === 'Other')!;
  h[1] += amount;
  const storeId = Number(Object.keys(STORE).find((k) => STORE[Number(k)] === store)) || null;
  const e = { id: nextId++, what, on, store, storeId, from, amount: money(amount), receipt };
  expenseLog.unshift(e);
  const { storeId: _s, ...row } = e;
  return row;
}

export function recordExpense(b: RecordExpenseBody): Expense {
  const amount = num(b.amount);
  if (!(amount > 0)) throw new ApiError(422, 'VALIDATION', 'Enter the amount.');
  const store = b.storeId ? (STORE[b.storeId] ?? 'Shared') : 'Shared';
  const what = b.note.trim() || b.head;
  if ('accountId' in b.from) {
    const a = acc(b.from.accountId);
    if (num(a.balance) < amount) throw new ApiError(422, 'VALIDATION', `${a.name} has only ${rsText(num(a.balance))}.`);
    move(a.id, -amount);
    return addExpenseRow(b.head, amount, b.on, store, a.name, what, b.receipt);
  }
  const o = owners.find((x) => x.id === (b.from as { ownerId: number }).ownerId);
  if (!o) throw new ApiError(422, 'VALIDATION', 'Choose whose money paid it.');
  addLoan(o.id, 'lent', amount, b.on, `paid ${b.head} directly`, what);
  return addExpenseRow(b.head, amount, b.on, store, `${o.name}'s own money`, what, b.receipt);
}

/* ------------------------------------------------------------------ salary advances */

const PAY_DAY = '2026-12-10';
const staff = [
  { id: 1, name: 'Imran', salary: 40_000, owed: 15_000, last: '2026-12-03' as string | null },
  { id: 2, name: 'Sawaira', salary: 32_000, owed: 12_000, last: '2026-12-01' as string | null },
  { id: 3, name: 'Bilal', salary: 28_000, owed: 14_000, last: '2026-12-06' as string | null },
  { id: 4, name: 'Nadia', salary: 26_000, owed: 5_000, last: '2026-11-25' as string | null },
  { id: 5, name: 'Asif', salary: 30_000, owed: 0, last: null as string | null },
];
const advanceLog: AdvanceEntry[] = [
  { id: 4, staffId: 3, name: 'Bilal', on: '2026-12-06', from: 'Cash in hand', reason: 'family need', amount: money(8_000) },
  { id: 3, staffId: 1, name: 'Imran', on: '2026-12-03', from: 'Easypaisa', reason: null, amount: money(10_000) },
  { id: 2, staffId: 2, name: 'Sawaira', on: '2026-12-01', from: 'HBL', reason: 'medical', amount: money(12_000) },
  { id: 1, staffId: 3, name: 'Bilal', on: '2026-11-28', from: 'Cash in hand', reason: null, amount: money(6_000) },
];

export const advances = (): Advances => ({
  total: money(staff.reduce((t, s) => t + s.owed, 0)),
  payDay: PAY_DAY,
  month: 'December',
  staff: staff.map((s) => ({ id: s.id, name: s.name, salary: money(s.salary), owed: money(s.owed), last: s.last })),
  recent: advanceLog.slice(0, 8),
});

export function payAdvance(b: PayAdvanceBody): AdvanceEntry {
  const amount = num(b.amount);
  if (!(amount > 0)) throw new ApiError(422, 'VALIDATION', 'Enter the amount.');
  const s = staff.find((x) => x.id === b.staffId);
  if (!s) throw new ApiError(422, 'VALIDATION', 'Choose who.');
  const a = acc(b.accountId);
  if (num(a.balance) < amount) throw new ApiError(422, 'VALIDATION', `${a.name} has only ${rsText(num(a.balance))}.`);
  move(a.id, -amount);
  s.owed += amount;
  s.last = b.on;
  const salaries = dues_.find((d) => d.kind === 'salaries');
  if (salaries) salaries.amount = money(Math.max(0, num(salaries.amount) - amount));
  const e: AdvanceEntry = { id: nextId++, staffId: s.id, name: s.name, on: b.on, from: a.name, reason: b.reason.trim() || null, amount: money(amount) };
  advanceLog.unshift(e);
  return e;
}

/* ------------------------------------------------------------------ money issues */

type DemoIssue = IssueRow & { done?: boolean; raised: string; text?: string; history?: IssueDetail['history']; fix?: IssueDetail['ownerLoanFix']; answer?: string | null };
const issueList: DemoIssue[] = [
  {
    code: 'B7', tab: 'you', title: 'HBL credit with no voucher', amount: money(25_000), state: 'open', sub: 'From the HBL statement · 02-12 · for you', raised: '2026-12-03',
    text: 'HBL shows Rs 25,000 coming in on 02-12-2026 (“IBFT M ABBAS”) with nothing in the books for it.',
    history: [
      { tone: 'info', text: 'Asked Sawaira: “Was this a customer transfer?”', on: '2026-12-04' },
      { tone: 'warn', text: 'Sawaira: “No order matches it. It may be an owner’s own deposit.”', on: '2026-12-05' },
      { tone: 'bad', text: 'Moved to you', on: '2026-12-05' },
    ],
    fix: { amount: money(25_000), accountId: 1, account: 'HBL', on: '2026-12-02' },
  },
  { code: 'A1', tab: 'you', title: 'Alfalah statement not given yet', amount: null, state: 'open', sub: 'Bank check · the account cannot be matched without it · for you', raised: '2026-12-01' },
  { code: 'W2', tab: 'you', title: 'LogiPay wallet shows more than the books', amount: money(2_200), state: 'ready', sub: 'Wallet check · a correcting voucher is ready in the portal', raised: '2026-12-08' },
  { code: 'B8', tab: 'you', title: 'HBL debit with no voucher', amount: money(12_500), state: 'open', sub: 'From the HBL statement · 04-12 · for you', raised: '2026-12-05' },
  { code: 'E5', tab: 'you', title: 'Easypaisa transfer to an unknown number', amount: money(8_000), state: 'open', sub: 'From the Easypaisa statement · 05-12 · for you', raised: '2026-12-06' },
  { code: 'O3', tab: 'you', title: 'Owner loan entry with no note', amount: money(35_000), state: 'open', sub: 'Owner loans · 14-11 · say what it was for', raised: '2026-11-15' },
  { code: 'D4', tab: 'you', title: 'Glass Jars Co bill posted twice', amount: money(142_500), state: 'ready', sub: 'Dues check · a reversing voucher is ready in the portal', raised: '2026-12-06' },
  { code: 'L2', tab: 'you', title: 'Leopards paid more than the orders on cheque 77821', amount: money(300), state: 'open', sub: 'Courier check · 1 order · for you', raised: '2026-12-07' },
  { code: 'T1', tab: 'you', title: 'Withholding tax on the LogiPay wallet not booked', amount: money(9_300), state: 'ready', sub: 'Wallet check · a correcting voucher is ready in the portal', raised: '2026-12-08' },
  { code: 'E3', tab: 'staff', title: 'Easypaisa differs from its statement', amount: money(1_600), state: 'waiting', sub: 'Asked Sawaira 6 days ago: “Which order was this refund for?”', raised: '2026-12-02' },
  { code: 'C5', tab: 'staff', title: 'Cash in hand short on the 01-12 count', amount: money(300), state: 'waiting', sub: 'Asked Imran 8 days ago', raised: '2026-12-01' },
  { code: 'S14', tab: 'sonic', title: 'Sonic deducted more than usual on cheque 004417', amount: money(640), state: 'waiting', sub: 'Asked Sonic 3 days ago · 2 orders', raised: '2026-12-06' },
  { code: 'H9', tab: 'statement', title: 'HBL September statement page missing', amount: null, state: 'waiting', sub: 'Waiting on the bank statement', raised: '2026-10-05' },
];
/** the issues behind the tabs' counts that the sample does not list one by one */
const unlisted: Record<IssueTab, number> = { you: 0, staff: 10, sonic: 5, statement: 3 };

export function issues(): IssueList {
  const rows = issueList.filter((i) => !i.done);
  const c = (t: IssueTab) => rows.filter((r) => r.tab === t).length + unlisted[t];
  const counts = { you: c('you'), staff: c('staff'), sonic: c('sonic'), statement: c('statement'), all: 0 };
  counts.all = counts.you + counts.staff + counts.sonic + counts.statement;
  return { counts, rows: rows.map(({ code, tab, title, amount, state, sub }) => ({ code, tab, title, amount, state, sub })) };
}

const ASKABLE = ['Sawaira', 'Imran', 'Bilal', 'Sonic'];

export function issue(code: string): IssueDetail {
  const i = issueList.find((x) => x.code === code);
  if (!i) throw new ApiError(404, 'NOT_FOUND', 'There is no such money issue.');
  const { done: _d, raised, text, history, fix, answer, ...row } = i;
  return {
    ...row,
    raised,
    month: i.code === 'O3' ? '2026-11' : '2026-12',
    text: text ?? `${i.sub.replace(/ · for you$/, '')}.`,
    history: history ?? [],
    ownerLoanFix: i.done ? null : (fix ?? null),
    askable: ASKABLE,
    answer: answer ?? null,
  };
}

function closeIssue(code: string, why: string) {
  const i = issueList.find((x) => x.code === code);
  if (!i) return;
  i.done = true;
  i.history = [...(i.history ?? []), { tone: 'ok', text: why, on: new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10) }];
  if (code === 'O3') closeChecks();
}

const today = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);

export function answerIssue(code: string, text: string): IssueDetail {
  const i = issueList.find((x) => x.code === code);
  if (!i) throw new ApiError(404, 'NOT_FOUND', 'There is no such money issue.');
  if (text.trim().length < 3) throw new ApiError(422, 'VALIDATION', 'Write at least 3 characters.');
  i.answer = text.trim();
  i.history = [...(i.history ?? []), { tone: 'info', text: `You: “${text.trim()}”`, on: today() }];
  return issue(code);
}

export function askAboutIssue(code: string, who: string, text: string): IssueDetail {
  const i = issueList.find((x) => x.code === code);
  if (!i) throw new ApiError(404, 'NOT_FOUND', 'There is no such money issue.');
  i.history = [...(i.history ?? []), { tone: 'info', text: `Asked ${who}${text.trim() ? `: “${text.trim()}”` : ''}`, on: today() }];
  i.state = 'waiting';
  i.tab = who === 'Sonic' ? 'sonic' : 'staff';
  i.sub = `Asked ${who} today`;
  return issue(code);
}

export function dismissIssue(code: string, note: string): IssueDetail {
  if (note.trim().length < 3) throw new ApiError(422, 'VALIDATION', 'Say why it is not an issue (3 characters or more).');
  closeIssue(code, `Not an issue: ${note.trim()}`);
  return issue(code);
}

/* ------------------------------------------------------------------ closing a month */

const close: MonthClose = {
  month: '2026-11',
  label: 'November 2026',
  closed: false,
  checks: [
    { label: 'October 2026 is closed', sub: 'closed 10-11 by you', state: 'ok' },
    { label: 'Bank Alfalah November statement not in', sub: 'Issue A1 · HBL, Easypaisa and LogiPay are in up to 30-11', state: 'stop' },
    { label: 'No draft vouchers dated in November', sub: 'all posted', state: 'ok' },
    { label: '1 courier payment not confirmed', sub: 'Leopards Rs 132,450, due 30-11 · 13 of 14 received', state: 'warn' },
    { label: '1 November money issue still to do', sub: 'O3: you can close over it', state: 'warn' },
  ],
};
function closeChecks() {
  const c = close.checks[4];
  if (c) Object.assign(c, { label: 'No November money issues left', sub: 'all done', state: 'ok' });
}

export const monthClose = (): MonthClose => structuredClone(close);

export function closeMonth(month: string, reason: string): MonthClose {
  if (month !== close.month) throw new ApiError(404, 'NOT_FOUND', 'That month is not waiting to close.');
  if (close.checks.some((c) => c.state === 'stop')) throw new ApiError(409, 'MONTH_BLOCKED', 'November cannot close until the Bank Alfalah statement is in and matched.');
  if (reason.trim().length < 5) throw new ApiError(422, 'VALIDATION', 'Give a reason of at least 5 characters.');
  close.closed = true;
  return monthClose();
}

/* ------------------------------------------------------------------ dues */

const dues_: Due[] = [
  { id: 2287, name: 'Glass Jars Co', ref: 'B-2287', sub: 'may be posted twice (issue D4): check before paying', due: '2026-12-05', amount: money(142_500), group: 'overdue', kind: 'bill', duplicateIssue: 'D4' },
  { id: 9001, name: 'Staff salaries, December (part)', ref: null, sub: 'Rs 46,000 advances taken off', due: '2026-12-10', amount: money(110_000), group: 'week', kind: 'salaries', duplicateIssue: null },
  { id: 2291, name: 'Hamdard Herbal', ref: 'B-2291', sub: 'supplier', due: '2026-12-11', amount: money(186_000), group: 'week', kind: 'bill', duplicateIssue: null },
  { id: 9002, name: 'Office rent, January', ref: null, sub: 'recurring bill', due: '2026-12-15', amount: money(120_000), group: 'next', kind: 'recurring', duplicateIssue: null },
  { id: 9003, name: 'K-Electric', ref: null, sub: 'recurring bill', due: '2026-12-17', amount: money(18_000), group: 'next', kind: 'recurring', duplicateIssue: null },
];

const dueThisWeek = () => dues_.filter((d) => d.group !== 'next').reduce((t, d) => t + num(d.amount), 0);

export function dues(): Dues {
  const salaries = dues_.find((d) => d.kind === 'salaries');
  if (salaries) salaries.sub = `${rsText(staff.reduce((t, s) => t + s.owed, 0))} advances taken off`;
  return {
    dueThisWeek: money(dueThisWeek()),
    overdue: dues_.filter((d) => d.group === 'overdue').length,
    duplicates: dues_.filter((d) => d.duplicateIssue && !issueList.find((i) => i.code === d.duplicateIssue)?.done).length,
    cashAndBank: money(cashAndBank()),
    toPay: dues_.map((d) => ({ ...d })),
    toReceive: [
      { id: 1, name: 'Leopards · 16–30 Nov parcels', sub: 'was due 30-11 · courier payment', amount: money(132_450), group: 'overdue', courierPaymentId: 40 },
      { id: 2, name: 'Sonic · 16–30 Nov parcels', sub: 'was due 01-12 · courier payment', amount: money(486_200), group: 'overdue', courierPaymentId: 41 },
      { id: 3, name: 'Sonic LogiPay wallet', sub: 'pay out to HBL · read 15:05', amount: money(480_400), group: 'ready', courierPaymentId: null },
    ],
    walletReady: money(480_400),
  };
}

export function payDue(id: number, b: PayDueBody): Due | null {
  const i = dues_.findIndex((d) => d.id === id);
  const d = dues_[i];
  if (!d) throw new ApiError(404, 'NOT_FOUND', 'That due is no longer open.');
  if (d.duplicateIssue && !issueList.find((x) => x.code === d.duplicateIssue)?.done) throw new ApiError(409, 'MAY_BE_DUPLICATE', `This bill may be posted twice (issue ${d.duplicateIssue}). Check it before paying.`);
  const amount = num(b.amount);
  if (!(amount > 0)) throw new ApiError(422, 'VALIDATION', 'Enter the amount.');
  if (amount > num(d.amount)) throw new ApiError(422, 'VALIDATION', `Only ${rsText(num(d.amount))} is left to pay.`);
  const a = acc(b.accountId);
  if (num(a.balance) < amount) throw new ApiError(422, 'VALIDATION', `${a.name} has only ${rsText(num(a.balance))}.`);
  move(a.id, -amount);
  d.amount = money(num(d.amount) - amount);
  if (num(d.amount) === 0) {
    dues_.splice(i, 1);
    return null;
  }
  return { ...d };
}

/* ------------------------------------------------------------------ cash count */

const boxes = [
  { id: 3, name: 'Cash in hand', books: 0, lastCounted: { on: '2026-12-08', matched: true } as { on: string; matched: boolean } | null },
  { id: 4, name: 'Rider float', books: 12_000, lastCounted: { on: '2026-12-07', matched: true } as { on: string; matched: boolean } | null },
  { id: 5, name: 'Shop till', books: 25_000, lastCounted: null as { on: string; matched: boolean } | null },
];
const counts: CashCountEntry[] = [
  { id: 2, boxId: 3, on: '2026-12-08', by: 'you', amount: money(194_600), diff: money(0), issue: null },
  { id: 1, boxId: 3, on: '2026-12-01', by: 'Imran', amount: money(151_200), diff: money(-300), issue: 'C5' },
];
const boxBooks = (b: (typeof boxes)[number]) => (b.id === 3 ? num(acc(3).balance) : b.books);

export const cashCount = (): CashCount => ({
  at: new Date().toISOString(),
  boxes: boxes.map((b) => ({ id: b.id, name: b.name, books: money(boxBooks(b)), lastCounted: b.lastCounted })),
  recent: counts.slice(0, 6),
});

export function saveCashCount(boxId: number, counted: string, note: string): CashCountEntry {
  const b = boxes.find((x) => x.id === boxId);
  if (!b) throw new ApiError(404, 'NOT_FOUND', 'No such cash box.');
  const n = num(counted);
  if (!(n >= 0)) throw new ApiError(422, 'VALIDATION', 'Enter what you counted.');
  const diff = n - boxBooks(b);
  let code: string | null = null;
  if (diff) {
    code = `C${issueList.filter((i) => i.code.startsWith('C')).length + 5}`;
    issueList.push({
      code, tab: 'you', title: `${b.name} ${diff < 0 ? 'short' : 'over'} on the ${dm(today())} count`, amount: money(Math.abs(diff)), state: 'open',
      sub: `Cash count · ${dm(today())}${note.trim() ? ` · ${note.trim()}` : ''}`, raised: today(),
    });
  }
  b.lastCounted = { on: today(), matched: !diff };
  const e: CashCountEntry = { id: nextId++, boxId, on: today(), by: 'you', amount: money(n), diff: money(diff), issue: code };
  counts.unshift(e);
  return e;
}

/* ------------------------------------------------------------------ cash position and the to-do */

const WALLET_BOOKS = 478_200;
const WALLET = 480_400;

export function cashPosition(): CashPosition {
  const cb = cashAndBank();
  const w2 = issueList.find((i) => i.code === 'W2');
  return {
    asOf: new Date().toISOString(),
    total: money(cb + WALLET),
    cashAndBank: money(cb),
    accounts: accs.map((a) => ({
      id: a.id,
      name: a.name,
      kind: a.kind,
      balance: a.balance,
      sub: a.kind === 'cash' ? cashLine() : `opened ${rsText(a.opened)}`,
      in: money(a.in),
      out: money(a.out),
    })),
    wallet: {
      name: 'Sonic LogiPay wallet',
      readAt: '2026-12-09T10:05:00Z',
      available: money(WALLET),
      toSettle: { amount: money(612_300), parcels: 281 },
      processing: { amount: money(245_900), parcels: 118 },
      toCome: { amount: money(1_030_000), parcels: 466 },
      books: money(w2?.done ? WALLET : WALLET_BOOKS),
      issue: w2?.done ? null : 'W2',
      lastSevenDays: { settled: money(1_624_000), paidOut: money(1_400_000), paidOutTo: 'HBL', charges: money(41_800), tax: money(9_300) },
    },
    dueThisWeek: money(dueThisWeek()),
    firstShortDay: null,
  };
}

function cashLine(): string {
  const b = boxes[0]!;
  if (!b.lastCounted) return 'not counted yet';
  return `counted ${dm(b.lastCounted.on)} · ${b.lastCounted.matched ? 'matches the books' : 'differs from the books'}`;
}

export function todo(): MoneyTodo {
  const iss = issues();
  const d = dues();
  const thisWeek = d.toPay.filter((x) => x.group !== 'next');
  const cash = boxes[0]!;
  const days = cash.lastCounted ? Math.round((Date.parse(today()) - Date.parse(cash.lastCounted.on)) / 86_400_000) : 99;
  const w2 = issueList.find((i) => i.code === 'W2' && !i.done);
  return {
    count: iss.counts.you + (close.closed ? 0 : 1) + thisWeek.length + (days > 0 ? 1 : 0),
    close: { month: close.month, label: close.label, blocked: close.closed ? null : close.checks.some((c) => c.state === 'stop') ? 'Waiting for the Bank Alfalah statement (A1)' : null },
    issues: iss.counts,
    dues: {
      count: thisWeek.length,
      bills: money(thisWeek.filter((x) => x.kind !== 'salaries').reduce((t, x) => t + num(x.amount), 0)),
      salaries: money(thisWeek.filter((x) => x.kind === 'salaries').reduce((t, x) => t + num(x.amount), 0)),
      total: d.dueThisWeek,
      overdue: d.overdue,
      duplicates: d.duplicates,
    },
    courierPayments: { count: 2, amount: money(618_650), couriers: ['Sonic', 'Leopards'] },
    wallet: w2 ? { diff: money(2_200), issue: 'W2' } : null,
    cash: { books: acc(3).balance, lastCounted: cash.lastCounted?.on ?? null, days },
    month: { netProfit: money(410_000), recordedPct: 72, expenses: expenses(null).total, expensesVsLastPct: 7, owedToOwners: ownerLoans().total },
  };
}
