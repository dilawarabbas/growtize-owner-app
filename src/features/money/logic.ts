import type { CloseCheck, IssueList, IssueRow, IssueState, IssueTab } from '@/api/money';
import type { Tone } from '@/ui/theme';
import { REASON_MAX, REASON_MIN } from '@/api/money';

/** Whole rupees throughout: these are for what the screens say, never for what is sent. */

/** What is left of a salary after the advances taken and this one; `low` under half, `beyond` when it goes past it. */
export function advanceLeft(salary: number, taken: number, amount: number): { left: number; low: boolean; beyond: boolean } {
  const raw = salary - taken - amount;
  const left = Math.max(0, raw);
  return { left, low: left < salary / 2, beyond: raw < 0 };
}

/** A person on Salary advances: how much of the salary is taken (%), whether that is half or more, and what is left. */
export function staffLine(salary: number, owed: number): { pct: number; high: boolean; left: number } {
  const pct = salary ? Math.round((owed / salary) * 100) : 0;
  return { pct, high: pct >= 50, left: Math.max(0, salary - owed) };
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

/** A tab of Money issues: its rows, its count, and whether the count is more than the rows listed. */
export function issuesFor(list: IssueList, tab: IssueTab | 'all'): { rows: IssueRow[]; total: number; more: boolean } {
  const rows = tab === 'all' ? list.rows : list.rows.filter((r) => r.tab === tab);
  const total = list.counts[tab];
  return { rows, total, more: rows.length < total };
}

/**
 * Closing a month: any `stop` blocks it outright; closing over `warn` checks needs the owner's reason (5–300 characters,
 * kept with the close).
 */
export function closeState(checks: CloseCheck[], reason: string): { blocked: boolean; needsReason: boolean; reasonOk: boolean; canClose: boolean } {
  const blocked = checks.some((c) => c.state === 'stop');
  const needsReason = checks.some((c) => c.state !== 'ok');
  const n = reason.trim().length;
  const reasonOk = n >= REASON_MIN && reason.length <= REASON_MAX;
  return { blocked, needsReason, reasonOk, canClose: !blocked && (!needsReason || reasonOk) };
}

/** How a money issue's state shows. */
export const ISSUE_STATE: Record<IssueState, { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'bad' },
  ready: { label: 'Ready to fix', tone: 'info' },
  waiting: { label: 'Waiting', tone: 'warn' },
};
