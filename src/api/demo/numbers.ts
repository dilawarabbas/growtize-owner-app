import type {
  Cancellations,
  CashForecast,
  CodAgeing,
  CourierScorecardReport,
  FunnelDrop,
  FunnelReport,
  ProfitAndLoss,
  ProductSalesReport,
  RealisedFigures,
  RealisedGroup,
  RealisedSummary,
  ReturnGroup,
  ReturnsReport,
  RunningLowList,
  SalesReport,
  SalesRow,
  ScoreBucket,
  SourceRow,
  SourcesReport,
  SpeedReport,
  SpeedRow,
  StaffPerformance,
} from '../numbers';

/** Sample data from the design canvas (Numbers, Profit, Cash, Operations). Not real figures. */

type Query = Record<string, string | number | boolean | null | undefined>;

const STORES = [
  { id: 1, name: 'Pansari' },
  { id: 2, name: 'Organic Kitchen' },
  { id: 3, name: 'Aansa' },
];
/** each store's share of sales and of orders (design: Rs 8.10 m / 1.20 m / 0.54 m; 4,396 / 702 / 314 orders) */
const SALES_SHARE: Record<number, number> = { 1: 0.823, 2: 0.122, 3: 0.055 };
const ORDER_SHARE: Record<number, number> = { 1: 0.812, 2: 0.13, 3: 0.058 };

const DAY_MS = 86_400_000;
const money = (n: number) => (Math.round(n * 100) / 100).toFixed(2);
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));
const storeOf = (query: Query): number | null => (query.store ? Number(query.store) : null);
const shareOf = (query: Query) => {
  const s = storeOf(query);
  return s ? (SALES_SHARE[s] ?? 1) : 1;
};
function daysOf(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`) && out.length < 400; t += DAY_MS) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}
const pkMonth = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 7);
/** how much of a "this month" the range is (to scale monthly figures to 7 days or a year) */
const scaleOf = (query: Query) => daysOf(str(query.from), str(query.to)).length / 29;

/* ---------- sales ---------- */

const NOW = [31, 29, 33, 35, 30, 38, 41, 32, 30, 34, 36, 33, 39, 44, 35, 31, 34, 37, 36, 35, 40, 46, 37, 33, 35, 38, 36, 43, 41];
const PREV = [28, 27, 30, 31, 29, 35, 36, 30, 28, 31, 33, 30, 35, 40, 31, 29, 32, 33, 32, 33, 37, 41, 34, 31, 32, 34, 33, 38, 37];
/** Rs 9.84 m over November's 29 days */
const UNIT = 9_840_000 / NOW.reduce((a, b) => a + b, 0);
const AVG_ORDER = 1818;

function daySales(day: string): number {
  const dom = Number(day.slice(8, 10));
  const arr = day.slice(0, 7) === pkMonth() ? NOW : PREV;
  return (arr[(dom - 1) % arr.length] ?? 30) * UNIT;
}
function row(key: string, sales: number, orders: number): SalesRow {
  return {
    key,
    orders: Math.round(orders),
    sales: money(sales),
    discount: money(sales * 0.03),
    shipping: money(orders * 150),
    delivered: money(sales * 0.74),
    refunded: money(sales * 0.004),
    cameBack: money(sales * 0.07),
    onTheWay: money(sales * 0.15),
    neverClosed: '0.00',
    open: money(sales * 0.04),
  };
}

export function demoSales(query: Query): SalesReport {
  const days = daysOf(str(query.from), str(query.to));
  const store = storeOf(query);
  const ids = store ? [store] : STORES.map((s) => s.id);
  const by = str(query.by) || 'day';
  const rows: SalesRow[] = [];
  let total = 0;
  let totalOrders = 0;
  const perStore = new Map<number, { s: number; o: number }>();
  for (const d of days) {
    const all = daySales(d);
    let daySum = 0;
    let dayOrders = 0;
    for (const id of ids) {
      const s = all * (SALES_SHARE[id] ?? 0);
      const o = (all / AVG_ORDER) * (ORDER_SHARE[id] ?? 0);
      if (by === 'day_store') rows.push(row(`${d}|${id}`, s, o));
      const ps = perStore.get(id) ?? { s: 0, o: 0 };
      perStore.set(id, { s: ps.s + s, o: ps.o + o });
      daySum += s;
      dayOrders += o;
    }
    if (by === 'day') rows.push(row(d, daySum, dayOrders));
    total += daySum;
    totalOrders += dayOrders;
  }
  if (by === 'store') for (const id of ids) rows.push(row(String(id), perStore.get(id)!.s, perStore.get(id)!.o));
  return { rows, total: row('total', total, totalOrders), notSales: Math.round(totalOrders * 0.1), stores: STORES };
}

export function demoSalesProducts(query: Query): ProductSalesReport {
  const f = shareOf(query) * scaleOf(query);
  const list: [number, string, number, number][] = [
    [11, 'Kalonji Oil 100 ml', 1612, 1_110_000],
    [12, 'Honey 500 g', 804, 1_080_000],
    [13, 'Moringa Powder 200 g', 1095, 570_000],
    [14, 'Shilajit Resin 20 g', 198, 480_000],
    [15, 'Desi Ghee 1 kg', 160, 440_000],
  ];
  return { more: false, rows: list.map(([productId, name, qty, amount]) => ({ productId, name, orders: Math.round(qty * f * 0.92), qty: Math.round(qty * f), amount: money(amount * f), weight: null, unit: null })) };
}

function source(key: string, name: string, orders: number, repeatRate: number, cancelRate: number, returnRate: number): SourceRow {
  const stopped = Math.round((orders * cancelRate) / 100);
  const finished = orders - stopped;
  const cameBack = Math.round((finished * returnRate) / 100);
  return {
    key,
    name,
    orders,
    amount: money(orders * AVG_ORDER),
    average: money(AVG_ORDER),
    stopped,
    cancelRate,
    delivered: finished - cameBack,
    cameBack,
    returnRate,
    repeat: Math.round((orders * repeatRate) / 100),
    repeatRate,
  };
}

export function demoSources(query: Query): SourcesReport {
  const n = Math.round(5412 * (storeOf(query) ? (ORDER_SHARE[storeOf(query)!] ?? 1) : 1) * scaleOf(query));
  const rows = [
    source('website', 'Website', Math.round(n * 0.71), 44, 8.1, 8.6),
    source('phone', 'Phone order', Math.round(n * 0.18), 53, 12.4, 10.2),
    source('whatsapp', 'WhatsApp', Math.round(n * 0.08), 49, 10.9, 9.9),
    source('agent:ChatGPT', 'AI agent: ChatGPT', Math.round(n * 0.03), 30, 6.2, 7.1),
  ];
  const sum = (k: 'orders' | 'stopped' | 'delivered' | 'cameBack' | 'repeat') => rows.reduce((a, r) => a + r[k], 0);
  const orders = sum('orders');
  const total: SourceRow = {
    key: 'total',
    name: 'All channels',
    orders,
    amount: money(orders * AVG_ORDER),
    average: money(AVG_ORDER),
    stopped: sum('stopped'),
    cancelRate: 9.5,
    delivered: sum('delivered'),
    cameBack: sum('cameBack'),
    returnRate: 9.1,
    repeat: sum('repeat'),
    repeatRate: 46,
  };
  return { stores: STORES, rows, total, coupons: [], moreCoupons: false, replacements: { orders: 0, value: '0.00' } };
}

/* ---------- operations ---------- */

export function demoFunnel(query: Query): FunnelReport {
  const f = (storeOf(query) ? (ORDER_SHARE[storeOf(query)!] ?? 1) : 1) * scaleOf(query);
  const steps: [FunnelReport['steps'][number]['key'], string, number][] = [
    ['placed', 'Placed', 5980],
    ['verified', 'Verified', 5412],
    ['packed', 'Packed', 5301],
    ['shipped', 'Shipped', 5248],
    ['delivered', 'Delivered', 4410],
    ['paid', 'Paid', 3980],
  ];
  const placed = Math.round(5980 * f);
  return {
    stores: STORES,
    placed,
    replacements: { orders: 0, value: '0.00' },
    steps: steps.map(([key, name, n], i) => {
      const orders = Math.round(n * f);
      const next = steps[i + 1] ? Math.round(steps[i + 1]![2] * f) : orders;
      const gone = orders - next;
      // why orders stopped at this step, as Growtize names them: most are real losses at the start, in progress later
      const split = CAUSES[key] ?? [];
      let left = gone;
      const drops: FunnelDrop[] = split.map(([cause, label, share], j) => {
        const n2 = j === split.length - 1 ? left : Math.round(gone * share);
        left -= n2;
        return { key: `${i}:${cause}`, cause, name: label, orders: n2, amount: money(n2 * AVG_ORDER) };
      });
      return { key, name, orders, amount: money(orders * AVG_ORDER), ofPlaced: Math.round((orders / placed) * 1000) / 10, drops, dropped: { orders: gone, amount: money(gone * AVG_ORDER) } };
    }),
  };
}

const CAUSES: Record<string, [string, string, number][]> = {
  placed: [['cancelled', 'Cancelled', 0.62], ['not_responding', 'Customer not responding', 0.2], ['open', 'Still being worked', 0.18]],
  verified: [['on_hold', 'On hold', 0.6], ['open', 'Still being worked', 0.4]],
  packed: [['open', 'Still being worked', 1]],
  shipped: [['with_courier', 'Still with the courier', 0.7], ['returned', 'Came back', 0.26], ['lost', 'Lost by the courier', 0.04]],
  delivered: [['unpaid', 'Delivered, money not received yet', 1]],
};

function speedRow(key: string, name: string, orders: number, cancelRate: number): SpeedRow {
  const stopped = Math.round((orders * cancelRate) / 100);
  return { key, name, orders, amount: money(orders * AVG_ORDER), stopped, cancelRate, delivered: Math.round(orders * 0.75), cameBack: Math.round(orders * 0.08), returnRate: 9.1, open: orders - stopped - Math.round(orders * 0.83) };
}

export function demoSpeed(query: Query): SpeedReport {
  const f = (storeOf(query) ? (ORDER_SHARE[storeOf(query)!] ?? 1) : 1) * scaleOf(query);
  const rows = [speedRow('lt1', 'Under 1 hour', Math.round(2210 * f), 4.1), speedRow('1-3', '1–3 hours', Math.round(1830 * f), 8.9), speedRow('3-6', '3–6 hours', Math.round(1100 * f), 13.2), speedRow('6-12', '6–12 hours', Math.round(560 * f), 16.4)];
  return { stores: STORES, rows, total: speedRow('total', 'All orders', rows.reduce((a, r) => a + r.orders, 0), 8.6), replacements: { orders: 0, value: '0.00' } };
}

const stop = (key: string, name: string, orders: number) => ({ key, name, orders, amount: money(orders * AVG_ORDER), share: null, byState: { cancelled: 0, fake: 0, blacklisted: 0, not_responding: orders } });

export function demoCancellations(query: Query): Cancellations {
  const f = (storeOf(query) ? (ORDER_SHARE[storeOf(query)!] ?? 1) : 1) * scaleOf(query);
  const placed = Math.round(5980 * f);
  const stopped = Math.round(568 * f);
  return {
    stores: STORES,
    replacements: { orders: 0, value: '0.00' },
    placed: { orders: placed, amount: money(placed * AVG_ORDER) },
    stopped: { orders: stopped, amount: money(stopped * AVG_ORDER), share: 9.5 },
    byState: [{ state: 'not_responding', name: 'Not responding', orders: Math.round(stopped * 0.46), amount: money(stopped * 0.46 * AVG_ORDER), share: 4.4 }],
    byReason: [stop('Not responding', 'Not responding', Math.round(stopped * 0.46)), stop('Changed mind', 'Changed mind', Math.round(stopped * 0.21))],
    byStage: [],
    bySource: [],
    byCity: [],
    byStaff: [],
    byHours: [],
    byMonth: [],
    holds: [],
    reasonUnknown: 0,
    more: { byReason: false, byCity: false, byStaff: false },
  };
}

const ret = (key: string, name: string, shipped: number, rate: number): ReturnGroup => {
  const cameBack = Math.round((shipped * rate) / 100);
  return { key, name, shipped, delivered: shipped - cameBack, cameBack, returnRate: rate, amount: money(shipped * AVG_ORDER), returnCost: money(cameBack * 410) };
};

export function demoReturns(query: Query): ReturnsReport {
  const f = (storeOf(query) ? (ORDER_SHARE[storeOf(query)!] ?? 1) : 1) * scaleOf(query);
  return {
    stores: STORES,
    replacements: { orders: 0, value: '0.00' },
    total: ret('total', 'All parcels', Math.round(5248 * f), 9.1),
    shipmentCost: '205.00',
    bands: [1000, 2000, 5000],
    byProduct: [],
    moreProducts: false,
    byBand: [],
    byPayment: [],
    byDiscount: [],
    byWeekday: [],
    byVerify: [],
  };
}

export function demoStaff(query: Query): StaffPerformance {
  const f = (storeOf(query) ? (ORDER_SHARE[storeOf(query)!] ?? 1) : 1) * scaleOf(query);
  const packer = (userId: number, name: string, orders: number, medianMinutes: number, complaints: number) => ({
    userId,
    name,
    orders: Math.round(orders * f),
    medianMinutes,
    timed: Math.round(orders * f),
    mistakes: Math.round(complaints / 2),
    mistakesPer100: null,
    complaints: Math.round(complaints * f),
    complaintsPer100: null,
  });
  return {
    from: str(query.from),
    to: str(query.to),
    stores: STORES,
    verifiers: [
      { userId: 21, name: 'Verifier 1', orders: Math.round(3100 * f), medianHours: 1.6, cancelled: 0, cancelledPct: null, cameBack: 0, cameBackPct: null },
      { userId: 22, name: 'Verifier 2', orders: Math.round(2312 * f), medianHours: 2.1, cancelled: 0, cancelledPct: null, cameBack: 0, cameBackPct: null },
    ],
    packers: [packer(31, 'Packer 1', 1980, 290, 4), packer(32, 'Packer 2', 1744, 330, 9), packer(33, 'Packer 3', 1577, 320, 3)],
    complaintReplies: { from: str(query.from), to: str(query.to), targetHours: 24, made: 0, waiting: 0, medianHours: null, rows: [] },
  };
}

const bucket = (medianDays: number): ScoreBucket => ({
  booked: 5248,
  delivered: 4410,
  returned: 478,
  lost: 6,
  cancelled: 12,
  unknown: 342,
  known: 4906,
  deliveredPct: 90,
  returnedPct: 10,
  medianDays,
  daysCount: 4410,
  silentKnown: 5248,
  silent: 37,
  silentPct: 1,
  payoutMedianDays: 6,
  payoutCount: 3980,
});

export function demoCourierScorecard(query: Query): CourierScorecardReport {
  return { from: str(query.from), to: str(query.to), stores: STORES, silentDays: 5, neverClosedDays: 60, totals: bucket(3.2), accounts: [] };
}

export function demoRunningLow(): RunningLowList {
  const item = (stockItemId: number, name: string, daysLeft: number | null) => ({
    stockItemId,
    name,
    unit: 'pc' as const,
    packaging: false,
    free: '40.000',
    onOrder: '0.000',
    min: '100.000',
    max: '400.000',
    suggest: '360.000',
    supplierId: 4,
    supplier: 'Supplier',
    unitCost: null,
    lastCost: null,
    perDay: '9.000',
    daysLeft,
  });
  return {
    short: [item(1, 'Honey 500 g', 4), item(2, 'Moringa Powder 200 g', 6), item(3, 'Glass jar 250 ml', 5), item(4, 'Olive Oil 250 ml', 12), item(5, 'Desi Ghee 1 kg', 15), item(6, 'Label roll', 20), item(7, 'Shilajit Resin 20 g', 18)],
    needsSupplier: [item(8, 'Black Seed Capsules 60', 25)],
    needsMinimum: { total: 0, rows: [] },
  };
}

/* ---------- profit ---------- */

/** net profit by month (Rs m), design: June 0.82 … November 1.21 */
const NET_BY_MONTH: Record<string, number> = { '06': 0.82, '07': 0.94, '08': 1.03, '09': 0.97, '10': 1.36, '11': 1.21 };

export function demoProfitAndLoss(query: Query): ProfitAndLoss {
  const from = str(query.from);
  const to = str(query.to);
  const f = shareOf(query);
  const months: ProfitAndLoss['months'] = [];
  for (let d = new Date(`${from.slice(0, 7)}-01T00:00:00Z`); d.toISOString().slice(0, 7) <= to.slice(0, 7); d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
    const m = d.toISOString().slice(0, 7);
    const net = (NET_BY_MONTH[m.slice(5, 7)] ?? 1.0) * 1_000_000 * f;
    months.push({ month: m, income: money(net * 8.13), costOfSale: money(net * 4.64), expenses: money(net * 2.49), netProfit: money(net) });
  }
  const s = scaleOf(query) * f;
  const line = (accountId: number, name: string, group: string | null, amount: number) => ({ accountId, name, group, amount: money(amount * s) });
  const income = [line(4001, 'Sales', 'Sales', 9_840_000)];
  const costOfSale = [line(5001, 'Cost of goods sold', 'Cost of goods', 5_620_000)];
  const expenses = [
    line(6101, 'Packing materials', 'Packing', 310_000),
    line(6201, 'Courier charges', 'Courier charges', 880_000),
    line(6301, 'Salaries', 'Staff', 1_020_000),
    line(6401, 'Rent', 'Rent', 350_000),
    line(6501, 'Facebook ads', 'Marketing', 450_000),
  ];
  const sum = (xs: { amount: string }[]) => xs.reduce((a, x) => a + Number(x.amount), 0);
  const ti = sum(income);
  const tc = sum(costOfSale);
  const te = sum(expenses);
  return {
    from,
    to,
    income,
    costOfSale,
    expenses,
    totals: { income: money(ti), costOfSale: money(tc), grossProfit: money(ti - tc), expenses: money(te), netProfit: money(ti - tc - te) },
    months,
    costOfSaleNotSet: false,
    costOfSaleIsStock: false,
    costOfSaleIsCogs: true,
    completeness: { basis: 'cogs', costOfSaleKnown: true, provisional: false, warning: null },
    scope: { storeId: storeOf(query), includesShared: !storeOf(query), everyStore: true, stores: STORES },
  };
}

function figures(orders: number, delivered: number, contribution: number): RealisedFigures {
  const cameBack = orders - delivered;
  return {
    orders,
    delivered,
    cameBack,
    revenue: money(orders * AVG_ORDER),
    delivery: money(orders * 150),
    productCost: money(orders * 980),
    packing: money(orders * 60),
    courierCharges: money(orders * 205),
    returnCost: money(cameBack * 410),
    refunds: money(orders * 4),
    paymentFees: money(orders * 22),
    withholding: money(orders * 9),
    pointsCost: money(orders * 6),
    contribution: money(contribution),
    perOrder: orders ? money(contribution / orders) : null,
    marginPercent: 12.3,
    estimates: { cost_today_price: 0, courier_estimate: Math.round(orders * 0.16), return_estimate: 0, return_not_received: Math.round(cameBack * 0.12), packing_gap: 0 },
    known: { courierCharges: Math.round(orders * 0.84), returnCost: cameBack },
  };
}

export function demoRealisedProfit(query: Query): RealisedSummary {
  const f = shareOf(query) * scaleOf(query);
  const total = figures(Math.round(4888 * f), Math.round(4410 * f), 4410 * f * 236);
  const sep = '\u0001';
  const group = (key: string, name: string, orders: number, returnedPct: number, contribution: number): RealisedGroup => ({
    ...figures(orders, Math.round(orders * (1 - returnedPct / 100)), contribution),
    key,
    name,
    losing: contribution < 0,
  });
  const groups = [group(`Hyderabad${sep}2`, 'Hyderabad via Sonic', 158, 24, -41_000), group(`Quetta${sep}3`, 'Quetta via Leopards', 64, 19, -12_000), group(`Lahore${sep}2`, 'Lahore via Sonic', 1820, 6, 610_000)];
  return {
    from: str(query.from),
    to: str(query.to),
    by: 'city_courier',
    dateBasis: 'placed',
    total,
    groups,
    more: false,
    losses: groups.filter((g) => g.losing).map((g) => ({ key: g.key, name: g.name, orders: g.orders, contribution: g.contribution, perOrder: g.perOrder ?? '0.00' })),
    lossMinOrders: 3,
    coverage: { orders: total.orders, missingCost: 0, productCost: { recorded: total.orders, estimate: 0 }, courierCharges: { recorded: Math.round(total.orders * 0.84), estimate: Math.round(total.orders * 0.16), unknown: 0 }, returnCost: { recorded: total.cameBack, estimate: 0, unknown: 0 }, packing: { estimate: total.orders, unknown: 0 }, returnNotReceived: total.estimates.return_not_received },
    left: { missingCost: 0, notFinished: 520 },
    shipmentCost: '205.00',
    shipmentCostSet: true,
    costBasis: 'stock_value',
    stockValueStartedOn: '2026-07-01',
    paymentFeesKept: true,
    contributionBasis: 'before_marketing',
    stores: STORES,
  };
}

/* ---------- cash ---------- */

/** the design's forecast line (y on a 130 px chart; lower is more money): today to 29-12 */
const CASH_Y = [40, 46, 38, 52, 58, 49, 62, 70, 74, 66, 58, 50, 44, 47, 36, 32];

export function demoCashForecast(): CashForecast {
  const today = new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
  const days = daysOf(today, new Date(Date.parse(`${today}T00:00:00Z`) + 29 * DAY_MS).toISOString().slice(0, 10));
  // y 74 ↔ Rs 1.42 m, y 98 ↔ Rs 1.0 m: Rs 17,500 a pixel
  const bal = (y: number) => 1_420_000 + (74 - y) * 17_500;
  const balances = days.map((_, i) => {
    const pos = (i / (days.length - 1)) * (CASH_Y.length - 1);
    const a = CASH_Y[Math.floor(pos)] ?? 40;
    const b = CASH_Y[Math.ceil(pos)] ?? a;
    return bal(a + (b - a) * (pos - Math.floor(pos)));
  });
  const lowestAt = balances.reduce((b, v, i) => (v < (balances[b] ?? Infinity) ? i : b), 0);
  const outLine = (day: string, what: string, amount: number) => ({
    kind: 'bill' as const,
    direction: 'out' as const,
    day,
    lateSince: null,
    what,
    amount: money(amount),
    fullAmount: money(amount),
    orders: null,
    expected: false,
    sureness: 'sure' as const,
    why: 'due by the supplier’s payment terms',
    link: {},
  });
  const inLine = (day: string, kind: 'courier_payment' | 'cod_owed' | 'in_transit', what: string, amount: number, orders: number) => ({
    ...outLine(day, what, amount),
    kind,
    direction: 'in' as const,
    orders,
    expected: kind !== 'courier_payment',
    sureness: kind === 'in_transit' ? ('less_sure' as const) : ('likely' as const),
    why: 'by the courier’s usual days',
  });
  // the in lines add up to the day's in (the forecast's own lines), so Numbers › Cash › Coming in matches the chart
  const ins: Record<number, ReturnType<typeof inLine>[]> = {
    0: [inLine(days[0]!, 'courier_payment', 'Sonic: payout 88213', 90_000, 64)],
    1: [inLine(days[1]!, 'cod_owed', 'Sonic: COD owed', 90_000, 58)],
    2: [inLine(days[2]!, 'courier_payment', 'PostEx: payout 5512', 412_400, 251), inLine(days[2]!, 'cod_owed', 'PostEx: COD owed', 206_250, 120)],
    3: [inLine(days[3]!, 'in_transit', 'Sonic: parcels with the courier', 90_000, 61)],
    4: [inLine(days[4]!, 'cod_owed', 'Sonic: COD owed', 90_000, 55)],
    5: [inLine(days[5]!, 'in_transit', 'PostEx: parcels with the courier', 90_000, 49)],
    6: [inLine(days[6]!, 'in_transit', 'Sonic: parcels with the courier', 90_000, 57)],
  };
  const daily = days.map((day, i) => ({
    day,
    in: money(i === 2 ? 618_650 : 90_000),
    out: money(i === 1 ? 186_000 : i === 3 ? 142_500 : i === 5 ? 91_500 : 60_000),
    balance: money(balances[i] ?? 0),
    short: false,
    lines:
      i === 1
        ? [outLine(day, 'Hamdard Herbal · bill B-2291', 186_000)]
        : i === 3
          ? [outLine(day, 'Glass Jars Co · bill B-2287', 142_500)]
          : i === 5
            ? [{ ...outLine(day, 'Staff salaries (part)', 91_500), kind: 'recurring' as const }]
            : [],
  })).map((d, i) => ({ ...d, lines: [...(ins[i] ?? []), ...d.lines] }));
  return {
    asOf: today,
    to: days[days.length - 1] ?? today,
    ratesFrom: today,
    opening: {
      balance: '2310000.00',
      accounts: [
        { id: 1, name: 'HBL', balance: '1840000.00' },
        { id: 2, name: 'Easypaisa', balance: '290000.00' },
        { id: 3, name: 'Cash in hand', balance: '180000.00' },
      ],
    },
    daily,
    weekly: [],
    totals: { in: '0.00', out: '0.00', closing: money(balances[balances.length - 1] ?? 0), bySureness: { in: { sure: '0.00', likely: '0.00', less_sure: '0.00' }, out: { sure: '0.00', likely: '0.00', less_sure: '0.00' } } },
    lowest: { day: days[lowestAt] ?? today, balance: money(balances[lowestAt] ?? 0) },
    minimum: '1000000.00',
    firstShort: null,
    firstBelowZero: null,
    notCounted: [],
    couriers: [],
    settings: { minimum: '1000000.00', version: 1 },
    trackDays: 60,
    allStores: true,
    storeIds: [1, 2, 3],
    stores: STORES,
  };
}

export function demoCodAgeing(): CodAgeing {
  const o = (orders: number, amount: number) => ({ orders, amount: money(amount) });
  return {
    asOf: new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10),
    buckets: [],
    rows: [],
    total: { total: o(640, 1_260_000), byBucket: {}, courierSaysPaid: o(0, 0), oldSystem: o(0, 0), forecast: { thisWeek: o(320, 640_000), nextWeek: o(240, 440_000), overdue: o(40, 80_000), noForecast: o(40, 100_000) } },
    weeks: { thisWeek: { from: '', to: '' }, nextWeek: { from: '', to: '' } },
    forecastMinParcels: 20,
    books: [],
  };
}
