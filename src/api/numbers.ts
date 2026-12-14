import { api } from './client';
import {
  demoCancellations,
  demoCashForecast,
  demoCodAgeing,
  demoCourierScorecard,
  demoFunnel,
  demoProfitAndLoss,
  demoRealisedProfit,
  demoReturns,
  demoRunningLow,
  demoSales,
  demoSalesProducts,
  demoSources,
  demoSpeed,
  demoStaff,
} from './demo/numbers';

/**
 * The Numbers tab (Sales · Profit · Cash · Operations). Every call is an EXISTING Growtize route (GROWTIZE-PULSE-APIS.md
 * §7, bearer allowed); the shapes below copy the services' return types in growtize-node exactly (only the fields
 * Growtize sends; the app reads a subset). Periods are Pakistan days `YYYY-MM-DD`, inclusive; money is decimal text.
 */

export type Range = { from: string; to: string; store?: number | null };
type StoreRef = { id: number; name: string };

const q = (r: Range) => ({ from: r.from, to: r.to, store: r.store ?? undefined });

/* ---------- Sales: /reports/sales, /reports/sales/products (packages/db/src/reports/reports.ts) ---------- */

export type SalesRow = {
  /** by=day: YYYY-MM-DD; by=store: the store id; by=day_store: "YYYY-MM-DD|store id"; the totals: "total" */
  key: string;
  orders: number;
  sales: string;
  discount: string;
  shipping: string;
  delivered: string;
  refunded: string;
  cameBack: string;
  onTheWay: string;
  neverClosed: string;
  open: string;
};
export type SalesReport = { rows: SalesRow[]; total: SalesRow; notSales: number; stores: StoreRef[] };

export const getSales = (r: Range, by: 'day' | 'store' | 'day_store') =>
  api.get<SalesReport>('/reports/sales', { query: { ...q(r), by }, demo: ({ query }) => demoSales(query) });

export type ProductSales = { productId: number | null; name: string; orders: number; qty: number; amount: string; weight: string | null; unit: 'g' | 'ml' | 'pc' | null };
export type ProductSalesReport = { rows: ProductSales[]; more: boolean };

export const getSalesProducts = (r: Range) =>
  api.get<ProductSalesReport>('/reports/sales/products', { query: q(r), demo: ({ query }) => demoSalesProducts(query) });

/* ---------- Order intelligence: /reports/order-intel/* (packages/db/src/reports/order-intel.ts) ---------- */

export type Replacements = { orders: number; value: string };

export type SourceRow = {
  /** website, phone, whatsapp, … or "agent:<name>" for an order an AI agent placed on the website */
  key: string;
  name: string;
  orders: number;
  amount: string;
  average: string;
  stopped: number;
  cancelRate: number | null;
  delivered: number;
  cameBack: number;
  returnRate: number | null;
  /** orders from a customer who had a real order before */
  repeat: number;
  repeatRate: number | null;
};
export type SourcesReport = { stores: StoreRef[]; rows: SourceRow[]; total: SourceRow; coupons: SourceRow[]; moreCoupons: boolean; replacements: Replacements };

export const getSources = (r: Range) =>
  api.get<SourcesReport>('/reports/order-intel/sources', { query: q(r), demo: ({ query }) => demoSources(query) });

export type FunnelDrop = { key: string; cause: string; name: string; orders: number; amount: string; reasons?: { key: string; name: string; orders: number; amount: string }[] };
export type FunnelStep = {
  key: 'placed' | 'verified' | 'packed' | 'shipped' | 'delivered' | 'paid';
  name: string;
  orders: number;
  amount: string;
  ofPlaced: number | null;
  drops: FunnelDrop[];
  dropped: { orders: number; amount: string };
};
export type FunnelReport = { stores: StoreRef[]; steps: FunnelStep[]; placed: number; replacements: Replacements };

export const getFunnel = (r: Range) =>
  api.get<FunnelReport>('/reports/order-intel/funnel', { query: q(r), demo: ({ query }) => demoFunnel(query) });

export type SpeedRow = {
  /** lt1, 1-3, 3-6, 6-12, 12-24, 24-48, 48+, none (not verified); the totals: "total" */
  key: string;
  name: string;
  orders: number;
  amount: string;
  stopped: number;
  cancelRate: number | null;
  delivered: number;
  cameBack: number;
  returnRate: number | null;
  open: number;
};
export type SpeedReport = { stores: StoreRef[]; rows: SpeedRow[]; total: SpeedRow; replacements: Replacements };

export const getSpeed = (r: Range) =>
  api.get<SpeedReport>('/reports/order-intel/speed', { query: q(r), demo: ({ query }) => demoSpeed(query) });

export type StoppedState = 'cancelled' | 'fake' | 'blacklisted' | 'not_responding';
export type StopGroup = { key: string; name: string; orders: number; amount: string; share: number | null; byState: Record<StoppedState, number> };
export type Cancellations = {
  stores: StoreRef[];
  replacements: Replacements;
  placed: { orders: number; amount: string };
  stopped: { orders: number; amount: string; share: number | null };
  byState: { state: StoppedState; name: string; orders: number; amount: string; share: number | null }[];
  byReason: StopGroup[];
  byStage: StopGroup[];
  bySource: StopGroup[];
  byCity: StopGroup[];
  byStaff: StopGroup[];
  byHours: StopGroup[];
  byMonth: (StopGroup & { placed: number; ofPlaced: number | null })[];
  holds: { key: string; name: string; orders: number; stopped: number }[];
  reasonUnknown: number;
  more: { byReason: boolean; byCity: boolean; byStaff: boolean };
};

export const getCancellations = (r: Range) =>
  api.get<Cancellations>('/reports/order-intel/cancellations', { query: q(r), demo: ({ query }) => demoCancellations(query) });

export type ReturnGroup = { key: string; name: string; shipped: number; delivered: number; cameBack: number; returnRate: number | null; amount: string; returnCost: string };
export type ReturnsReport = {
  stores: StoreRef[];
  replacements: Replacements;
  total: ReturnGroup;
  shipmentCost: string;
  bands: number[];
  byProduct: ReturnGroup[];
  moreProducts: boolean;
  byBand: ReturnGroup[];
  byPayment: ReturnGroup[];
  byDiscount: ReturnGroup[];
  byWeekday: ReturnGroup[];
  byVerify: ReturnGroup[];
};

export const getReturns = (r: Range) =>
  api.get<ReturnsReport>('/reports/order-intel/returns', { query: q(r), demo: ({ query }) => demoReturns(query) });

/* ---------- Realised profit: /reports/realised-profit (packages/db/src/reports/realised-profit.ts) ---------- */

export type RealisedBy = 'month' | 'product' | 'city' | 'courier' | 'city_courier' | 'band' | 'source';
type RealisedEstimate = 'cost_today_price' | 'courier_estimate' | 'return_estimate' | 'return_not_received' | 'packing_gap';

export type RealisedFigures = {
  orders: number;
  delivered: number;
  cameBack: number;
  revenue: string;
  delivery: string;
  productCost: string;
  packing: string;
  courierCharges: string;
  returnCost: string;
  refunds: string;
  /** what the LogiPay wallet took for collecting the cash (sales tax on COD, financing fee, cash handling) */
  paymentFees: string;
  /** income tax paid in advance on the cash collected: shown, not taken off */
  withholding: string;
  /** points the orders earn, at the store's point value */
  pointsCost: string;
  /** the cost of returned goods received back in good shape (not in productCost) */
  returnRecovered?: string;
  /** before marketing (Growtize #247) */
  contribution: string;
  perOrder: string | null;
  marginPercent: number | null;
  estimates: Record<RealisedEstimate, number>;
  known: { courierCharges: number; returnCost: number };
};
export type RealisedGroup = RealisedFigures & { key: string; name: string; productId?: number | null; losing: boolean };
export type RealisedLoss = { key: string; name: string; orders: number; contribution: string; perOrder: string; productId?: number | null };
export type RealisedCoverage = {
  orders: number;
  missingCost: number;
  productCost: { recorded: number; estimate: number };
  courierCharges: { recorded: number; estimate: number; unknown: number };
  returnCost: { recorded: number; estimate: number; unknown: number };
  packing: { estimate: number; unknown: number };
  returnNotReceived: number;
};
export type RealisedSummary = {
  from: string;
  to: string;
  by: RealisedBy;
  dateBasis: 'placed';
  total: RealisedFigures;
  groups: RealisedGroup[];
  more: boolean;
  losses: RealisedLoss[];
  lossMinOrders: number;
  coverage: RealisedCoverage;
  left: { missingCost: number; notFinished: number };
  shipmentCost: string;
  shipmentCostSet: boolean;
  costBasis: string;
  stockValueStartedOn: string | null;
  paymentFeesKept: true;
  contributionBasis?: 'before_marketing';
  stores: StoreRef[];
};

export const getRealisedProfit = (r: Range, by: RealisedBy) =>
  api.get<RealisedSummary>('/reports/realised-profit', { query: { ...q(r), by }, demo: ({ query }) => demoRealisedProfit(query) });

/* ---------- Operations: /reports/ops-intel/staff|couriers, /stock/running-low ---------- */

export type VerifierRow = { userId: number; name: string; orders: number; medianHours: number | null; cancelled: number; cancelledPct: number | null; cameBack: number; cameBackPct: number | null };
export type PackerRow = {
  /** null: no packer recorded */
  userId: number | null;
  name: string;
  orders: number;
  medianMinutes: number | null;
  timed: number;
  mistakes: number;
  mistakesPer100: number | null;
  complaints: number;
  complaintsPer100: number | null;
};
export type ReplyTimes = {
  from: string;
  to: string;
  targetHours: number;
  made: number;
  waiting: number;
  medianHours: number | null;
  rows: { userId: number | null; name: string; answered: number; medianHours: number; slowestHours: number; late: number }[];
};
export type StaffPerformance = { from: string; to: string; stores: StoreRef[]; verifiers: VerifierRow[]; packers: PackerRow[]; complaintReplies: ReplyTimes };

export const getStaff = (r: Range) =>
  api.get<StaffPerformance>('/reports/ops-intel/staff', { query: q(r), demo: ({ query }) => demoStaff(query) });

export type ScoreBucket = {
  booked: number;
  delivered: number;
  returned: number;
  lost: number;
  cancelled: number;
  unknown: number;
  known: number;
  deliveredPct: number | null;
  returnedPct: number | null;
  /** median days to deliver, one decimal */
  medianDays: number | null;
  daysCount: number;
  silentKnown: number;
  silent: number;
  silentPct: number | null;
  payoutMedianDays: number | null;
  payoutCount: number;
};
export type CourierScorecardReport = {
  from: string;
  to: string;
  stores: StoreRef[];
  silentDays: number;
  neverClosedDays: number;
  totals: ScoreBucket;
  accounts: (ScoreBucket & { id: number | null; name: string; company: string; cities: (ScoreBucket & { city: string })[]; otherCities: (ScoreBucket & { cities: number }) | null })[];
};

export const getCourierScorecard = (r: Range) =>
  api.get<CourierScorecardReport>('/reports/ops-intel/couriers', { query: q(r), demo: ({ query }) => demoCourierScorecard(query) });

export type ReorderRow = {
  stockItemId: number;
  name: string;
  unit: 'g' | 'ml' | 'pc';
  packaging: boolean;
  free: string;
  onOrder: string;
  min: string;
  max: string | null;
  suggest: string;
  supplierId: number | null;
  supplier: string | null;
  unitCost: string | null;
  lastCost: string | null;
  perDay: string | null;
  daysLeft: number | null;
};
export type RunningLowList = {
  short: ReorderRow[];
  needsSupplier: ReorderRow[];
  needsMinimum: { total: number; rows: { stockItemId: number; name: string; unit: 'g' | 'ml' | 'pc'; free: string; used30: string }[] };
};

/** Business-wide: the route takes no store. */
export const getRunningLow = () => api.get<RunningLowList>('/stock/running-low', { demo: () => demoRunningLow() });

/* ---------- Money: /finance-reports/* (packages/db/src/reports/finance.ts, cash-forecast.ts, collection.ts) ---------- */

export type StatementLine = { accountId: number; name: string; group: string | null; amount: string };
export type ProfitCompleteness = { basis: 'cogs' | 'purchases' | 'not_set' | 'stock_no_cogs'; costOfSaleKnown: boolean; provisional: boolean; warning: string | null };
export type ProfitAndLoss = {
  from: string;
  to: string;
  income: StatementLine[];
  costOfSale: StatementLine[];
  expenses: StatementLine[];
  totals: { income: string; costOfSale: string; grossProfit: string; expenses: string; netProfit: string };
  /** YYYY-MM, every month of the period */
  months: { month: string; income: string; costOfSale: string; expenses: string; netProfit: string }[];
  costOfSaleNotSet: boolean;
  costOfSaleIsStock: boolean;
  costOfSaleIsCogs: boolean;
  completeness: ProfitCompleteness;
  scope: { storeId: number | null; includesShared: boolean; everyStore: boolean; stores: StoreRef[] };
};

export const getProfitAndLoss = (r: Range) =>
  api.get<ProfitAndLoss>('/finance-reports/profit-and-loss', { query: q(r), demo: ({ query }) => demoProfitAndLoss(query) });

export type CashSureness = 'sure' | 'likely' | 'less_sure';
export type CashLine = {
  kind: 'courier_payment' | 'cod_owed' | 'in_transit' | 'bill' | 'po_received' | 'po_ordered' | 'recurring' | 'due' | 'voucher';
  direction: 'in' | 'out';
  day: string;
  lateSince: string | null;
  what: string;
  amount: string;
  fullAmount: string;
  orders: number | null;
  expected: boolean;
  sureness: CashSureness;
  why: string;
  link: { courierAccountId?: number | null; courierPayoutId?: number; billId?: number; purchaseOrderId?: number; recurringId?: number; dueId?: number; entryId?: number };
};
export type CashDay = { day: string; in: string; out: string; balance: string; short: boolean; lines: CashLine[] };
export type CashForecast = {
  asOf: string;
  to: string;
  ratesFrom: string;
  opening: { balance: string; accounts: { id: number; name: string; balance: string }[] };
  daily: CashDay[];
  weekly: { from: string; to: string; in: string; out: string; balance: string; lowest: string; lowestDay: string; short: boolean }[];
  totals: { in: string; out: string; closing: string; bySureness: Record<'in' | 'out', Record<CashSureness, string>> };
  lowest: { day: string; balance: string };
  minimum: string;
  firstShort: { day: string; balance: string; short: string } | null;
  firstBelowZero: { day: string; balance: string } | null;
  notCounted: { key: string; direction: 'in' | 'out'; label: string; amount: string; count: number; why: string }[];
  couriers: { courierAccountId: number; courier: string; deliveredPct: number | null; finished: number; deliveryDays: number | null; payoutDays: number | null; paidParcels: number }[];
  settings: { minimum: string; version: number };
  trackDays: number | null;
  allStores: boolean;
  storeIds: number[];
  stores: StoreRef[];
};

export const getCashForecast = (store?: number | null) =>
  api.get<CashForecast>('/finance-reports/cash-forecast', { query: { store: store ?? undefined }, demo: () => demoCashForecast() });

export type Owed = { orders: number; amount: string };
type CodAgeingLine = { total: Owed; byBucket: Record<string, Owed>; courierSaysPaid: Owed; oldSystem: Owed };
export type CodAgeing = {
  asOf: string;
  buckets: { key: string; label: string }[];
  rows: (CodAgeingLine & {
    courierAccountId: number | null;
    courier: string;
    company: string | null;
    oldestDays: number;
    forecast: { medianDays: number | null; paidParcels: number; thisWeek: Owed; nextWeek: Owed; overdue: Owed };
  })[];
  total: CodAgeingLine & { forecast: { thisWeek: Owed; nextWeek: Owed; overdue: Owed; noForecast: Owed } };
  weeks: { thisWeek: { from: string; to: string }; nextWeek: { from: string; to: string } };
  forecastMinParcels: number;
  books: { accountId: number; name: string; couriers: string[]; balance: string }[];
};

export const getCodAgeing = (store?: number | null) =>
  api.get<CodAgeing>('/finance-reports/cod-ageing', { query: { store: store ?? undefined }, demo: () => demoCodAgeing() });
