import type { CourierPayment, CourierPaymentOrder, Outcome, ParcelStatus } from '@/api/couriers';
import { date, rs, time, toNumber } from '@/lib/format';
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

/* ---------- courier payments (contract §4) ---------- */

/** The pill for a payment: Expected / Late (still expected `overdueDays` after the courier's day) / Disputed / Received. */
export function paymentPill(p: Pick<CourierPayment, 'status' | 'overdue'>): { label: string; tone: Tone } {
  if (p.status === 'received') return { label: 'Received', tone: 'ok' };
  if (p.status === 'disputed') return { label: 'Disputed', tone: 'bad' };
  if (p.overdue) return { label: 'Late', tone: 'bad' };
  return { label: 'Expected', tone: 'warn' };
}

/** "today" or "27-11-2026" for a YYYY-MM-DD */
export function dayWords(ymd: string): string {
  if (ymd === pkDay(0)) return 'today';
  if (ymd === pkDay(-1)) return 'yesterday';
  return ymdToDmy(ymd);
}

/** The day an expected payment turns Late: the courier's day plus `overdueDays`. */
export function lateAfter(p: Pick<CourierPayment, 'issuedOn'>, overdueDays: number): string | null {
  return p.issuedOn ? addDays(p.issuedOn, overdueDays) : null;
}

/** The money a payment is about: what came in once marked, else what the courier says it paid (null: it does not say). */
export function paymentAmount(p: Pick<CourierPayment, 'amount' | 'received'>): string | null {
  return p.received?.amount ?? p.amount;
}

/**
 * "Sonic paid today · expected in your bank by 04-12-2026", "Received 28-11-2026 into HBL · ref FT26330551",
 * "Rs 454,500 came in 23-11-2026 into HBL · waits for a decision in the portal"
 */
export function paymentLine(p: Pick<CourierPayment, 'courier' | 'issuedOn' | 'status' | 'overdue' | 'received'>, overdueDays: number): string {
  const r = p.received;
  const into = r?.bank ? ` into ${r.bank}` : '';
  if (p.status === 'received') return `Received${r?.on ? ` ${ymdToDmy(r.on)}` : ''}${into}${r?.bankRef ? ` · ref ${r.bankRef}` : ''}`;
  if (p.status === 'disputed') return `${r?.amount ? rs(r.amount) : 'Another amount'} came in${r?.on ? ` ${ymdToDmy(r.on)}` : ''}${into} · waits for a decision in the portal`;
  if (!p.issuedOn) return `${p.courier} gave no day for it`;
  const late = lateAfter(p, overdueDays)!;
  if (p.overdue) return `${p.courier} paid ${dayWords(p.issuedOn)} · ${plural(daysBetween(p.issuedOn, pkDay(0)), 'day')} ago, not marked received`;
  return `${p.courier} paid ${dayWords(p.issuedOn)} · expected in your bank by ${ymdToDmy(late)}`;
}

/** The words for a failed money action; a refused fingerprint has its own. */
export function actionError(e: unknown): string {
  if (e instanceof ApiError && e.code === 'FINGERPRINT_FAILED') return 'Fingerprint not confirmed, try again.';
  if (e instanceof ApiError && e.code === 'NETWORK') return 'No connection. Nothing was changed; try again.';
  return (e as Error | undefined)?.message || 'Something went wrong. Try again.';
}

/**
 * A payment's orders as parcels: orders sharing a tracking number are one parcel, whose `courierPaid` (Growtize repeats
 * the whole parcel's amount on each of its orders) is compared once with the orders' totals (what the courier collects).
 * `diff` is courierPaid − total in paisa, null when the courier gives no amount. An order with no tracking is its own parcel.
 */
export function payoutParcels(orders: CourierPaymentOrder[]): { key: string; orderIds: number[]; total: number; courierPaid: number | null; diff: number | null }[] {
  const out = new Map<string, { key: string; orderIds: number[]; total: number; courierPaid: number | null; diff: number | null }>();
  for (const o of orders) {
    const key = o.tracking ? `t:${o.tracking}` : `o:${o.orderId}`;
    const g = out.get(key) ?? { key, orderIds: [], total: 0, courierPaid: o.courierPaid === null ? null : decToPaisa(o.courierPaid), diff: null };
    g.orderIds.push(o.orderId);
    g.total += decToPaisa(o.total);
    out.set(key, g);
  }
  return [...out.values()].map((g) => ({ ...g, diff: g.courierPaid === null ? null : g.courierPaid - g.total }));
}
