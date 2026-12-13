import { api } from './client';
import * as demo from './demo/money';

/**
 * Money: cash and the LogiPay wallet, owner loans, expenses, salary advances, the money to-do, money issues, closing a
 * month, dues and counting the cash (design canvas rows 9–10).
 *
 * Growtize's contract §8 (growtize-node docs/contracts/GROWTIZE-PULSE-API.md, built 09-12-2026, commit 41f5de08):
 * /owner/money/*, owner only, bearer allowed. The types copy the code at that commit (packages/db/src/owner/money.ts and
 * the portal services in packages/db/src/money/*), which differs from §8's prose in a few places (named beside each).
 *
 * Money is decimal text with two decimals ("1500.00", "-20.50"); days are YYYY-MM-DD and months YYYY-MM (Pakistan);
 * timestamps are ISO UTC. Calls marked **F** need the fingerprint (the client asks for it on 403 FINGERPRINT_NEEDED);
 * calls marked **key** take one key per tap (8–64 characters), so a retry gets the first answer.
 */

const P = '/owner/money';

export type IdName = { id: number; name: string };
/** One per tap: a retry with the same key answers the first answer. */
type Keyed = { key: string };
/** Answer, ask, dismiss, close and reopen answer only the new version (§8 says "the issue" / "the month"). */
export type VersionAnswer = { version: number };

/* ------------------------------------------------------------------ 8.1 cash and the LogiPay wallet */

/** packages/db/src/money/cash.ts CashRow: one pay-from account on the day. */
export type CashRow = { accountId: number; name: string; opening: string; in: string; out: string; closing: string; entries: number };

/** `difference` = wallet − books. */
export type CashWallet = {
  accountId: number | null;
  account: string | null;
  walletBalance: string | null;
  booksBalance: string | null;
  difference: string | null;
  at: string | null;
};

/** `wallet` is null when LogiPay is not connected. */
export type Cash = {
  date: string;
  rows: CashRow[];
  totals: { opening: string; in: string; out: string; closing: string; entries: number };
  wallet: CashWallet | null;
};

/** `date` defaults to today; a day still to come is refused (409). */
export const getCash = (date?: string) => api.get<Cash>(`${P}/cash`, { query: { date }, demo: () => demo.cash() });

/* ------------------------------------------------------------------ 8.2 owner loans */

export type LoanKind = 'lent' | 'repaid';
/** packages/db/src/money/owner-loans.ts: a person who lends to the business, and their loan account. */
export type Lender = { accountId: number; person: string; account: string; owed: string; lentThisYear: string; repaidThisYear: string };
export type LoanLine = { entryId: number; date: string; accountId: number; person: string; kind: LoanKind; amount: string; other: string; memo: string };
/** `kind` 'asset' (a bank or cash account) or 'expense' (a bill the person paid directly; lent only). */
export type LoanAccount = { id: number; name: string; group: string | null; kind: string };
export type OwnerLoans = { lenders: Lender[]; totalOwed: string; lines: LoanLine[]; accounts: LoanAccount[] };

/**
 * `otherAccountId`: the bank or cash account the money came into (lent) or went out of (repaid), or for lent an expense
 * account (a bill paid directly). With `issue`, that money issue is closed as fixed with this voucher.
 */
export type RecordLoanBody = Keyed & {
  lenderAccountId: number;
  kind: LoanKind;
  amount: string;
  date: string;
  otherAccountId: number;
  note: string;
  issue?: { id: number; version: number } | null;
};

export const getOwnerLoans = () => api.get<OwnerLoans>(`${P}/loans`, { demo: () => demo.ownerLoans() });
/** **F key**. */
/** `issueFixed`/`warning` come only with `issue`: the loan stands even when the issue could not be closed (change 42). */
export type RecordLoanAnswer = { entryId: number; issueFixed?: boolean; warning?: string | null };
export const recordLoan = (b: RecordLoanBody) => api.post<RecordLoanAnswer>(`${P}/loans`, b, { demo: () => demo.recordLoan(b) });

/* ------------------------------------------------------------------ 8.3 expenses */

export type ExpenseItem = {
  entryId: number;
  code: string;
  date: string;
  headId: number;
  head: string;
  storeId: number | null;
  /** 'Shared' when storeId is null */
  store: string | null;
  paidFrom: string | null;
  description: string;
  amount: string;
  hasReceipt: boolean;
};

export type Expenses = {
  month: string;
  total: string;
  byHead: { headId: number; head: string; amount: string }[];
  byStore: { storeId: number | null; store: string; amount: string }[];
  /** the latest 50 */
  items: ExpenseItem[];
  heads: IdName[];
  payFrom: IdName[];
  /** the code answers `person` (§8.3 says `name`) */
  lenders: { accountId: number; person: string }[];
};

/** A store id, `shared`, or null for every store. */
export type ExpenseStore = number | 'shared' | null;

/**
 * Exactly one of `paidFromAccountId` (a Payment Voucher) or `ownerLenderAccountId` (posted as a loan from that person).
 * `storeId` null = shared. `note` 3–300. A receipt goes as a multipart upload; the app sends none yet (Growtize posts
 * the voucher before it checks the file, so a refused file followed by a retry would post twice).
 */
export type RecordExpenseBody = Keyed & {
  amount: string;
  headId: number;
  paidFromAccountId: number | null;
  ownerLenderAccountId: number | null;
  storeId: number | null;
  date: string;
  note: string;
};

export const getExpenses = (month: string, store: ExpenseStore) =>
  api.get<Expenses>(`${P}/expenses`, { query: { month, store: store ?? undefined }, demo: () => demo.expenses(month, store) });

/** `documentId` null with `warning` when a receipt was sent but could not be kept; the expense stands (change 42). */
export type RecordExpenseAnswer = { entryId: number; documentId: number | null; warning: string | null };
/** A receipt picked on the phone: PDF, JPG, PNG or WebP, at most 5 MB (§8.3). */
export type ReceiptFile = { uri: string; name: string; type: string };
export const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

/** §8.3 multipart: `data` is the JSON body as text, `receipt` the file. */
export function expenseForm(b: RecordExpenseBody | PayBody, receipt: ReceiptFile): FormData {
  const f = new FormData();
  f.append('data', JSON.stringify(b));
  // React Native's FormData takes { uri, name, type } for a file on the phone
  f.append('receipt', receipt as unknown as Blob);
  return f;
}

/** **F key**. With a receipt the call is multipart; Growtize checks the file before anything is posted (change 42). */
export const recordExpense = (b: RecordExpenseBody, receipt: ReceiptFile | null = null) =>
  api.post<RecordExpenseAnswer>(`${P}/expenses`, receipt ? expenseForm(b, receipt) : b, { demo: () => demo.recordExpense(b, receipt) });

/* ------------------------------------------------------------------ 8.11 I paid something and Payments to OK */

/**
 * §8.11 (growtize-node #197, 65a80519): the portal's simplified Money, `money: edit` routes under /money/pay (not
 * /owner/money), bearer allowed. Only an owner signs in to Pulse (§1), so every payment saved from the app is posted at
 * once (`waiting: false`); staff's payments wait for an owner's OK in Payments to OK.
 */
const PAY = '/money/pay';

/**
 * `expense`: paid to one of its `accounts` (two or more: ask "Which `noun`?"); `supplier_bill`: pay it from Dues;
 * `salary`: from Advances; `other`: any of `otherAccounts`, sent with `categoryId: null`.
 */
export type PayKind = 'expense' | 'supplier_bill' | 'salary' | 'other';
/** `usual`: the last amount paid to the account; `description`: a line under the choice (e.g. what it covers). */
export type PayChoice = { id: number; name: string; usual: string | null; description?: string | null };
/** A meter (migration 545): what a payment is made against, posting to `accountId`; `usual` is its own last payment. */
export type PayRef = { id: number; accountId: number; label: string; description: string | null; usual: string | null };
/**
 * `paysBills` (migration 541, Purchasing): this system's bills are paid on the website; `unpaidBills` lists them.
 * `refs` (545): when there are any, Which one? lists them instead of the accounts. Both optional for an older server.
 */
export type PayCategory = { id: number; label: string; kind: PayKind; noun: string | null; paysBills?: boolean; accounts: PayChoice[]; refs?: PayRef[] };
/** A bill still to pay (growtize-node money/pay.ts UnpaidBill): `left` = total − paid. */
export type UnpaidBill = { id: number; code: string; supplier: string; billDate: string; supplierRef: string | null; total: string; paid: string; left: string };
export type PayForm = { categories: PayCategory[]; payFrom: IdName[]; stores: IdName[]; otherAccounts: IdName[]; unpaidBills?: UnpaidBill[]; waitsForOwner: boolean };

/**
 * The account a payment goes to (as the portal's PaySomething): with meters, the chosen meter's account (none until one
 * is chosen); one account, that one; several, the picked one. `other` categories pick from `otherAccounts`.
 */
export function payTarget(cat: PayCategory, picked: number, refId: number): { accountId: number; refId: number | null } {
  const refs = cat.kind === 'expense' ? (cat.refs ?? []) : [];
  if (refs.length) {
    const r = refs.find((x) => x.id === refId);
    return { accountId: r?.accountId ?? 0, refId: r?.id ?? null };
  }
  return { accountId: cat.kind === 'expense' && cat.accounts.length === 1 ? cat.accounts[0]!.id : picked, refId: null };
}

/** "Internet – StormFiber" under its category reads "StormFiber". */
export const choiceName = (name: string) => name.replace(/^.* – /, '');

/**
 * `storeId` null = shared; `note` optional (at most 300). `key` (8–64, growtize-node #200, a95bbc65): the same key and
 * request answers the first answer, so a retry after a lost connection never posts twice (as §8.3).
 */
export type PayBody = Keyed & {
  categoryId: number | null;
  accountId: number;
  /** the meter it was paid against (545); its label goes on the voucher */
  refId?: number | null;
  paidFromAccountId: number;
  storeId: number | null;
  amount: string;
  date: string;
  note: string;
};
/** `warning`: the payment stands but the receipt was not kept. */
export type PayAnswer = { entryId: number; waiting: boolean; warning: string | null };

export type WaitingPayment = {
  entryId: number;
  code: string;
  date: string;
  account: string;
  paidFrom: string | null;
  /** 'Shared' when it is for every store */
  store: string;
  amount: string;
  note: string;
  askedBy: string | null;
  askedAt: string;
  hasReceipt: boolean;
  sentBack: { note: string; at: string } | null;
  version: number;
};

export const getPayForm = () => api.get<PayForm>(PAY, { demo: () => demo.payForm() });
/** "+ Add another" under Which one?: a new account named "<first> – <name>" (2–80). 409 when the name is taken. */
export const addPayChoice = (categoryId: number, name: string) =>
  api.post<IdName>(`${PAY}/choices`, { categoryId, name }, { demo: () => demo.addPayChoice(categoryId, name) });
/** **F**. With a receipt the call is multipart; Growtize checks the file before anything is written. */
export const recordPayment = (b: PayBody, receipt: ReceiptFile | null = null) =>
  api.post<PayAnswer>(PAY, receipt ? expenseForm(b, receipt) : b, { demo: () => demo.recordPayment(b, receipt) });

/** Oldest first: every payment staff recorded that waits for an owner's OK. */
export const getWaitingPayments = () => api.get<{ rows: WaitingPayment[] }>(`${PAY}/waiting`, { demo: () => demo.waitingPayments() });
/** **F**. 404 LINE_NOT_FOUND: not waiting any more; 409 VERSION_CONFLICT: changed since it was read. */
export const okPayment = (entryId: number, version: number) =>
  api.post<VersionAnswer>(`${PAY}/waiting/${entryId}/ok`, { version }, { demo: () => demo.okPayment(entryId, version) });
/** `note` 3–300: it stays a draft with the note for the person who recorded it. */
export const sendBackPayment = (entryId: number, note: string) =>
  api.post<{ ok: true }>(`${PAY}/waiting/${entryId}/send-back`, { note }, { demo: () => demo.sendBackPayment(entryId, note) });
/** **F**. OK every waiting payment that has a receipt and was not sent back. */
export const okPaymentsWithReceipts = () =>
  api.post<{ posted: number; failed: { entryId: number; reason: string }[] }>(`${PAY}/waiting/ok-with-receipts`, undefined, { demo: () => demo.okPaymentsWithReceipts() });

/* ------------------------------------------------------------------ 8.4 staff advances */

/** A "Salary payable – <name>" account that salary vouchers credit. `owed`: what the business owes them (negative: they owe). */
export type AdvancePerson = {
  accountId: number;
  name: string;
  salary: string | null;
  takenThisMonth: string;
  leftThisMonth: string | null;
  lastAdvance: { entryId: number; date: string; amount: string } | null;
  owed: string;
};

export type AdvanceLine = {
  entryId: number;
  code: string;
  date: string;
  accountId: number;
  name: string;
  amount: string;
  countedAgainstSalary: string;
  reason: string;
  paidFrom: string | null;
};

export type Advances = { month: string; people: AdvancePerson[]; recent: AdvanceLine[]; payFrom: IdName[] };

/** `reason` 3–300. */
export type PayAdvanceBody = Keyed & { accountId: number; amount: string; fromAccountId: number; date: string; reason: string };
/** `warning`: over what is left of the month's salary, or no salary entered (it is paid all the same). */
export type PayAdvanceAnswer = { entryId: number; countedAgainstSalary: string; warning: string | null };

export const getAdvances = () => api.get<Advances>(`${P}/advances`, { demo: () => demo.advances() });
/** Changes no books (audited). null clears it. */
export const setSalary = (accountId: number, salary: string | null) =>
  api.put<{ accountId: number; salary: string | null }>(`${P}/advances/${accountId}/salary`, { salary }, { demo: () => demo.setSalary(accountId, salary) });
/** **F key**. Settles their open salary dues now, the rest the next salary. */
export const payAdvance = (b: PayAdvanceBody) => api.post<PayAdvanceAnswer>(`${P}/advances`, b, { demo: () => demo.payAdvance(b) });

/* ------------------------------------------------------------------ 8.5 the money to-do */

export type IssueFilter = 'me' | 'staff' | 'courier' | 'statement' | 'all';
export type IssueCounts = Record<IssueFilter, number>;

export type MoneyTodo = {
  issues: IssueCounts;
  /** the oldest ended month still open */
  monthClose: { month: string; blockers: string[] } | null;
  /** dues to pay */
  dues: { overdue: number; overdueAmount: string; thisWeek: number; thisWeekAmount: string; noDate: number };
  /** the active pay-from accounts with "cash" in the name */
  cashCounts: { accountId: number; name: string; lastCountedOn: string | null; daysAgo: number | null }[];
};

export const getMoneyTodo = () => api.get<MoneyTodo>(`${P}/todo`, { demo: () => demo.todo() });

/* ------------------------------------------------------------------ 8.6 money issues */

export type IssueState = 'open' | 'waiting' | 'ready' | 'fixed' | 'not_issue';
export type IssueSource = 'bank' | 'sonic' | 'chat' | 'check' | 'report' | 'other';

export type IssueRow = {
  id: number;
  code: string | null;
  title: string;
  month: string | null;
  amount: string | null;
  source: IssueSource;
  askedOf: string | null;
  question: string | null;
  state: IssueState;
  answered: boolean;
  /** the voucher that fixed it */
  entryId: number | null;
  draftEntryId: number | null;
  version: number;
  updatedAt: string;
};

export type IssueEventKind = 'raised' | 'answer' | 'state' | 'note' | 'fixed' | 'edit';
export type IssuePage = IssueRow & {
  detail: string | null;
  answer: string | null;
  closingNote: string | null;
  createdBy: string | null;
  createdAt: string;
  events: { kind: IssueEventKind; detail: string; by: string | null; at: string }[];
};

/** `people`: everyone ever asked about an issue, for the Ask list. */
export type IssueList = { rows: IssueRow[]; counts: IssueCounts; people: string[] };

export const getIssues = (filter: IssueFilter) => api.get<IssueList>(`${P}/issues`, { query: { filter }, demo: () => demo.issues(filter) });
export const getIssue = (id: number) => api.get<IssuePage>(`${P}/issues/${id}`, { demo: () => demo.issue(id) });
/** `answer` 1–8000. Moves it to ready. */
export const answerIssue = (id: number, answer: string, version: number) =>
  api.post<VersionAnswer>(`${P}/issues/${id}/answer`, { answer, version }, { demo: () => demo.answerIssue(id, answer) });
/** `askedOf` 1–120, `question` 3–600. Moves it to waiting. */
export const askAboutIssue = (id: number, askedOf: string, question: string, version: number) =>
  api.post<VersionAnswer>(`${P}/issues/${id}/ask`, { askedOf, question, version }, { demo: () => demo.askAboutIssue(id, askedOf, question) });
/** **F**. `note` 3–600. Closes it as not an issue. */
export const dismissIssue = (id: number, note: string, version: number) =>
  api.post<VersionAnswer>(`${P}/issues/${id}/dismiss`, { note, version }, { demo: () => demo.dismissIssue(id, note) });

/* ------------------------------------------------------------------ 8.7 closing a month */

export type MonthCheck = {
  month: string;
  closed: boolean;
  version: number;
  ended: boolean;
  earlierOpen: string[];
  drafts: number;
  openIssues: number;
  /** bank and wallet accounts that moved money in the month with no statement to its last booked day */
  missingStatements: string[];
  blockers: string[];
  /** every blocker is one a reason may close over (open issues, missing statements) */
  canCloseWithReason: boolean;
};

export const REASON_MIN = 5;
export const REASON_MAX = 300;

export const getMonth = (month: string) => api.get<MonthCheck>(`${P}/months/${month}`, { demo: () => demo.month(month) });
/** **F**. With blockers, only when `canCloseWithReason`, with a reason of 5–300. */
export const closeMonth = (month: string, version: number, reason: string | null) =>
  api.post<VersionAnswer>(`${P}/months/${month}/close`, { version, reason }, { demo: () => demo.closeMonth(month, reason) });
/** **F**. A reason of 5–300. */
export const reopenMonth = (month: string, version: number, reason: string) =>
  api.post<VersionAnswer>(`${P}/months/${month}/reopen`, { version, reason }, { demo: () => demo.reopenMonth(month) });

/* ------------------------------------------------------------------ 8.8 dues */

export type DueDirection = 'pay' | 'receive';
export type DueBucket = 'overdue' | 'this_week' | 'next_week' | 'later' | 'no_date';
export const DUE_BUCKETS: DueBucket[] = ['overdue', 'this_week', 'next_week', 'later', 'no_date'];

/** packages/db/src/money/dues.ts Due + bucket and the open issues raised on it. `id` < 0: a supplier bill (paid in the portal). */
export type Due = {
  id: number;
  entryId: number | null;
  code: string | null;
  date: string | null;
  direction: DueDirection;
  /** 'Bill Voucher', 'Salary Voucher', 'Supplier bill', … */
  typeName: string;
  name: string;
  payBy: string | null;
  account: IdName;
  person: string | null;
  adjustAccount: IdName | null;
  amount: string;
  settled: string;
  left: string;
  state: 'to_settle' | 'part' | 'settled' | 'over';
  fromOldSystem: boolean;
  version: number;
  billId?: number;
  bucket: DueBucket;
  issues: { id: number; title: string }[];
};

export type Dues = { rows: Due[]; totals: Record<DueBucket, string>; payFrom: IdName[] };

/** All or part (≤ what is left). `note` up to 200. Answers the voucher and the due's new version (§8 says "the due"). */
export type PayDueBody = Keyed & { amount: string; accountId: number; date: string; note: string; version: number };

export const getDues = (direction: DueDirection) => api.get<Dues>(`${P}/dues`, { query: { direction }, demo: () => demo.dues(direction) });
/** **F key**. A supplier bill (id < 0) is refused (409): it is paid in the portal. */
export const payDue = (id: number, b: PayDueBody) =>
  api.post<{ entryId: number; version: number }>(`${P}/dues/${id}/pay`, b, { demo: () => demo.payDue(id, b) });

/** A supplier bill is paid in the portal (Purchasing › Bills). */
export const isSupplierBill = (d: Pick<Due, 'id'>) => d.id < 0;

/* ------------------------------------------------------------------ 8.9 count the cash */

export type CashCountRow = {
  id: number;
  countedOn: string;
  counted: string;
  /** the books at the end of that day */
  book: string;
  /** counted − book */
  difference: string;
  countedBy: string | null;
  note: string | null;
  /** the money issue a difference raised */
  issueId: number | null;
};

/** `balance`: the cash book's money in − out (a count's `book` is the ledger at the end of its day). */
export type CashCount = { account: IdName; accounts: IdName[]; balance: string; counts: CashCountRow[] };
export type CashCountBody = { accountId: number; countedOn: string; counted: string; countedBy?: string | null; note?: string | null };

/** `account` defaults to the first pay-from account, cash first. */
export const getCashCount = (account?: number) =>
  api.get<CashCount>(`${P}/cash-count`, { query: { account }, demo: () => demo.cashCount(account) });
/** Posts nothing: a difference raises a money issue. No fingerprint. */
export const saveCashCount = (b: CashCountBody) => api.post<CashCountRow>(`${P}/cash-count`, b, { demo: () => demo.saveCashCount(b) });

/* ------------------------------------------------------------------ 8.10 send money and money out of the LogiPay wallet */

/**
 * §8.10 (growtize-node d18b026d, PR #192). Every route answers 409 "The LogiPay wallet is not set up." / "Connect the
 * LogiPay wallet with your PIN first …" while the wallet cannot pay: the screens show that text and send the owner to
 * the portal. 502 COURIER_UNAVAILABLE: LogiPay did not answer; trying again is safe.
 */

/** `own`: the owner's own bank (no account to book to). `payable: false` cannot be picked; `why` says why. */
export type Beneficiary = { id: number; title: string; bank: string; account: string; own: boolean; payable: boolean; why: string | null };
/** `balance`: what the wallet can pay now. `bookTo`: the accounts a payment can be booked to. `vendors`: the suppliers whose bills a payment can pay (13-12-2026). */
export type Beneficiaries = { rows: Beneficiary[]; balance: string | null; bookTo: IdName[]; vendors: IdName[] };
/** One of a vendor's bills still to pay, oldest first (`left` = total − paid). */
export type VendorBill = { id: number; code: string; supplier: string; billDate: string; supplierRef: string | null; total: string; paid: string; left: string };
/** At most this many bills in one payment (Growtize: billIds 1–60). */
export const BILLS_MAX = 60;

/** What a payment pays: an account, or a vendor's bills (the ones ticked; none ticked = their oldest first). */
export type PayFor = { kind: 'account'; accountId: number | null } | { kind: 'vendor'; supplierId: number | null; billIds: number[] };
/** The body's part for it, never an account and a vendor together; null until the account or vendor is picked. */
export function payForTarget(v: PayFor): { accountId: number } | { supplierId: number; billIds?: number[] } | null {
  if (v.kind === 'account') return v.accountId === null ? null : { accountId: v.accountId };
  if (v.supplierId === null) return null;
  return v.billIds.length ? { supplierId: v.supplierId, billIds: v.billIds.slice(0, BILLS_MAX) } : { supplierId: v.supplierId };
}
export type SendFee = { fee: string | null; total: string | null };

export type SendStatus = 'code_sent' | 'under_review' | 'sent' | 'paid' | 'failed';
export type SendPayment = {
  id: number;
  status: SendStatus;
  beneficiaryId: number;
  title: string;
  bank: string;
  account: string;
  own: boolean;
  amount: string;
  fee: string | null;
  accountId: number | null;
  accountName: string | null;
  memo: string;
  walletReference: string | null;
  walletStatus: string | null;
  paidAt: string | null;
  voucherId: number | null;
  error: string | null;
  createdAt: string;
};
/**
 * For anyone but `own`, `accountId` or (13-12-2026) `supplierId` with `billIds` (only with a supplier, 1–60), never both;
 * `memo` ≤ 200; `pin`: the transfer PIN (never kept on the phone).
 */
export type SendBody = Keyed & { beneficiaryId: number; amount: string; accountId: number | null; supplierId?: number | null; billIds?: number[] | null; memo: string; pin: string };
export const MEMO_MAX = 200;

/**
 * The transfer PIN (growtize-node #193): 6 digits, asked for every payment as well as the fingerprint. `set: false` →
 * set it first; `lockedUntil` (ISO) → sending is locked after 5 wrong PINs or passwords.
 */
export type SendPin = { set: boolean; lockedUntil: string | null; triesLeft: number };
/** First time: `password` (the Growtize password). To change it: `currentPin` or `password`. */
export type SetPinBody = { pin: string; password?: string; currentPin?: string };
export const PIN_LENGTH = 6;

/** Growtize's own PIN rules, checked here so a typo does not cost a fingerprint or a try. */
export function pinProblem(pin: string): string | null {
  if (!/^\d{6}$/.test(pin)) return 'The transfer PIN is 6 digits.';
  if (/^(\d)\1{5}$/.test(pin)) return 'Choose a PIN that is not all one digit or a run like 123456.';
  const steps = [...pin].slice(1).map((d, i) => Number(d) - Number(pin[i]));
  if (steps.every((x) => x === 1) || steps.every((x) => x === -1)) return 'Choose a PIN that is not all one digit or a run like 123456.';
  return null;
}

/** One press on the in-app PIN keypad: a digit is added (6 at most), `del` takes the last one off. */
export function pressPinKey(pin: string, key: string): string {
  if (key === 'del') return pin.slice(0, -1);
  return /^\d$/.test(key) && pin.length < PIN_LENGTH ? pin + key : pin;
}

export const getSendPin = () => api.get<SendPin>(`${P}/send/pin`, { demo: () => demo.sendPin() });
/** **F1**: a fresh fingerprint for this call. A wrong current PIN or password is a 409 and costs a try. */
export const setSendPin = (b: SetPinBody) => api.post<SendPin>(`${P}/send/pin`, b, { freshFingerprint: true, demo: () => demo.setSendPin(b) });

export const getBeneficiaries = () => api.get<Beneficiaries>(`${P}/send/beneficiaries`, { demo: () => demo.beneficiaries() });
/** A vendor's bills still to pay, oldest first (owner, no fingerprint). */
export const getVendorBills = (supplierId: number) => api.get<VendorBill[]>(`${P}/send/vendors/${supplierId}/bills`, { demo: () => demo.vendorBills(supplierId) });
export const getSendFee = (beneficiaryId: number, amount: string) =>
  api.get<SendFee>(`${P}/send/fee`, { query: { beneficiaryId, amount }, demo: () => demo.sendFee(beneficiaryId, amount) });
/** **F key**, a fresh fingerprint every time: the wallet texts the owner a code (`code_sent`); the same key answers the same payment. */
export const sendMoney = (b: SendBody) => api.post<SendPayment>(`${P}/send`, b, { freshFingerprint: true, demo: () => demo.sendMoney(b) });
/** **F**, a fresh fingerprint every time: `code` as texted (4–8 digits). A wrong code is a 409 and stays `code_sent`. Never keep the code. */
export const confirmSend = (id: number, code: string) =>
  api.post<SendPayment>(`${P}/send/${id}/confirm`, { code }, { freshFingerprint: true, demo: () => demo.confirmSend(id, code) });
export const getSendPayment = (id: number) => api.get<SendPayment>(`${P}/send/${id}`, { demo: () => demo.sendPayment(id) });

/** 4–8 digits, as the wallet texts it. */
export const isSendCode = (s: string) => /^\d{4,8}$/.test(s.trim());

export type PayoutKind = 'self' | 'growtize' | 'outside';
export type PayoutState = 'booked' | 'to_book' | 'not_booked' | 'on_its_way' | 'failed' | 'before_start';
/** One payment out of the wallet; `txnId` null = sent from Growtize, not on the Statement yet. */
export type Payout = {
  /** numbers in Growtize (LogipayPayoutView) */
  txnId: number | null;
  transferId: number | null;
  at: string;
  kind: PayoutKind;
  to: string;
  detail: string;
  amount: string;
  state: PayoutState;
  voucherId: number | null;
  bookedTo: string | null;
  note: string | null;
};
/** `total` counts Statement lines only; `toBook`: payments made in the wallet still to book. */
export type PaymentsOut = { rows: Payout[]; page: number; size: number; total: number; toBook: number };
/** Exactly one of `accountId` and `supplierId` (with `billIds`, or else the vendor's oldest bills first; 13-12-2026). */
export type BookPayoutBody = Keyed & { accountId?: number; supplierId?: number; billIds?: number[] | null; memo: string | null };

export const getPaymentsOut = (page = 1) => api.get<PaymentsOut>(`${P}/payments-out`, { query: { page }, demo: () => demo.paymentsOut(page) });
/** **F key**, only for `state: "to_book"`: a posted Payment Voucher, that account ← the wallet. */
export const bookPayout = (txnId: number, b: BookPayoutBody) =>
  api.post<{ voucherId: number }>(`${P}/payments-out/${txnId}/book`, b, { demo: () => demo.bookPayout(txnId, b) });
