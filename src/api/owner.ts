import { api } from './client';
import { demoToday } from './demo/today';

/**
 * GET /owner/today?store= — the Today screen in one call (contract §2, change 23).
 * Money is decimal text, as everywhere in Growtize.
 */
export type Today = {
  asOf: string;
  sales: {
    /** avgOrder null with no order yet */
    today: { orders: number; sales: string; avgOrder: string | null };
    /** the same weekday last week, up to the current hour (so far against so far) */
    sameWeekdayLastWeek: { orders: number; sales: string };
    byHour: { hour: number; today: string; lastWeek: string }[];
    /**
     * target, paceTarget and neededPerDay are null with no target set (§6). targetSales (13-12-2026): the month's sales of
     * the stores with a target, null with none; compare the target with it, never with sales (every store chosen).
     */
    month: { sales: string; orders: number; target: string | null; targetSales: string | null; paceTarget: string | null; neededPerDay: string | null };
  };
  /** the inbox: every card, the money kinds' total, the oldest card's age */
  approvals: { count: number; total: string; oldestHours: number | null };
  operations: {
    toVerify: number;
    toPack: number;
    toBook: number;
    oldestHours: { toVerify: number | null; toPack: number | null; toBook: number | null };
    onHold: number;
    notResponding: number;
    stuckOverADay: number;
  };
  /** this month; codOver15Days: of the COD owed, what is owed over 15 days (the ageing buckets 16+) */
  couriers: { deliveredPct: number; returnedPct: number; silent: number; codOwed: string; codOver15Days: string };
  /** every store's expected courier payments (a courier's money is the company's), the 5 oldest */
  courierPayments: {
    expectedTotal: string;
    count: number;
    overdue: number;
    /** amount: what the courier says it paid (null when it does not say); issuedOn: the courier's day */
    items: { id: number; courier: string; amount: string | null; issuedOn: string | null; overdue: boolean }[];
  } | null;
  /** belowCost (13-12-2026): our sizes priced under their full cost */
  market: { belowCost: number; roomToRaise: number; toReview: number };
  /** null when the cash forecast cannot be worked out; firstShortDay null with no short day in its 30 days */
  cash: { total: string; firstShortDay: string | null; billsDueThisWeek: string } | null;
  alertsUnread: number;
};

export const getToday = (store?: number | null) => api.get<Today>('/owner/today', { query: { store }, demo: () => demoToday(store ?? null) });
