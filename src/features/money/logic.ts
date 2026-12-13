import type { Cash, DueBucket, IssueFilter, IssueState, MonthCheck, MoneyTodo, ReceiptFile } from '@/api/money';
import { toNumber } from '@/lib/format';
import type { Tone } from '@/ui/theme';
import { REASON_MAX, REASON_MIN, RECEIPT_MAX_BYTES, RECEIPT_TYPES } from '@/api/money';

/** Whole rupees throughout: these are for what the screens say, never for what is sent. */

/** What is left of a month's salary after this advance; `beyond` when it goes past it. null with no salary entered. */
export function advanceLeft(left: number | null, amount: number): { left: number; beyond: boolean } | null {
  if (left === null) return null;
  const raw = left - amount;
  return { left: Math.max(0, raw), beyond: raw < 0 };
}

/** A person on Salary advances: how much of the salary is taken this month (%), and whether that is half or more. */
export function staffLine(salary: number | null, taken: number): { pct: number; high: boolean } | null {
  if (!salary) return null;
  const pct = Math.round((taken / salary) * 100);
  return { pct, high: pct >= 50 };
}

/** An account's balance after paying `amount` from it. */
export function afterPaying(balance: number, amount: number): { enough: boolean; after: number } {
  return { enough: balance >= amount, after: balance - amount };
}

/** A cash count against the books; null before anything is typed. */
export function countResult(books: number, counted: number | null): { kind: 'match' | 'short' | 'over'; diff: number } | null {
  if (counted === null) return null;
  const d = counted - books;
  return { kind: d === 0 ? 'match' : d < 0 ? 'short' : 'over', diff: Math.abs(d) };
}

/** A bar's width (%) against the largest, one decimal. */
export function barPct(value: number, max: number): number {
  return max > 0 ? Math.round((value / max) * 1000) / 10 : 0;
}

/**
 * Closing a month (Growtize decides; this mirrors its rule for the button): closed or no blockers → close as it is;
 * blockers a reason may close over → a reason of 5–300 characters; any other blocker (drafts, an earlier open month, a
 * month not ended) → cannot close here.
 */
export function closeState(m: Pick<MonthCheck, 'closed' | 'blockers' | 'canCloseWithReason'>, reason: string): { blocked: boolean; needsReason: boolean; reasonOk: boolean; canClose: boolean } {
  const needsReason = m.blockers.length > 0;
  const blocked = m.closed || (needsReason && !m.canCloseWithReason);
  const n = reason.trim().length;
  const reasonOk = n >= REASON_MIN && reason.length <= REASON_MAX;
  return { blocked, needsReason, reasonOk, canClose: !blocked && (!needsReason || reasonOk) };
}

/** How a money issue's state shows. */
export const ISSUE_STATE: Record<IssueState, { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'bad' },
  ready: { label: 'Ready to fix', tone: 'info' },
  waiting: { label: 'Waiting', tone: 'warn' },
  fixed: { label: 'Fixed', tone: 'ok' },
  not_issue: { label: 'Not an issue', tone: 'muted' },
};

/** Days without a count before a cash account is asked to be counted (growtize-node money/home.ts COUNT_AFTER_DAYS). */
export const COUNT_AFTER_DAYS = 3;

/** A cash account is due a count when it has never been counted or not for COUNT_AFTER_DAYS days, as the portal asks. */
export const countDue = (c: MoneyTodo['cashCounts'][number]) => c.daysAgo === null || c.daysAgo >= COUNT_AFTER_DAYS;

/**
 * The money headline: cash and bank (the pay-from accounts) plus the LogiPay wallet as LogiPay reads it. When the wallet's
 * account is itself a pay-from row, LogiPay's balance takes the place of that books row (not added on top: counted twice).
 * A wallet balance not read yet (null) is not counted as Rs 0: the books row stays, or nothing is added.
 */
export function moneyNow(c: Cash): { cashBank: number; wallet: number | null; total: number } {
  const id = c.wallet?.accountId ?? null;
  const walletRow = id === null ? undefined : c.rows.find((r) => r.accountId === id);
  const cashBank = toNumber(c.totals.closing) - (walletRow ? toNumber(walletRow.closing) : 0);
  const wallet = c.wallet?.walletBalance == null ? null : toNumber(c.wallet.walletBalance);
  return { cashBank, wallet, total: cashBank + (wallet ?? (walletRow ? toNumber(walletRow.closing) : 0)) };
}

/** What needs the owner in the books: issues for them, a month to close, dues overdue or this week, cash to count. */
export function todoCount(t: MoneyTodo): number {
  return t.issues.me + (t.monthClose ? 1 : 0) + t.dues.overdue + t.dues.thisWeek + t.cashCounts.filter(countDue).length;
}

/** The Money issues tabs, in order. */
export const ISSUE_TABS: { key: IssueFilter; label: string }[] = [
  { key: 'me', label: 'For you' },
  { key: 'staff', label: 'Waiting on staff' },
  { key: 'courier', label: 'Couriers' },
  { key: 'statement', label: 'Bank statements' },
  { key: 'all', label: 'All' },
];

/** The Dues groups, in Growtize's order. */
export const BUCKET_LABEL: Record<DueBucket, string> = {
  overdue: 'Overdue',
  this_week: 'This week',
  next_week: 'Next week',
  later: 'Later',
  no_date: 'No pay-by date',
};

/** The picked photo as Growtize takes it, or why it cannot be sent. */
export function toReceipt(a: { uri: string; fileName?: string | null; mimeType?: string; fileSize?: number }): ReceiptFile | string {
  const type = a.mimeType ?? 'image/jpeg';
  if (!RECEIPT_TYPES.includes(type)) return 'Use a JPG, PNG or WebP photo.';
  if (a.fileSize !== undefined && a.fileSize > RECEIPT_MAX_BYTES) return 'That photo is over 5 MB. Take it again, a little further away.';
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  return { uri: a.uri, name: a.fileName || `receipt.${ext}`, type };
}
