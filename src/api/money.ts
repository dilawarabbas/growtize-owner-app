import { DEMO } from '@/config';
import { ApiError, api } from './client';
import * as demo from './demo/money';

/**
 * Money: cash position, owner loans, expenses, salary advances, the money to-do, money issues, closing a month, dues
 * and counting the cash (design canvas rows 9–10).
 *
 * NOT IN GROWTIZE'S CONTRACT YET. Growtize's Money routes are portal-only (no phone sign-in) and the Pulse contract
 * (GROWTIZE-PULSE-API.md) has no Money section; the request for one is with Growtize. Until it lands, these calls
 * answer from the design's sample data in demo mode and, in a real build, refuse without calling Growtize: the shapes
 * below are the app's own and will be replaced by the contract's. Money is decimal text and days are YYYY-MM-DD, as
 * everywhere in Growtize.
 */

/** The Money screens show only in demo mode until Growtize opens the routes to the app. */
export const MONEY_ON = DEMO;

function notYet(): never {
  throw new ApiError(404, 'NOT_YET', 'Money is not open to the app yet. It will show here once Growtize adds it.');
}

/** Every call goes through here: the demo answer in demo mode, never a guessed Growtize route otherwise. */
async function read<T>(name: string, answer: () => T): Promise<T> {
  if (!DEMO) notYet();
  return api.get<T>(`/demo/money/${name}`, { demo: answer });
}
async function write<T>(name: string, body: unknown, answer: () => T): Promise<T> {
  if (!DEMO) notYet();
  return api.post<T>(`/demo/money/${name}`, body, { demo: answer });
}

/* ------------------------------------------------------------------ shared */

export type AccountKind = 'bank' | 'wallet' | 'cash';
/** A cash or bank account money can be paid from or into, with its balance now. */
export type MoneyAccount = { id: number; name: string; kind: AccountKind; balance: string };

/** Every money action carries a key (8–64 characters), one per tap, so a retry gets the first answer. */
type Keyed = { key: string };

/* ------------------------------------------------------------------ cash position */

export type CashAccountToday = MoneyAccount & {
  /** "opened Rs 1,792,000" or a cash count line */
  sub: string;
  in: string;
  out: string;
};

export type CashPosition = {
  asOf: string;
  total: string;
  cashAndBank: string;
  accounts: CashAccountToday[];
  wallet: {
    name: string;
    readAt: string;
    available: string;
    toSettle: { amount: string; parcels: number };
    processing: { amount: string; parcels: number };
    toCome: { amount: string; parcels: number };
    /** what the books say the wallet holds; a difference is a money issue */
    books: string;
    issue: string | null;
    lastSevenDays: { settled: string; paidOut: string; paidOutTo: string; charges: string; tax: string };
  };
  dueThisWeek: string;
  /** null with no short day in the next 30 days */
  firstShortDay: string | null;
};

export const getCashPosition = () => read<CashPosition>('cash-position', demo.cashPosition);
export const getAccounts = () => read<MoneyAccount[]>('accounts', demo.accounts);

/* ------------------------------------------------------------------ owner loans */

export type LoanKind = 'lent' | 'repaid';
export type Owner = { id: number; name: string; owed: string; lentThisYear: string; repaidThisYear: string };
export type LoanEntry = { id: number; ownerId: number; owner: string; kind: LoanKind; on: string; where: string; note: string | null; issue: string | null; amount: string };
export type OwnerLoans = { total: string; taxYearFrom: string; owners: Owner[]; recent: LoanEntry[] };

/** `accountId` null with `bill` (an expense head): the person paid a bill directly (lent only). `issue`: the money issue this fixes. */
export type RecordLoanBody = Keyed & { ownerId: number; kind: LoanKind; amount: string; accountId: number | null; bill?: string; on: string; note: string; issue?: string };

export const getOwnerLoans = () => read<OwnerLoans>('owner-loans', demo.ownerLoans);
/** Needs the fingerprint. */
export const recordLoan = (b: RecordLoanBody) => write<LoanEntry>('owner-loans', b, () => demo.recordLoan(b));

/* ------------------------------------------------------------------ expenses */

export type ExpenseHead = { name: string; amount: string };
export type Expense = { id: number; what: string; on: string; store: string; from: string; amount: string; receipt: boolean };
export type Expenses = { month: string; total: string; vsLastMonthPct: number | null; heads: ExpenseHead[]; recent: Expense[] };

/** `from`: an account id, or `owner` for the owner's own money (posted as their loan). `storeId` null = shared. */
export type RecordExpenseBody = Keyed & { amount: string; head: string; from: { accountId: number } | { ownerId: number }; storeId: number | null; on: string; note: string; receipt: boolean };

export const EXPENSE_HEADS = ['Utilities', 'Rent', 'Salaries', 'Fuel and travel', 'Packing material', 'Repairs', 'Office'] as const;

export const getExpenses = (store: number | null) => read<Expenses>('expenses', () => demo.expenses(store));
/** Needs the fingerprint. */
export const recordExpense = (b: RecordExpenseBody) => write<Expense>('expenses', b, () => demo.recordExpense(b));

/* ------------------------------------------------------------------ salary advances */

export type StaffAdvance = { id: number; name: string; salary: string; owed: string; last: string | null };
export type AdvanceEntry = { id: number; staffId: number; name: string; on: string; from: string; reason: string | null; amount: string };
export type Advances = { total: string; payDay: string; month: string; staff: StaffAdvance[]; recent: AdvanceEntry[] };
export type PayAdvanceBody = Keyed & { staffId: number; amount: string; accountId: number; on: string; reason: string };

export const getAdvances = () => read<Advances>('advances', demo.advances);
/** Needs the fingerprint. */
export const payAdvance = (b: PayAdvanceBody) => write<AdvanceEntry>('advances', b, () => demo.payAdvance(b));

/* ------------------------------------------------------------------ money issues */

export type IssueTab = 'you' | 'staff' | 'sonic' | 'statement';
export type IssueState = 'open' | 'ready' | 'waiting';
export type IssueRow = { code: string; tab: IssueTab; title: string; amount: string | null; state: IssueState; sub: string };
export type IssueList = { counts: Record<IssueTab | 'all', number>; rows: IssueRow[] };

export type IssueEvent = { tone: 'info' | 'warn' | 'bad' | 'ok'; text: string; on: string };
export type IssueDetail = IssueRow & {
  raised: string;
  month: string;
  text: string;
  history: IssueEvent[];
  /** a fix the app can do: record the amount as the owner's loan into an account */
  ownerLoanFix: { amount: string; accountId: number; account: string; on: string } | null;
  askable: string[];
  answer: string | null;
};

export const getIssues = () => read<IssueList>('issues', demo.issues);
export const getIssue = (code: string) => read<IssueDetail>(`issues/${code}`, () => demo.issue(code));
export const answerIssue = (code: string, text: string) => write<IssueDetail>(`issues/${code}/answer`, { text }, () => demo.answerIssue(code, text));
export const askAboutIssue = (code: string, who: string, text: string) => write<IssueDetail>(`issues/${code}/ask`, { who, text }, () => demo.askAboutIssue(code, who, text));
/** Needs the fingerprint. */
export const dismissIssue = (code: string, note: string) => write<IssueDetail>(`issues/${code}/dismiss`, { note }, () => demo.dismissIssue(code, note));

/* ------------------------------------------------------------------ closing a month */

export type CloseCheck = { label: string; sub: string; state: 'ok' | 'warn' | 'stop' };
export type MonthClose = { month: string; label: string; closed: boolean; checks: CloseCheck[] };
export const REASON_MIN = 5;
export const REASON_MAX = 300;

export const getMonthClose = () => read<MonthClose>('month-close', demo.monthClose);
/** Needs the fingerprint. Refused while any check is `stop`. */
export const closeMonth = (month: string, reason: string) => write<MonthClose>(`months/${month}/close`, { reason }, () => demo.closeMonth(month, reason));

/* ------------------------------------------------------------------ dues */

export type DueGroup = 'overdue' | 'week' | 'next';
export type Due = { id: number; name: string; ref: string | null; sub: string; due: string; amount: string; group: DueGroup; kind: 'bill' | 'salaries' | 'recurring'; duplicateIssue: string | null };
export type Receivable = { id: number; name: string; sub: string; amount: string; group: 'overdue' | 'ready'; courierPaymentId: number | null };
export type Dues = { dueThisWeek: string; overdue: number; duplicates: number; cashAndBank: string; toPay: Due[]; toReceive: Receivable[]; walletReady: string };
export type PayDueBody = Keyed & { amount: string; accountId: number; on: string; note: string };

export const getDues = () => read<Dues>('dues', demo.dues);
/** Needs the fingerprint. Less than the amount pays part; the rest stays due. */
export const payDue = (id: number, b: PayDueBody) => write<Due | null>(`dues/${id}/pay`, b, () => demo.payDue(id, b));

/* ------------------------------------------------------------------ cash count */

export type CashBox = { id: number; name: string; books: string; lastCounted: { on: string; matched: boolean } | null };
export type CashCountEntry = { id: number; boxId: number; on: string; by: string; amount: string; diff: string; issue: string | null };
export type CashCount = { at: string; boxes: CashBox[]; recent: CashCountEntry[] };

export const getCashCount = () => read<CashCount>('cash-count', demo.cashCount);
/** Posts nothing: a difference raises a money issue. No fingerprint. */
export const saveCashCount = (boxId: number, counted: string, note: string) => write<CashCountEntry>('cash-count', { boxId, counted, note }, () => demo.saveCashCount(boxId, counted, note));

/* ------------------------------------------------------------------ the money to-do */

export type MoneyTodo = {
  count: number;
  close: { month: string; label: string; blocked: string | null };
  issues: IssueList['counts'];
  /** what is due this week (overdue included): `count` dues */
  dues: { count: number; bills: string; salaries: string; total: string; overdue: number; duplicates: number };
  courierPayments: { count: number; amount: string; couriers: string[] };
  wallet: { diff: string; issue: string } | null;
  cash: { books: string; lastCounted: string | null; days: number };
  month: { netProfit: string; recordedPct: number; expenses: string; expensesVsLastPct: number | null; owedToOwners: string };
};

export const getMoneyTodo = () => read<MoneyTodo>('todo', demo.todo);
