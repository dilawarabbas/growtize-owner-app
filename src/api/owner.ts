import { api } from './client';
import { demoToday } from './demo/today';

/**
 * GET /owner/today?store= — the Today screen in one call (docs/prompts/GROWTIZE-PULSE-APIS.md §2).
 * Money is decimal text, as everywhere in Growtize.
 */
export type Today = {
  asOf: string;
  sales: {
    today: { orders: number; sales: string; avgOrder: string };
    sameWeekdayLastWeek: { orders: number; sales: string };
    byHour: { hour: number; today: string; lastWeek: string }[];
    month: { sales: string; orders: number; target: string | null; paceTarget: string | null; neededPerDay: string | null };
  };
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
  couriers: { deliveredPct: number; returnedPct: number; silent: number; codOwed: string; codOver14Days: string };
  /** null until Growtize's courier-payments service is merged (contract §2) */
  courierPayments: { expectedTotal: string; count: number; items: { courier: string; amount: string; dueOn: string }[] } | null;
  market: { belowCost: number; roomToRaise: number; toReview: number };
  cash: { total: string; firstShortDay: string | null; billsDueThisWeek: string };
  alertsUnread: number;
};

export const getToday = (store?: number | null) => api.get<Today>('/owner/today', { query: { store }, demo: () => demoToday(store ?? null) });
