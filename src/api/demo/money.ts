import { ApiError } from '../client';
import type {
  VendorBill,
  AdvanceLine,
  Beneficiaries,
  BookPayoutBody,
  Payout,
  PaymentsOut,
  SendBody,
  SendFee,
  SendPayment,
  SendPin,
  SetPinBody,
  AdvancePerson,
  Advances,
  Cash,
  CashCount,
  CashCountBody,
  CashCountRow,
  Due,
  DueBucket,
  DueDirection,
  Dues,
  ExpenseItem,
  ExpenseStore,
  Expenses,
  IdName,
  IssueCounts,
  IssueFilter,
  IssueList,
  IssuePage,
  IssueRow,
  LoanLine,
  MonthCheck,
  MoneyTodo,
  OwnerLoans,
  PayAdvanceAnswer,
  PayAdvanceBody,
  PayAnswer,
  PayBody,
  PayCategory,
  PayDueBody,
  PayForm,
  WaitingPayment,
  RecordExpenseAnswer,
  RecordExpenseBody,
  RecordLoanAnswer,
  RecordLoanBody,
  ReceiptFile,
  VersionAnswer,
} from '../money';

/**
 * The design's sample Money data (canvas rows 9–10) in Growtize's §8 shapes. It changes as the screens post, so the
 * flows can be tried end to end in demo mode. Never used in a real build.
 */

const money = (n: number) => n.toFixed(2);
const num = (s: string | null) => Number(s ?? 0);
let nextId = 5000;
const now = () => new Date().toISOString();
const today = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
const thisMonth = () => today().slice(0, 7);
const lastMonth = () => {
  const y = Number(thisMonth().slice(0, 4));
  const m = Number(thisMonth().slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};
const refuse = (msg: string, code = 'ACTION_NOT_ALLOWED', status = 409): never => {
  throw new ApiError(status, code, msg);
};
const needAmount = (s: string): number => {
  const n = Number(s.replace(/,/g, ''));
  if (!Number.isFinite(n) || n <= 0) refuse('Enter an amount above nothing.', 'INVALID_AMOUNT', 422);
  return n;
};

/* ------------------------------------------------------------------ accounts */

type Acc = { id: number; name: string; opening: number; in: number; out: number; entries: number };
const accs: Acc[] = [
  { id: 1, name: 'HBL – Current', opening: 1_792_000, in: 98_000, out: 50_000, entries: 4 },
  { id: 2, name: 'Easypaisa', opening: 310_000, in: 0, out: 20_000, entries: 1 },
  { id: 3, name: 'Cash in hand', opening: 165_000, in: 27_000, out: 12_000, entries: 3 },
  { id: 4, name: 'Rider float cash', opening: 12_000, in: 0, out: 0, entries: 0 },
];
const acc = (id: number) => accs.find((a) => a.id === id) ?? refuse('That account is not one money is paid from.');
const closing = (a: Acc) => a.opening + a.in - a.out;
const payFrom = (): IdName[] => accs.map(({ id, name }) => ({ id, name }));
function out(id: number, n: number) {
  const a = acc(id);
  a.out += n;
  a.entries += 1;
}
function into(id: number, n: number) {
  const a = acc(id);
  a.in += n;
  a.entries += 1;
}

const WALLET = 480_400;
const WALLET_BOOKS = 478_200;
/** what Send money has taken out of the wallet in this demo */
let walletSent = 0;

export function cash(): Cash {
  const rows = accs.map((a) => ({ accountId: a.id, name: a.name, opening: money(a.opening), in: money(a.in), out: money(a.out), closing: money(closing(a)), entries: a.entries }));
  const sum = (k: 'opening' | 'in' | 'out' | 'closing') => money(rows.reduce((t, r) => t + num(r[k]), 0));
  return {
    date: today(),
    rows,
    totals: { opening: sum('opening'), in: sum('in'), out: sum('out'), closing: sum('closing'), entries: rows.reduce((t, r) => t + r.entries, 0) },
    wallet: { accountId: 9, account: 'Courier payouts – Sonic LogiPay', walletBalance: money(WALLET - walletSent), booksBalance: money(WALLET_BOOKS - walletSent), difference: money(WALLET - WALLET_BOOKS), at: new Date(Date.now() - 40 * 60_000).toISOString() },
  };
}

/* ------------------------------------------------------------------ owner loans */

const lenders = [
  { accountId: 11, person: 'Kamran', account: 'Loan from Kamran', owed: 2_450_000, lentThisYear: 625_000, repaidThisYear: 150_000 },
  { accountId: 12, person: 'Ayesha', account: 'Loan from Ayesha', owed: 800_000, lentThisYear: 200_000, repaidThisYear: 0 },
];
const lender = (id: number) => lenders.find((l) => l.accountId === id) ?? refuse('That person does not lend to the business.');

const HEADS: IdName[] = [
  { id: 21, name: 'Salaries' },
  { id: 22, name: 'Rent' },
  { id: 23, name: 'Courier charges' },
  { id: 24, name: 'Utilities' },
  { id: 25, name: 'Packing material' },
  { id: 26, name: 'Fuel and travel' },
  { id: 27, name: 'Office' },
];
const head = (id: number) => HEADS.find((h) => h.id === id) ?? refuse('That is not an expense head.');

const loanLines: LoanLine[] = [
  { entryId: 4101, date: '2026-12-05', accountId: 11, person: 'Kamran', kind: 'lent', amount: '250000.00', other: 'HBL – Current', memo: 'Supplier payment cover' },
  { entryId: 4090, date: '2026-11-28', accountId: 11, person: 'Kamran', kind: 'repaid', amount: '150000.00', other: 'HBL – Current', memo: '' },
  { entryId: 4071, date: '2026-11-20', accountId: 12, person: 'Ayesha', kind: 'lent', amount: '200000.00', other: 'Cash in hand', memo: '' },
];

export const ownerLoans = (): OwnerLoans => ({
  lenders: lenders.map((l) => ({ ...l, owed: money(l.owed), lentThisYear: money(l.lentThisYear), repaidThisYear: money(l.repaidThisYear) })),
  totalOwed: money(lenders.reduce((t, l) => t + l.owed, 0)),
  lines: structuredClone(loanLines),
  accounts: [...accs.map((a) => ({ id: a.id, name: a.name, group: 'Cash and bank', kind: 'asset' })), ...HEADS.map((h) => ({ ...h, group: 'Expenses', kind: 'expense' }))],
});

export function recordLoan(b: RecordLoanBody): RecordLoanAnswer {
  const n = needAmount(b.amount);
  const l = lender(b.lenderAccountId);
  const isHead = HEADS.some((h) => h.id === b.otherAccountId);
  if (b.kind === 'repaid' && isHead) refuse('A repayment goes out of a bank or cash account.');
  if (b.kind === 'repaid' && n > l.owed) refuse(`The business owes ${l.person} less than that.`, 'INVALID_AMOUNT', 422);
  if (b.issue) {
    const i = issueRow(b.issue.id);
    if (i.version !== b.issue.version) refuse('Someone changed this issue. Look again.', 'VERSION_CONFLICT');
    if (i.state === 'fixed' || i.state === 'not_issue') refuse('This issue is closed already.');
  }
  const entryId = nextId++;
  const other = isHead ? head(b.otherAccountId).name : acc(b.otherAccountId).name;
  if (b.kind === 'lent') {
    l.owed += n;
    l.lentThisYear += n;
    if (!isHead) into(b.otherAccountId, n);
  } else {
    l.owed -= n;
    l.repaidThisYear += n;
    out(b.otherAccountId, n);
  }
  loanLines.unshift({ entryId, date: b.date, accountId: l.accountId, person: l.person, kind: b.kind, amount: money(n), other, memo: b.note });
  if (!b.issue) return { entryId };
  setState(b.issue.id, 'fixed', `Fixed with V-${entryId}: ${l.person}'s loan.`, entryId);
  return { entryId, issueFixed: true, warning: null };
}

/* ------------------------------------------------------------------ expenses */

const STORES: Record<number, string> = { 1: 'Pansari', 2: 'Organic Kitchen', 3: 'Aansa' };
const expenseItems: ExpenseItem[] = [
  { entryId: 4120, code: 'V-4120', date: '2026-12-09', headId: 24, head: 'Utilities', storeId: 1, store: 'Pansari', paidFrom: 'Cash in hand', description: 'Electricity, November', amount: '14600.00', hasReceipt: true },
  { entryId: 4112, code: 'V-4112', date: '2026-12-08', headId: 26, head: 'Fuel and travel', storeId: null, store: 'Shared', paidFrom: 'Cash in hand', description: 'Fuel for the rider bike', amount: '3500.00', hasReceipt: false },
  { entryId: 4104, code: 'V-4104', date: '2026-12-07', headId: 22, head: 'Rent', storeId: null, store: 'Shared', paidFrom: 'HBL – Current', description: 'Office rent, December', amount: '120000.00', hasReceipt: true },
  { entryId: 4099, code: 'V-4099', date: '2026-12-03', headId: 25, head: 'Packing material', storeId: 1, store: 'Pansari', paidFrom: 'Easypaisa', description: 'Boxes and tape', amount: '20000.00', hasReceipt: false },
  { entryId: 4095, code: 'V-4095', date: '2026-12-01', headId: 21, head: 'Salaries', storeId: null, store: 'Shared', paidFrom: 'HBL – Current', description: 'November salaries', amount: '280000.00', hasReceipt: false },
  { entryId: 4094, code: 'V-4094', date: '2026-12-01', headId: 23, head: 'Courier charges', storeId: 2, store: 'Organic Kitchen', paidFrom: 'HBL – Current', description: 'Leopards, November', amount: '96400.00', hasReceipt: false },
  { entryId: 4093, code: 'V-4093', date: '2026-12-01', headId: 24, head: 'Utilities', storeId: 3, store: 'Aansa', paidFrom: 'HBL – Current', description: 'Internet and phones', amount: '48100.00', hasReceipt: false },
];

export function expenses(month: string, store: ExpenseStore): Expenses {
  const items = expenseItems.filter((i) => i.date.startsWith(month) && (store === null || (store === 'shared' ? i.storeId === null : i.storeId === store)));
  const byHead = new Map<number, { headId: number; head: string; amount: number }>();
  const byStore = new Map<number | null, { storeId: number | null; store: string; amount: number }>();
  for (const i of items) {
    const h = byHead.get(i.headId) ?? { headId: i.headId, head: i.head, amount: 0 };
    h.amount += num(i.amount);
    byHead.set(i.headId, h);
    const s = byStore.get(i.storeId) ?? { storeId: i.storeId, store: i.store ?? 'Shared', amount: 0 };
    s.amount += num(i.amount);
    byStore.set(i.storeId, s);
  }
  return {
    month,
    total: money(items.reduce((t, i) => t + num(i.amount), 0)),
    byHead: [...byHead.values()].sort((a, b) => b.amount - a.amount).map((h) => ({ ...h, amount: money(h.amount) })),
    byStore: [...byStore.values()].map((s) => ({ ...s, amount: money(s.amount) })),
    items: items.slice(0, 50).map((i) => ({ ...i })),
    heads: HEADS,
    payFrom: payFrom(),
    lenders: lenders.map(({ accountId, person }) => ({ accountId, person })),
  };
}

export function recordExpense(b: RecordExpenseBody, receipt: ReceiptFile | null = null): RecordExpenseAnswer {
  const n = needAmount(b.amount);
  const h = head(b.headId);
  if ((b.paidFromAccountId === null) === (b.ownerLenderAccountId === null)) refuse('Say who paid: an account or the owner.');
  const note = b.note.trim().replace(/\s+/g, ' ');
  if (note.length < 3 || note.length > 300) refuse('Say what it was for (3 to 300 characters).', 'TEXT_TOO_LONG', 422);
  const entryId = nextId++;
  let paidFrom: string;
  if (b.paidFromAccountId !== null) {
    paidFrom = acc(b.paidFromAccountId).name;
    out(b.paidFromAccountId, n);
  } else {
    const l = lender(b.ownerLenderAccountId!);
    paidFrom = l.account;
    l.owed += n;
    l.lentThisYear += n;
    loanLines.unshift({ entryId, date: b.date, accountId: l.accountId, person: l.person, kind: 'lent', amount: money(n), other: h.name, memo: note });
  }
  const store = b.storeId === null ? 'Shared' : (STORES[b.storeId] ?? refuse('That store is not in the list.'));
  expenseItems.unshift({ entryId, code: `V-${entryId}`, date: b.date, headId: h.id, head: h.name, storeId: b.storeId, store, paidFrom, description: note, amount: money(n), hasReceipt: !!receipt });
  return { entryId, documentId: receipt ? entryId : null, warning: null };
}

/* ------------------------------------------------------------------ salary advances */

type Person = { accountId: number; name: string; salary: number | null; taken: number; owed: number; last: AdvancePerson['lastAdvance'] };
const people: Person[] = [
  { accountId: 31, name: 'Imran', salary: 40_000, taken: 15_000, owed: 25_000, last: { entryId: 4102, date: '2026-12-03', amount: '15000.00' } },
  { accountId: 32, name: 'Sawaira', salary: 32_000, taken: 12_000, owed: 20_000, last: { entryId: 4098, date: '2026-12-01', amount: '12000.00' } },
  { accountId: 33, name: 'Bilal', salary: 28_000, taken: 14_000, owed: 14_000, last: { entryId: 4108, date: '2026-12-06', amount: '14000.00' } },
  { accountId: 34, name: 'Nadia', salary: 26_000, taken: 0, owed: 26_000, last: null },
  { accountId: 35, name: 'Asif', salary: null, taken: 0, owed: 0, last: null },
];
const person = (id: number) => people.find((p) => p.accountId === id) ?? refuse('That is not an account salaries are booked to.');
const advanceLines: AdvanceLine[] = [
  { entryId: 4108, code: 'V-4108', date: '2026-12-06', accountId: 33, name: 'Bilal', amount: '14000.00', countedAgainstSalary: '14000.00', reason: 'Family need', paidFrom: 'Cash in hand' },
  { entryId: 4102, code: 'V-4102', date: '2026-12-03', accountId: 31, name: 'Imran', amount: '15000.00', countedAgainstSalary: '15000.00', reason: 'Rent', paidFrom: 'Easypaisa' },
  { entryId: 4098, code: 'V-4098', date: '2026-12-01', accountId: 32, name: 'Sawaira', amount: '12000.00', countedAgainstSalary: '12000.00', reason: 'School fees', paidFrom: 'Cash in hand' },
];

export const advances = (): Advances => ({
  month: thisMonth(),
  people: people.map((p) => ({
    accountId: p.accountId,
    name: p.name,
    salary: p.salary === null ? null : money(p.salary),
    takenThisMonth: money(p.taken),
    leftThisMonth: p.salary === null ? null : money(p.salary - p.taken),
    lastAdvance: p.last,
    owed: money(p.owed),
  })),
  recent: structuredClone(advanceLines),
  payFrom: payFrom(),
});

export function setSalary(accountId: number, salary: string | null): { accountId: number; salary: string | null } {
  const p = person(accountId);
  p.salary = salary === null || salary.trim() === '' ? null : needAmount(salary);
  return { accountId, salary: p.salary === null ? null : money(p.salary) };
}

export function payAdvance(b: PayAdvanceBody): PayAdvanceAnswer {
  const n = needAmount(b.amount);
  const p = person(b.accountId);
  const reason = b.reason.trim();
  if (reason.length < 3 || reason.length > 300) refuse('Give a reason (3 to 300 characters).', 'TEXT_TOO_LONG', 422);
  const from = acc(b.fromAccountId);
  const entryId = nextId++;
  const left = p.salary === null ? null : p.salary - p.taken;
  const warning =
    p.salary === null ? `No monthly salary is entered for ${p.name}.` : n > (left ?? 0) ? `This is more than what is left of ${p.name}'s salary this month.` : null;
  out(from.id, n);
  p.taken += n;
  p.owed -= n;
  p.last = { entryId, date: b.date, amount: money(n) };
  const counted = money(Math.min(n, Math.max(0, left ?? 0)));
  advanceLines.unshift({ entryId, code: `V-${entryId}`, date: b.date, accountId: p.accountId, name: p.name, amount: money(n), countedAgainstSalary: counted, reason, paidFrom: from.name });
  return { entryId, countedAgainstSalary: counted, warning };
}

/* ------------------------------------------------------------------ money issues */

type DemoIssue = IssuePage;
const at = (minsAgo: number) => new Date(Date.now() - minsAgo * 60_000).toISOString();
const issue_ = (i: Omit<DemoIssue, 'answered' | 'entryId' | 'draftEntryId' | 'version' | 'updatedAt' | 'closingNote' | 'createdAt' | 'answer'> & Partial<DemoIssue>): DemoIssue => ({
  answered: false,
  entryId: null,
  draftEntryId: null,
  version: 1,
  updatedAt: at(60),
  closingNote: null,
  createdAt: at(60 * 24 * 3),
  answer: null,
  ...i,
});

const issueList: DemoIssue[] = [
  issue_({
    id: 7, code: 'B7', title: 'HBL deposit of Rs 25,000 on 02-12 is not in the books', month: '2026-12', amount: '25000.00', source: 'bank', askedOf: 'Kamran', question: 'What is this deposit?', state: 'ready', answered: true,
    answer: 'My own money from the personal account: a loan to the business.', detail: 'The HBL statement shows a deposit of Rs 25,000 on 02-12-2026 with no voucher for it.', createdBy: 'Bank check',
    events: [
      { kind: 'raised', detail: 'Raised by the HBL statement check.', by: null, at: at(60 * 24 * 6) },
      { kind: 'state', detail: 'Asked Kamran: What is this deposit?', by: 'Owner', at: at(60 * 24 * 5) },
      { kind: 'answer', detail: 'My own money from the personal account: a loan to the business.', by: 'Kamran', at: at(60 * 24 * 4) },
    ],
  }),
  issue_({
    id: 4, code: 'D4', title: 'Hamdard bill B-2287 is posted twice', month: '2026-12', amount: '186000.00', source: 'check', askedOf: null, question: null, state: 'open', detail: 'Bill B-2287 for Rs 186,000 is on V-4060 and V-4066.', createdBy: 'Dues check',
    events: [{ kind: 'raised', detail: 'Raised by the dues check: the same bill number twice.', by: null, at: at(60 * 24 * 2) }],
  }),
  issue_({
    id: 12, code: 'S12', title: 'Sonic paid Rs 2,200 more than the parcels say', month: '2026-11', amount: '2200.00', source: 'sonic', askedOf: null, question: null, state: 'open', detail: 'LogiPay shows Rs 480,400; the books Rs 478,200.', createdBy: 'Courier check',
    events: [{ kind: 'raised', detail: 'Raised by the LogiPay check.', by: null, at: at(60 * 30) }],
  }),
  issue_({
    id: 15, code: 'S15', title: '3 Sonic parcels delivered but not paid after 20 days', month: '2026-11', amount: '7340.00', source: 'sonic', askedOf: 'Sonic', question: 'Please confirm the payment for PS-118102, PS-118131 and PS-118140.', state: 'waiting', detail: null, createdBy: 'Courier check',
    events: [{ kind: 'raised', detail: 'Raised by the courier check.', by: null, at: at(60 * 24 * 4) }],
  }),
  issue_({
    id: 21, code: 'B21', title: 'Alfalah statement for November is missing', month: '2026-11', amount: null, source: 'bank', askedOf: 'Sawaira', question: 'Can you download the November statement?', state: 'waiting', detail: null, createdBy: 'Owner',
    events: [{ kind: 'raised', detail: 'Raised by hand.', by: 'Owner', at: at(60 * 24 * 7) }],
  }),
  issue_({
    id: 23, code: 'C23', title: 'Cash in hand was Rs 1,500 short on 06-12', month: '2026-12', amount: '-1500.00', source: 'check', askedOf: 'Imran', question: 'Where did the Rs 1,500 go?', state: 'waiting', detail: null, createdBy: 'Cash count',
    events: [{ kind: 'raised', detail: 'Raised by the cash count of 06-12-2026.', by: null, at: at(60 * 24 * 3) }],
  }),
];
const issueRow = (id: number) => issueList.find((i) => i.id === id) ?? refuse('That issue is not there.', 'LINE_NOT_FOUND', 404);
const TODO_STATES = ['open', 'waiting', 'ready'];
const inFilter = (i: IssueRow, f: IssueFilter) =>
  TODO_STATES.includes(i.state) &&
  (f === 'all' || (f === 'me' && (i.state === 'open' || i.state === 'ready')) || (f === 'staff' && i.state === 'waiting') || (f === 'courier' && i.source === 'sonic') || (f === 'statement' && i.source === 'bank'));
const counts = (): IssueCounts => ({
  me: issueList.filter((i) => inFilter(i, 'me')).length,
  staff: issueList.filter((i) => inFilter(i, 'staff')).length,
  courier: issueList.filter((i) => inFilter(i, 'courier')).length,
  statement: issueList.filter((i) => inFilter(i, 'statement')).length,
  all: issueList.filter((i) => inFilter(i, 'all')).length,
});
const rowOf = ({ detail: _d, answer: _a, closingNote: _c, createdBy: _b, createdAt: _t, events: _e, ...row }: DemoIssue): IssueRow => row;

export const issues = (filter: IssueFilter): IssueList => ({
  rows: issueList.filter((i) => inFilter(i, filter)).map(rowOf),
  counts: counts(),
  people: ['Imran', 'Kamran', 'Sawaira', 'Sonic'],
});
export const issue = (id: number): IssuePage => structuredClone(issueRow(id));

function touch(i: DemoIssue, kind: IssuePage['events'][number]['kind'], detail: string): VersionAnswer {
  i.version += 1;
  i.updatedAt = now();
  i.events.push({ kind, detail, by: 'Owner', at: i.updatedAt });
  return { version: i.version };
}
function setState(id: number, state: IssueRow['state'], why: string, entryId: number | null = null): VersionAnswer {
  const i = issueRow(id);
  i.state = state;
  if (entryId) i.entryId = entryId;
  if (state === 'not_issue') i.closingNote = why;
  return touch(i, state === 'fixed' ? 'fixed' : 'state', why);
}
export function answerIssue(id: number, answer: string): VersionAnswer {
  const i = issueRow(id);
  i.answer = answer;
  i.answered = true;
  if (i.state === 'open' || i.state === 'waiting') i.state = 'ready';
  return touch(i, 'answer', answer);
}
export function askAboutIssue(id: number, askedOf: string, question: string): VersionAnswer {
  const i = issueRow(id);
  i.askedOf = askedOf;
  i.question = question;
  i.state = 'waiting';
  return touch(i, 'state', `Asked ${askedOf}: ${question}`);
}
export function dismissIssue(id: number, note: string): VersionAnswer {
  return setState(id, 'not_issue', note);
}

/* ------------------------------------------------------------------ closing a month */

const months = new Map<string, { closed: boolean; version: number; statementIn: boolean }>();
const monthState = (m: string) => {
  if (!months.has(m)) months.set(m, { closed: m < lastMonth(), version: 3, statementIn: false });
  return months.get(m)!;
};

export function month(m: string): MonthCheck {
  const s = monthState(m);
  const ended = m < thisMonth();
  const open = issueList.filter((i) => i.month === m && TODO_STATES.includes(i.state)).length;
  const missing = s.statementIn || s.closed ? [] : ['Bank Alfalah'];
  const blockers = s.closed
    ? []
    : [
        ...(ended ? [] : ['The month has not ended yet.']),
        ...(open ? [`${open} money ${open === 1 ? 'issue is' : 'issues are'} still open.`] : []),
        ...missing.map((a) => `${a} has no statement to the month's last booked day.`),
      ];
  return { month: m, closed: s.closed, version: s.version, ended, earlierOpen: [], drafts: 0, openIssues: open, missingStatements: missing, blockers, canCloseWithReason: ended && blockers.length > 0 };
}

export function closeMonth(m: string, reason: string | null): VersionAnswer {
  const c = month(m);
  if (c.closed) refuse('This month is closed already.');
  if (c.blockers.length && !(c.canCloseWithReason && reason && reason.trim().length >= 5)) refuse(c.blockers.join(' '));
  const s = monthState(m);
  s.closed = true;
  s.version += 1;
  return { version: s.version };
}
export function reopenMonth(m: string): VersionAnswer {
  const s = monthState(m);
  if (!s.closed) refuse('This month is open.');
  s.closed = false;
  s.version += 1;
  return { version: s.version };
}

/* ------------------------------------------------------------------ dues */

const due = (d: Omit<Due, 'entryId' | 'date' | 'adjustAccount' | 'settled' | 'state' | 'fromOldSystem' | 'version' | 'issues'> & Partial<Due>): Due => ({
  entryId: d.id > 0 ? d.id + 4000 : null,
  date: '2026-11-25',
  adjustAccount: null,
  settled: '0.00',
  state: 'to_settle',
  fromOldSystem: false,
  version: 1,
  issues: [],
  ...d,
});
const duesList: Due[] = [
  due({ id: 60, code: 'V-4060', direction: 'pay', typeName: 'Bill Voucher', name: 'Hamdard – B-2287', payBy: '2026-12-04', account: { id: 41, name: 'Payable – Hamdard' }, person: 'Hamdard', amount: '186000.00', left: '186000.00', bucket: 'overdue', issues: [{ id: 4, title: 'Hamdard bill B-2287 is posted twice' }] }),
  due({ id: 72, code: 'V-4072', direction: 'pay', typeName: 'Salary Voucher', name: 'December salaries', payBy: '2026-12-10', account: { id: 42, name: 'Salaries payable' }, person: null, amount: '110000.00', left: '110000.00', bucket: 'this_week' }),
  due({ id: 75, code: 'V-4075', direction: 'pay', typeName: 'Bill Voucher', name: 'K-Electric, November', payBy: '2026-12-12', account: { id: 43, name: 'Payable – K-Electric' }, person: 'K-Electric', amount: '18000.00', left: '18000.00', bucket: 'this_week' }),
  due({ id: -12, code: 'BILL-12', direction: 'pay', typeName: 'Supplier bill', name: 'Organic Farms – OF-118', payBy: '2026-12-16', account: { id: 44, name: 'Payable – Organic Farms' }, person: 'Organic Farms', amount: '64500.00', left: '64500.00', bucket: 'next_week', billId: 12 }),
  due({ id: 80, code: 'V-4080', direction: 'pay', typeName: 'Bill Voucher', name: 'Office rent, January', payBy: '2027-01-05', account: { id: 45, name: 'Payable – Landlord' }, person: 'Landlord', amount: '120000.00', left: '120000.00', bucket: 'later' }),
  due({ id: 81, code: null, direction: 'pay', typeName: 'Recurring payment', name: 'Internet', payBy: null, account: { id: 46, name: 'Payable – PTCL' }, person: 'PTCL', amount: '6500.00', left: '6500.00', bucket: 'no_date' }),
  due({ id: 90, code: 'V-4090', direction: 'receive', typeName: 'Sales Voucher', name: 'Wholesale order – Al-Fatah', payBy: '2026-12-01', account: { id: 51, name: 'Receivable – Al-Fatah' }, person: 'Al-Fatah', amount: '92000.00', left: '92000.00', bucket: 'overdue' }),
  due({ id: 91, code: 'V-4091', direction: 'receive', typeName: 'Sales Voucher', name: 'Corporate gifts – Hashoo', payBy: '2026-12-11', account: { id: 52, name: 'Receivable – Hashoo' }, person: 'Hashoo', amount: '54000.00', settled: '20000.00', left: '34000.00', state: 'part', bucket: 'this_week' }),
];

export function dues(direction: DueDirection): Dues {
  const rows = duesList.filter((d) => d.direction === direction && num(d.left) > 0);
  const totals = Object.fromEntries((['overdue', 'this_week', 'next_week', 'later', 'no_date'] as DueBucket[]).map((b) => [b, money(rows.filter((d) => d.bucket === b).reduce((t, d) => t + num(d.left), 0))])) as Dues['totals'];
  return { rows: structuredClone(rows), totals, payFrom: payFrom() };
}

export function payDue(id: number, b: PayDueBody): { entryId: number; version: number } {
  if (id < 0) refuse('A supplier bill is paid in the portal (Purchasing › Bills).');
  const d = duesList.find((x) => x.id === id) ?? refuse('That due is not there.', 'LINE_NOT_FOUND', 404);
  if (d.version !== b.version) refuse('Someone changed this due. Look again.', 'VERSION_CONFLICT');
  const n = needAmount(b.amount);
  if (n > num(d.left)) refuse('That is more than is left to settle.', 'INVALID_AMOUNT', 422);
  if (d.direction === 'pay') out(b.accountId, n);
  else into(b.accountId, n);
  d.settled = money(num(d.settled) + n);
  d.left = money(num(d.left) - n);
  d.state = num(d.left) === 0 ? 'settled' : 'part';
  d.version += 1;
  return { entryId: nextId++, version: d.version };
}

/* ------------------------------------------------------------------ cash count */

const countLog: (CashCountRow & { accountId: number })[] = [
  { id: 301, accountId: 3, countedOn: '2026-12-06', counted: '178500.00', book: '180000.00', difference: '-1500.00', countedBy: 'Imran', note: null, issueId: 23 },
  { id: 296, accountId: 3, countedOn: '2026-11-30', counted: '165000.00', book: '165000.00', difference: '0.00', countedBy: 'Imran', note: null, issueId: null },
  { id: 290, accountId: 4, countedOn: '2026-11-29', counted: '12000.00', book: '12000.00', difference: '0.00', countedBy: 'Bilal', note: null, issueId: null },
];
const cashFirst = () => [...accs].sort((a, b) => Number(!/cash/i.test(a.name)) - Number(!/cash/i.test(b.name)));

export function cashCount(account?: number): CashCount {
  const a = account ? acc(account) : (cashFirst()[0] ?? refuse('No account is set up to pay from.'));
  return {
    account: { id: a.id, name: a.name },
    accounts: cashFirst().map(({ id, name }) => ({ id, name })),
    balance: money(closing(a)),
    counts: countLog.filter((c) => c.accountId === a.id).slice(0, 20).map(({ accountId: _a, ...c }) => c),
  };
}

export function saveCashCount(b: CashCountBody): CashCountRow {
  const a = acc(b.accountId);
  const counted = Number(b.counted.replace(/,/g, ''));
  if (!Number.isFinite(counted) || counted < 0) refuse('Enter what you counted.', 'INVALID_AMOUNT', 422);
  if (b.countedOn > today()) refuse('That day has not come yet.');
  const book = closing(a);
  const diff = counted - book;
  let issueId: number | null = null;
  if (diff !== 0) {
    issueId = nextId++;
    const word = diff < 0 ? 'short' : 'over';
    issueList.unshift(
      issue_({ id: issueId, code: `C${issueId}`, title: `${a.name} was Rs ${Math.abs(diff).toLocaleString('en-US')} ${word} on ${b.countedOn.slice(8, 10)}-${b.countedOn.slice(5, 7)}`, month: b.countedOn.slice(0, 7), amount: money(diff), source: 'check', askedOf: null, question: null, state: 'open', detail: b.note ?? null, createdBy: 'Cash count', events: [{ kind: 'raised', detail: `Raised by the cash count of ${b.countedOn}.`, by: null, at: now() }] }),
    );
  }
  const row = { id: nextId++, accountId: a.id, countedOn: b.countedOn, counted: money(counted), book: money(book), difference: money(diff), countedBy: b.countedBy ?? null, note: b.note ?? null, issueId };
  countLog.unshift(row);
  const { accountId: _a, ...answer } = row;
  return answer;
}

/* ------------------------------------------------------------------ the money to-do */

export function todo(): MoneyTodo {
  const pay = duesList.filter((d) => d.direction === 'pay' && num(d.left) > 0);
  const sum = (ds: Due[]) => money(ds.reduce((t, d) => t + num(d.left), 0));
  const overdue = pay.filter((d) => d.bucket === 'overdue');
  const week = pay.filter((d) => d.bucket === 'this_week');
  const m = month(lastMonth());
  return {
    issues: counts(),
    monthClose: m.closed ? null : { month: m.month, blockers: m.blockers },
    dues: { overdue: overdue.length, overdueAmount: sum(overdue), thisWeek: week.length, thisWeekAmount: sum(week), noDate: pay.filter((d) => d.bucket === 'no_date').length },
    cashCounts: accs
      .filter((a) => /cash/i.test(a.name))
      .map((a) => {
        const last = countLog.find((c) => c.accountId === a.id)?.countedOn ?? null;
        return { accountId: a.id, name: a.name, lastCountedOn: last, daysAgo: last ? Math.round((Date.parse(today()) - Date.parse(last)) / 86_400_000) : null };
      }),
  };
}

/* ------------------------------------------------------------------ 8.10 send money and money out of the wallet */

/** The code the demo wallet "texts": any other code is refused, as a wrong code is on the real wallet. */
export const DEMO_SEND_CODE = '123456';

const payees = [
  { id: 301, title: 'Dilawar Abbas (own account)', bank: 'HBL', account: '****4821', own: true, payable: true, why: null },
  { id: 302, title: 'Al-Sajid Pansar', bank: 'Meezan Bank', account: '****0193', own: false, payable: true, why: null },
  { id: 303, title: 'Packwell Bottles', bank: 'UBL', account: '****7730', own: false, payable: true, why: null },
  { id: 304, title: 'Rafiq Printers', bank: 'Bank Alfalah', account: '****2254', own: false, payable: false, why: 'Confirm this payee in the LogiPay wallet (Beneficiary Management) first.' },
];
const bookTo: IdName[] = [
  { id: 25, name: 'Packing material' },
  { id: 31, name: 'Suppliers payable' },
  { id: 27, name: 'Office' },
];
const sends: SendPayment[] = [];
const sendKeys = new Map<string, number>();
const fee = (own: boolean, n: number) => (own ? 0 : n <= 25_000 ? 25 : 50);

/** The vendors whose bills a payment can pay, and their open bills, oldest first (Growtize 13-12-2026). */
const vendors: IdName[] = [
  { id: 14, name: 'Al-Sajid Pansar' },
  { id: 15, name: 'Packwell Bottles' },
  { id: 16, name: 'Rafiq Printers' },
];
const bills: VendorBill[] = [
  { id: 401, code: 'BILL-2611', supplier: 'Al-Sajid Pansar', billDate: '2026-11-18', supplierRef: 'INV 8812', total: '64000.00', paid: '40000.00', left: '24000.00' },
  { id: 402, code: 'BILL-2640', supplier: 'Al-Sajid Pansar', billDate: '2026-12-02', supplierRef: 'INV 8907', total: '38500.00', paid: '0.00', left: '38500.00' },
  { id: 403, code: 'BILL-2652', supplier: 'Al-Sajid Pansar', billDate: '2026-12-09', supplierRef: null, total: '12750.00', paid: '0.00', left: '12750.00' },
  { id: 411, code: 'BILL-2633', supplier: 'Packwell Bottles', billDate: '2026-11-29', supplierRef: 'PW-5520', total: '18250.00', paid: '0.00', left: '18250.00' },
];
export const vendorBills = (supplierId: number): VendorBill[] => {
  const v = vendors.find((x) => x.id === supplierId) ?? refuse('No such vendor.', 'LINE_NOT_FOUND', 404);
  return structuredClone(bills.filter((b) => b.supplier === v.name && Number(b.left) > 0));
};
/** As Growtize's checks: an account or a vendor, never both; bills only with their vendor, 1–60 of that vendor's. */
function payTo(b: { accountId?: number | null; supplierId?: number | null; billIds?: number[] | null }, needOne: boolean): string | null {
  const both = !!b.accountId && !!b.supplierId;
  if (both || (b.billIds && !b.supplierId) || (needOne && !b.accountId && !b.supplierId)) refuse('Give the vendor or the account it goes to, not both; bills go with their vendor.', 'INVALID_INPUT', 422);
  if (!b.supplierId) return null;
  const v = vendors.find((x) => x.id === b.supplierId) ?? refuse('That vendor is not in use.');
  if (b.billIds && (b.billIds.length > 60 || b.billIds.some((id) => !bills.some((x) => x.id === id && x.supplier === v.name)))) refuse('Pick that vendor\'s own open bills (60 at most).');
  return `${v.name} (bills)`;
}

export const beneficiaries = (): Beneficiaries => ({ rows: structuredClone(payees), balance: money(WALLET - walletSent), bookTo: structuredClone(bookTo), vendors: structuredClone(vendors) });

export function sendFee(beneficiaryId: number, amount: string): SendFee {
  const p = payees.find((x) => x.id === Number(beneficiaryId));
  const n = Number(amount);
  if (!p || !Number.isFinite(n) || n <= 0) return { fee: null, total: null };
  const f = fee(p.own, n);
  return { fee: money(f), total: money(n + f) };
}

/* the transfer PIN: the demo's Growtize password is anything but "wrong" */
const pinState = { pin: null as string | null, wrong: 0, lockedUntil: null as number | null };
const lockText = () => new Date(pinState.lockedUntil! + 5 * 3600_000).toISOString().slice(0, 16).replace('T', ' ');
function checkLock() {
  if (pinState.lockedUntil !== null && pinState.lockedUntil > Date.now()) refuse(`Sending money is locked until ${lockText()} after 5 wrong PINs or passwords.`);
  if (pinState.lockedUntil !== null) {
    pinState.lockedUntil = null;
    pinState.wrong = 0;
  }
}
function wrongTry(what: 'transfer PIN' | 'password'): never {
  pinState.wrong += 1;
  if (pinState.wrong >= 5) {
    pinState.lockedUntil = Date.now() + 30 * 60_000;
    refuse(`That ${what} is not right. Sending money is locked for 30 minutes, until ${lockText()}.`);
  }
  const left = 5 - pinState.wrong;
  return refuse(`That ${what} is not right; ${left} ${left === 1 ? 'try' : 'tries'} left.`);
}
export function resetSendPin() {
  pinState.pin = null;
  pinState.wrong = 0;
  pinState.lockedUntil = null;
}
export const sendPin = (): SendPin => ({ set: pinState.pin !== null, lockedUntil: pinState.lockedUntil !== null && pinState.lockedUntil > Date.now() ? new Date(pinState.lockedUntil).toISOString() : null, triesLeft: 5 - pinState.wrong });

export function setSendPin(b: SetPinBody): SendPin {
  checkLock();
  if (!/^\d{6}$/.test(b.pin)) refuse('The transfer PIN is 6 digits.');
  if (pinState.pin === null && !b.password) refuse('Enter your Growtize password to set the transfer PIN.');
  if (pinState.pin !== null && !b.password && !b.currentPin) refuse('Enter your current transfer PIN or your Growtize password.');
  if (b.password !== undefined && b.password === 'wrong') wrongTry('password');
  if (b.password === undefined && b.currentPin !== pinState.pin) wrongTry('transfer PIN');
  pinState.pin = b.pin;
  pinState.wrong = 0;
  return sendPin();
}

export function sendMoney(b: SendBody): SendPayment {
  checkLock();
  if (pinState.pin === null) refuse('Set your transfer PIN first.');
  if (!b.pin) refuse('Enter your transfer PIN.');
  // a refused start frees the key (nothing is kept for it), so the same key with the right PIN goes on
  if (b.pin !== pinState.pin) wrongTry('transfer PIN');
  pinState.wrong = 0;
  const again = sendKeys.get(b.key);
  if (again !== undefined) return structuredClone(sends.find((x) => x.id === again)!);
  const p = payees.find((x) => x.id === b.beneficiaryId) ?? refuse('That is not one of the wallet\'s beneficiaries.');
  if (!p.payable) refuse(p.why ?? 'This payee cannot be paid yet.');
  const n = needAmount(b.amount);
  const vendor = p.own ? null : payTo(b, false);
  if (!p.own && !b.accountId && !vendor) refuse('Pick the account this payment is booked to.');
  const account = p.own || vendor ? null : (bookTo.find((a) => a.id === b.accountId) ?? refuse('That account is not in use.'));
  const f = fee(p.own, n);
  if (n + f > WALLET - walletSent) refuse(`The wallet has only Rs ${(WALLET - walletSent).toLocaleString('en-US')}.`);
  const pay: SendPayment = {
    id: nextId++,
    status: 'code_sent',
    beneficiaryId: p.id,
    title: p.title,
    bank: p.bank,
    account: p.account,
    own: p.own,
    amount: money(n),
    fee: money(f),
    accountId: account?.id ?? null,
    accountName: vendor ?? account?.name ?? null,
    memo: b.memo,
    walletReference: null,
    walletStatus: null,
    paidAt: null,
    voucherId: null,
    error: null,
    createdAt: now(),
  };
  sends.unshift(pay);
  sendKeys.set(b.key, pay.id);
  return structuredClone(pay);
}

const sendRow = (id: number) => sends.find((x) => x.id === id) ?? refuse('No such payment.', 'LINE_NOT_FOUND', 404);

export function confirmSend(id: number, code: string): SendPayment {
  const p = sendRow(id);
  if (p.status === 'failed') refuse('This payment failed; start a new one.');
  if (p.status !== 'code_sent') refuse('This payment was sent already.');
  if (code.trim() !== DEMO_SEND_CODE) refuse('The code is not right. Check the text and type it again.');
  p.status = Number(p.amount) > 200_000 ? 'under_review' : 'sent';
  p.walletReference = `LP${p.id}`;
  p.walletStatus = p.status === 'sent' ? 'Processed' : 'Pending approval';
  walletSent += Number(p.amount) + Number(p.fee ?? 0);
  return structuredClone(p);
}

export const sendPayment = (id: number): SendPayment => structuredClone(sendRow(id));

const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const statement: Payout[] = [
  { txnId: 90041, transferId: 4990, at: ago(5), kind: 'growtize', to: 'Al-Sajid Pansar', detail: 'Meezan Bank ****0193 · December spices', amount: '42000.00', state: 'booked', voucherId: 4985, bookedTo: 'Suppliers payable', note: null },
  { txnId: 90037, transferId: null, at: ago(20), kind: 'outside', to: 'Kashif Traders', detail: 'JazzCash 0300-1234567', amount: '8500.00', state: 'to_book', voucherId: null, bookedTo: null, note: null },
  { txnId: 90033, transferId: null, at: ago(30), kind: 'self', to: 'Dilawar Abbas (own account)', detail: 'HBL ****4821', amount: '150000.00', state: 'booked', voucherId: 4962, bookedTo: 'HBL – Current', note: null },
  { txnId: 90029, transferId: null, at: ago(52), kind: 'outside', to: 'Packwell Bottles', detail: 'UBL ****7730', amount: '18250.00', state: 'to_book', voucherId: null, bookedTo: null, note: null },
  { txnId: 90021, transferId: 4930, at: ago(75), kind: 'growtize', to: 'Rafiq Printers', detail: 'Bank Alfalah ****2254 · labels', amount: '6400.00', state: 'not_booked', voucherId: null, bookedTo: null, note: 'Paid, not booked: the account Printing was closed. Book it in the portal.' },
  { txnId: 88710, transferId: null, at: ago(24 * 40), kind: 'outside', to: 'Al-Sajid Pansar', detail: 'Meezan Bank ****0193', amount: '30000.00', state: 'before_start', voucherId: null, bookedTo: null, note: null },
];

/** Payments sent from this demo show first, as Growtize payments not on the Statement yet. */
export function paymentsOut(page: number): PaymentsOut {
  const pending: Payout[] = sends
    .filter((s) => s.status !== 'code_sent')
    .map((s) => ({
      txnId: null,
      transferId: s.id,
      at: s.createdAt,
      kind: s.own ? 'self' : 'growtize',
      to: s.title,
      detail: `${s.bank} ${s.account}${s.memo ? ` · ${s.memo}` : ''}`,
      amount: s.amount,
      state: s.status === 'failed' ? 'failed' : 'on_its_way',
      voucherId: null,
      bookedTo: null,
      note: s.status === 'under_review' ? 'Held by the wallet for a second approval.' : null,
    }));
  return { rows: structuredClone([...(page === 1 ? pending : []), ...statement]), page, size: 50, total: statement.length, toBook: statement.filter((r) => r.state === 'to_book').length };
}

const bookKeys = new Map<string, number>();
export function bookPayout(txnId: number, b: BookPayoutBody): { voucherId: number } {
  const again = bookKeys.get(b.key);
  if (again !== undefined) return { voucherId: again };
  const r = statement.find((x) => x.txnId === txnId) ?? refuse('That is not a payment out of the wallet.', 'LINE_NOT_FOUND', 404);
  if (r.state === 'booked') refuse(`Booked already: V-${r.voucherId}.`);
  if (r.state !== 'to_book') refuse('Only a payment made in the wallet itself is booked here.');
  const vendor = payTo(b, true);
  const name = vendor ?? ([...bookTo, ...payFrom()].find((x) => x.id === b.accountId) ?? refuse('That account is not in use.')).name;
  r.state = 'booked';
  r.voucherId = nextId++;
  r.bookedTo = name;
  bookKeys.set(b.key, r.voucherId);
  return { voucherId: r.voucherId };
}

/* ------------------------------------------------------------------ 8.11 I paid something and Payments to OK */

/** Growtize's 15 "What for?" items (migration 533), with sample accounts; ids 300+ are expense accounts. */
const payCats: PayCategory[] = [
  { id: 1, label: 'Supplier bill', kind: 'supplier_bill', noun: null, accounts: [] },
  { id: 2, label: 'Product purchases', kind: 'expense', noun: null, paysBills: true, accounts: [{ id: 301, name: 'Product purchases', usual: '42000.00' }] },
  { id: 3, label: 'Courier and delivery', kind: 'expense', noun: 'courier', accounts: [{ id: 302, name: 'Courier charges', usual: '96400.00' }, { id: 303, name: 'Courier charges – Rider', usual: '2500.00' }] },
  { id: 4, label: 'Fuel', kind: 'expense', noun: null, accounts: [{ id: 304, name: 'Fuel and travel', usual: '3500.00' }] },
  { id: 5, label: 'Salary or advance', kind: 'salary', noun: null, accounts: [] },
  { id: 6, label: 'Staff meals', kind: 'expense', noun: null, accounts: [{ id: 305, name: 'Staff meals', usual: null }] },
  { id: 7, label: 'Packing material', kind: 'expense', noun: null, accounts: [{ id: 306, name: 'Packing material', usual: '20000.00' }] },
  { id: 8, label: 'Printing and labels', kind: 'expense', noun: null, accounts: [{ id: 307, name: 'Printing and labels', usual: null }] },
  {
    id: 9,
    label: 'Electricity',
    kind: 'expense',
    noun: 'meter',
    accounts: [{ id: 308, name: 'Electricity', usual: '14600.00' }],
    // meters (migration 545): two on one account, each with its own usual amount
    refs: [
      { id: 1, accountId: 308, label: 'Warehouse meter', description: 'Reference 04 12345 6789012', usual: '14600.00' },
      { id: 2, accountId: 308, label: 'Office meter', description: 'Reference 04 12345 6789055', usual: '6400.00' },
    ],
  },
  { id: 10, label: 'Gas', kind: 'expense', noun: null, accounts: [{ id: 310, name: 'Gas', usual: '2100.00' }] },
  { id: 11, label: 'Internet', kind: 'expense', noun: 'connection', accounts: [{ id: 311, name: 'Internet – StormFiber', usual: '4500.00' }, { id: 312, name: 'Internet – Wateen', usual: '3800.00' }] },
  { id: 12, label: 'Phone and SMS', kind: 'expense', noun: null, accounts: [{ id: 313, name: 'Phone and SMS', usual: '1500.00' }] },
  { id: 13, label: 'Water', kind: 'expense', noun: null, accounts: [] },
  { id: 14, label: 'Repairs', kind: 'expense', noun: null, accounts: [{ id: 314, name: 'Repairs and maintenance', usual: null }] },
  { id: 15, label: 'Something else', kind: 'other', noun: null, accounts: [] },
];
const otherAccounts: IdName[] = [
  { id: 320, name: 'Bank charges' },
  { id: 321, name: 'Marketing' },
  { id: 322, name: 'Office supplies' },
  { id: 323, name: 'Rent' },
  { id: 324, name: 'Software subscriptions' },
];
const PAY_STORES: IdName[] = Object.entries(STORES).map(([id, name]) => ({ id: Number(id), name }));
let nextChoice = 340;

const unpaidBills = [
  { id: 412, code: 'BILL-412', supplier: 'Hamdard Glass', billDate: '2026-12-02', supplierRef: 'HG-8812', total: '64000.00', paid: '20000.00', left: '44000.00' },
  { id: 418, code: 'BILL-418', supplier: 'Shan Packaging', billDate: '2026-12-09', supplierRef: null, total: '18500.00', paid: '0.00', left: '18500.00' },
];

export const payForm = (): PayForm => ({ categories: structuredClone(payCats), payFrom: payFrom(), stores: PAY_STORES, otherAccounts: structuredClone(otherAccounts), unpaidBills: structuredClone(unpaidBills), waitsForOwner: false });

export function addPayChoice(categoryId: number, name: string): IdName {
  const c = payCats.find((x) => x.id === categoryId);
  if (!c || c.kind !== 'expense') refuse('Choose a "What for?" item that is paid to an account.');
  const first = c!.accounts[0];
  if (!first) refuse('This item has no account yet; add one in Chart of accounts first.');
  const short = name.trim().replace(/\s+/g, ' ');
  if (short.length < 2 || short.length > 80) refuse('Give it a name of 2 to 80 characters.', 'TEXT_TOO_LONG', 422);
  const full = `${first!.name.replace(/ – .*$/, '')} – ${short}`;
  if (payCats.some((x) => x.accounts.some((a) => a.name.toLowerCase() === full.toLowerCase()))) refuse(`${full} is already in the chart of accounts.`);
  const a = { id: nextChoice++, name: full, usual: null };
  c!.accounts.push(a);
  return { id: a.id, name: a.name };
}

const payKeys = new Map<string, PayAnswer>();
export function recordPayment(b: PayBody, receipt: ReceiptFile | null = null): PayAnswer {
  const again = payKeys.get(b.key);
  if (again) return { ...again };
  const n = needAmount(b.amount);
  const choice = b.categoryId === null ? otherAccounts.find((a) => a.id === b.accountId) : payCats.find((c) => c.id === b.categoryId)?.accounts.find((a) => a.id === b.accountId);
  if (!choice) refuse(b.categoryId === null ? 'Choose what it was for from the list.' : 'Choose which one from the list.');
  // a meter must be one of this category's, on this account (as Growtize)
  if (b.refId != null) {
    const r = payCats.find((c) => c.id === b.categoryId)?.refs?.find((x) => x.id === b.refId);
    if (!r || r.accountId !== b.accountId) refuse('Choose which one from the list.');
  }
  const from = acc(b.paidFromAccountId);
  const note = b.note.trim();
  if (note.length > 300) refuse('Keep the note under 300 characters.', 'TEXT_TOO_LONG', 422);
  const store = b.storeId === null ? 'Shared' : (STORES[b.storeId] ?? refuse('That store is not in the list.'));
  const entryId = nextId++;
  out(from.id, n);
  expenseItems.unshift({ entryId, code: `V-${entryId}`, date: b.date, headId: choice!.id, head: choice!.name, storeId: b.storeId, store, paidFrom: from.name, description: note || choice!.name, amount: money(n), hasReceipt: !!receipt });
  if ('usual' in choice!) (choice as { usual: string | null }).usual = money(n);
  const answer: PayAnswer = { entryId, waiting: false, warning: null };
  payKeys.set(b.key, answer);
  return { ...answer };
}

const waiting: WaitingPayment[] = [
  { entryId: 4131, code: 'V-4131', date: '2026-12-08', account: 'Fuel and travel', paidFrom: 'Cash in hand', store: 'Shared', amount: '2800.00', note: 'Rider bike, two days', askedBy: 'Kamran', askedAt: '2026-12-08T09:40:00.000Z', hasReceipt: true, sentBack: null, version: 1 },
  { entryId: 4133, code: 'V-4133', date: '2026-12-09', account: 'Packing material', paidFrom: 'Easypaisa', store: 'Pansari', amount: '6400.00', note: 'Tape and bubble wrap', askedBy: 'Kamran', askedAt: '2026-12-09T11:05:00.000Z', hasReceipt: true, sentBack: null, version: 1 },
  { entryId: 4136, code: 'V-4136', date: '2026-12-10', account: 'Staff meals', paidFrom: 'Cash in hand', store: 'Organic Kitchen', amount: '1900.00', note: '', askedBy: 'Sana', askedAt: '2026-12-10T08:15:00.000Z', hasReceipt: false, sentBack: null, version: 1 },
  { entryId: 4128, code: 'V-4128', date: '2026-12-07', account: 'Repairs and maintenance', paidFrom: 'Cash in hand', store: 'Aansa', amount: '12500.00', note: 'AC service', askedBy: 'Sana', askedAt: '2026-12-07T13:30:00.000Z', hasReceipt: false, sentBack: { note: 'Which AC? Add the bill.', at: '2026-12-08T06:00:00.000Z' }, version: 2 },
];
const waitingRow = (id: number) => waiting.find((w) => w.entryId === id) ?? refuse('This payment is not waiting any more.', 'LINE_NOT_FOUND', 404);

export const waitingPayments = (): { rows: WaitingPayment[] } => ({ rows: structuredClone([...waiting].sort((a, b) => a.askedAt.localeCompare(b.askedAt))) });

function post(w: WaitingPayment) {
  const from = accs.find((a) => a.name === w.paidFrom);
  if (from) out(from.id, num(w.amount));
  const storeId = Number(Object.entries(STORES).find(([, n]) => n === w.store)?.[0]) || null;
  expenseItems.unshift({ entryId: w.entryId, code: w.code, date: w.date, headId: 0, head: w.account, storeId, store: w.store, paidFrom: w.paidFrom, description: w.note || w.account, amount: w.amount, hasReceipt: w.hasReceipt });
  waiting.splice(waiting.indexOf(w), 1);
}

export function okPayment(entryId: number, version: number): VersionAnswer {
  const w = waitingRow(entryId);
  if (w.version !== version) refuse('This payment was changed since you opened it. Look at it again.', 'VERSION_CONFLICT');
  post(w);
  return { version: version + 1 };
}

export function sendBackPayment(entryId: number, note: string): { ok: true } {
  const why = note.trim();
  if (why.length < 3 || why.length > 300) refuse('Say what is wrong (3 to 300 characters).', 'TEXT_TOO_LONG', 422);
  const w = waitingRow(entryId);
  w.sentBack = { note: why, at: now() };
  return { ok: true };
}

export function okPaymentsWithReceipts(): { posted: number; failed: { entryId: number; reason: string }[] } {
  const list = waiting.filter((w) => w.hasReceipt && !w.sentBack);
  list.forEach(post);
  return { posted: list.length, failed: [] };
}
