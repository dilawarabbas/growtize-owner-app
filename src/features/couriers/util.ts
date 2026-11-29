import type { CourierPayment, Outcome, ParcelStatus } from '@/api/couriers';
import { date, time, toNumber } from '@/lib/format';
import { storeName } from '@/lib/stores';
import { ApiError } from '@/api/client';
import type { Tone } from '@/ui/theme';

/* ---------- Pakistan days ---------- */

const PK_OFFSET_MS = 5 * 3600_000; // Asia/Karachi is UTC+5 all year
const DAY_MS = 86_400_000;

/** Today's Pakistan day as YYYY-MM-DD, or `days` from it. */
export function pkDay(days = 0, from: Date = new Date()): string {
  return new Date(from.getTime() + PK_OFFSET_MS + days * DAY_MS).toISOString().slice(0, 10);
}

/** "2026-11-29" → "29-11-2026" */
export function ymdToDmy(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : ymd;
}

/** "29-11-2026" (also 29/11/2026, 29.11.2026, 1-2-2026) → "2026-11-29", or null when it is not a real day. */
export function dmyToYmd(dmy: string): string | null {
  const m = /^\s*(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\s*$/.exec(dmy);
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  const y = Number(m[3]);
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Whole days from one YYYY-MM-DD to another. */
export function daysBetween(fromYmd: string, toYmd: string): number {
  return Math.round((Date.parse(toYmd + 'T00:00:00Z') - Date.parse(fromYmd + 'T00:00:00Z')) / DAY_MS);
}

/** A YYYY-MM-DD `n` days later (or earlier). */
export function addDays(ymd: string, n: number): string {
  return new Date(Date.parse(ymd + 'T00:00:00Z') + n * DAY_MS).toISOString().slice(0, 10);
}

/** The Pakistan day an instant falls on. */
export function pkDayOf(iso: string): string {
  return pkDay(0, new Date(iso));
}

/** "Today 14:22", "Yesterday 10:30", "24-11 08:15" */
export function when(iso: string | null | undefined): string {
  if (!iso) return '–';
  const d = pkDayOf(iso);
  if (d === pkDay(0)) return `Today ${time(iso)}`;
  if (d === pkDay(-1)) return `Yesterday ${time(iso)}`;
  return `${date(iso).slice(0, 5)} ${time(iso)}`;
}

/** "today 15:28", or "27-11-2026" */
export function createdWhen(iso: string): string {
  return pkDayOf(iso) === pkDay(0) ? `today ${time(iso)}` : date(iso);
}

export const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** A percentage, with one decimal only when Growtize sends one. */
export function pctText(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–';
  return `${Number.isInteger(v) ? v : v.toFixed(1)}%`;
}

/** "+1.4 pts" / "−0.6 pts" */
export function pts(now: number | null | undefined, before: number | null | undefined): string | null {
  if (now === null || now === undefined || before === null || before === undefined) return null;
  const d = Math.round((now - before) * 10) / 10;
  return `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} pts`;
}

/* ---------- money typed by the owner ---------- */

/** "486,200" / "486200.5" → paisa (whole), or null when it is not an amount. */
export function toPaisa(s: string): number | null {
  const t = s.replace(/[,\s]/g, '').replace(/^Rs\.?/i, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [r, p = ''] = t.split('.');
  return Number(r) * 100 + Number(p.padEnd(2, '0'));
}

/** Decimal text from Growtize → paisa. */
export function decToPaisa(v: string | null | undefined): number {
  return Math.round(toNumber(v) * 100);
}

/** paisa → "486200.00" (what Growtize takes) */
export function paisaToDec(p: number): string {
  return (p / 100).toFixed(2);
}

/** paisa → "Rs 1,200" or "Rs 1,200.50" */
export function rsPaisa(p: number): string {
  const a = Math.abs(p) / 100;
  const s = 'Rs ' + a.toLocaleString('en-US', { minimumFractionDigits: a % 1 ? 2 : 0, maximumFractionDigits: 2 });
  return p < 0 ? '−' + s : s;
}

/** "486200.00" → "486,200" for an input's starting text */
export function amountInput(v: string): string {
  const p = decToPaisa(v);
  return (p / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/* ---------- phone numbers ---------- */

/**
 * Growtize blanks phone numbers in courier texts; this is a second guard so a Pakistani mobile number never shows
 * (03xx-xxxxxxx, +92 3xx …). Tracking numbers (no leading 0 or +92) are left alone.
 */
export function blankPhones(text: string): string {
  return text.replace(/(?:\+92|0092|\b0)[\s-]?3\d{2}[\s-]?\d{7}\b/g, '••••');
}

/* ---------- parcel statuses ---------- */

export const PARCEL_STATUSES: { key: ParcelStatus; label: string; short: string; tone: Tone }[] = [
  { key: 'in_transit', label: 'In transit', short: 'In transit', tone: 'info' },
  { key: 'out_for_delivery', label: 'Out for delivery', short: 'Out for delivery', tone: 'info' },
  { key: 'coming_back', label: 'Coming back', short: 'Coming back', tone: 'warn' },
  { key: 'no_news', label: 'No news', short: 'No news', tone: 'warn' },
  { key: 'delivered', label: 'Delivered', short: 'Delivered', tone: 'ok' },
  { key: 'returned', label: 'Returned', short: 'Returned', tone: 'bad' },
  { key: 'lost', label: 'Lost', short: 'Lost', tone: 'bad' },
  { key: 'unknown', label: 'Unknown', short: 'Unknown', tone: 'muted' },
];

export function statusInfo(s: ParcelStatus) {
  return PARCEL_STATUSES.find((x) => x.key === s) ?? PARCEL_STATUSES[PARCEL_STATUSES.length - 1]!;
}

export function isParcelStatus(v: unknown): v is ParcelStatus {
  return typeof v === 'string' && PARCEL_STATUSES.some((s) => s.key === v);
}

/* ---------- outcomes ---------- */

export const OUTCOME: Record<Outcome, { label: string; tone: Tone }> = {
  delivered: { label: 'Delivered', tone: 'ok' },
  returned: { label: 'Returned to us', tone: 'bad' },
  lost: { label: 'Lost', tone: 'warn' },
};

export function outcomeNote(o: Outcome, courier: string): string {
  if (o === 'delivered') return 'Orders close as delivered.';
  if (o === 'returned') return 'Orders close as returned; stock goes back after the parcel is checked.';
  return `Check before applying: a claim goes to ${courier}.`;
}

/** The Parcels status that shows a group's parcels. */
export const OUTCOME_STATUS: Record<Outcome, ParcelStatus> = { delivered: 'delivered', returned: 'returned', lost: 'lost' };

/* ---------- courier payments ---------- */

/** The pill for a payment: Expected / Due today / Due tomorrow / Late / Received. */
export function paymentPill(p: CourierPayment): { label: string; tone: Tone } {
  if (p.status === 'received') return { label: 'Received', tone: 'ok' };
  if (p.status === 'late') return { label: 'Late', tone: 'bad' };
  const d = daysBetween(pkDay(0), p.dueOn);
  if (d < 0) return { label: 'Late', tone: 'bad' };
  if (d === 0) return { label: 'Due today', tone: 'warn' };
  if (d === 1) return { label: 'Due tomorrow', tone: 'warn' };
  return { label: 'Expected', tone: 'warn' };
}

/** "Created today 15:28 · due in your bank by 01-12-2026" / "Received 28-11-2026 into HBL · marked by …" */
export function paymentLine(p: CourierPayment): string {
  if (p.received) {
    const diff = decToPaisa(p.received.amount) - decToPaisa(p.amount);
    return `Received ${ymdToDmy(p.received.on)} into ${p.received.account} · ${diff ? `amount differed by ${rsPaisa(Math.abs(diff))}` : `marked by ${p.received.by}`}`;
  }
  const created = createdWhen(p.createdAt);
  return pkDayOf(p.createdAt) === pkDay(0) ? `Created ${created} · due in your bank by ${ymdToDmy(p.dueOn)}` : `Created ${created} · due by ${ymdToDmy(p.dueOn)}`;
}

/** A parcel's store, whether Growtize sends its id or its name. */
export function storeLabel(v: number | string | null | undefined): string {
  return typeof v === 'number' ? storeName(v) : (v ?? '–');
}

/** The words for a failed money action; a refused fingerprint has its own. */
export function actionError(e: unknown): string {
  if (e instanceof ApiError && e.code === 'FINGERPRINT_FAILED') return 'Fingerprint not confirmed, try again.';
  if (e instanceof ApiError && e.code === 'NETWORK') return 'No connection. Nothing was changed; try again.';
  return (e as Error | undefined)?.message || 'Something went wrong. Try again.';
}
