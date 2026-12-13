import type { Today } from '../owner';

/** A Pakistan day n days ago, as YYYY-MM-DD (the courier payments' own demo uses the same days). */
const daysAgo = (n: number) => new Date(Date.now() + 5 * 3_600_000 - n * 86_400_000).toISOString().slice(0, 10);

/** Sample data from the design canvas. Not real figures. Store 3 shows Today without a cash forecast (cash: null). */
const all: Today = {
  asOf: new Date().toISOString(),
  sales: {
    today: { orders: 186, sales: '412300.00', avgOrder: '2217.00' },
    sameWeekdayLastWeek: { orders: 171, sales: '368100.00' },
    byHour: [2, 1, 1, 0, 0, 1, 2, 4, 7, 10, 12, 14, 13, 15, 16, 9, 0, 0, 0, 0, 0, 0, 0, 0].map((v, hour) => ({
      hour,
      today: String(v * 3200),
      lastWeek: String([2, 1, 0, 0, 1, 1, 2, 3, 6, 9, 10, 11, 12, 13, 12, 14, 13, 12, 11, 10, 8, 6, 4, 3][hour]! * 3200),
    })),
    month: { sales: '9840000.00', orders: 5412, target: '22000000.00', targetSales: '8900000.00', paceTarget: '9225806.45', neededPerDay: '689473.68' },
  },
  approvals: { count: 8, total: '5080.00', oldestHours: 3 },
  operations: { toVerify: 42, toPack: 63, toBook: 18, oldestHours: { toVerify: 2, toPack: 5, toBook: 1 }, onHold: 9, notResponding: 14, stuckOverADay: 5 },
  couriers: { deliveredPct: 86, returnedPct: 9, silent: 37, codOwed: '1260000.00', codOver15Days: '180000.00' },
  courierPayments: {
    expectedTotal: '618650.00',
    // the same three as Couriers › Payments' demo: one gave no amount, so the total adds two
    count: 3,
    overdue: 1,
    items: [
      { id: 39, courier: 'CourierManager', amount: null, issuedOn: daysAgo(7), overdue: true },
      { id: 40, courier: 'Leopards', amount: '132450.00', issuedOn: daysAgo(2), overdue: false },
      { id: 41, courier: 'Sonic', amount: '486200.00', issuedOn: daysAgo(0), overdue: false },
    ],
  },
  market: { belowCost: 6, roomToRaise: 14, toReview: 9 },
  cash: { total: '2310000.00', firstShortDay: null, billsDueThisWeek: '420000.00' },
  alertsUnread: 3,
};

const share: Record<number, number> = { 1: 0.82, 2: 0.12, 3: 0.06 };

export function demoToday(store: number | null): Today {
  if (!store) return { ...all, asOf: new Date().toISOString() };
  const f = share[store] ?? 1;
  const m = (s: string) => (Number(s) * f).toFixed(2);
  return {
    ...all,
    asOf: new Date().toISOString(),
    sales: {
      ...all.sales,
      today: { orders: Math.round(all.sales.today.orders * f), sales: m(all.sales.today.sales), avgOrder: all.sales.today.avgOrder },
      sameWeekdayLastWeek: { orders: Math.round(all.sales.sameWeekdayLastWeek.orders * f), sales: m(all.sales.sameWeekdayLastWeek.sales) },
      byHour: all.sales.byHour.map((h) => ({ hour: h.hour, today: m(h.today), lastWeek: m(h.lastWeek) })),
      month: { ...all.sales.month, sales: m(all.sales.month.targetSales!), orders: Math.round(all.sales.month.orders * f), target: m(all.sales.month.target!), targetSales: m(all.sales.month.targetSales!), paceTarget: m(all.sales.month.paceTarget!), neededPerDay: m(all.sales.month.neededPerDay!) },
    },
    cash: store === 3 ? null : all.cash,
  };
}
