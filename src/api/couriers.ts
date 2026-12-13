import { api } from './client';
import * as demo from './demo/couriers';

/**
 * Couriers: the Overview / Parcels / Payments tabs, a parcel, applying the couriers' outcomes and the courier payments.
 * Money is decimal text ("486200.00"), as everywhere in Growtize. Every call is authenticated.
 *
 * Owner routes (Growtize's final contract, growtize-node docs/contracts/GROWTIZE-PULSE-API.md): §2 GET /owner/couriers,
 * §3 GET /owner/couriers/parcels and the grouped POST /courier-tracking/apply, §4 /owner/courier-payments. The rest are
 * routes Growtize already has (§7); their types copy the service's return type (named beside each one).
 */

/* ------------------------------------------------------------------ existing: courier analytics */

/** packages/domain/src/courier-stats.ts ParcelBucket */
export type ParcelBucket = {
  booked: number;
  delivered: number;
  returned: number;
  lost: number;
  cancelled: number;
  unknown: number;
  /** delivered + returned + lost + cancelled: the base of the rates */
  known: number;
  deliveredPct: number | null;
  returnedPct: number | null;
  /** median days to deliver, one decimal */
  medianDays: number | null;
  daysCount: number;
};

/** packages/domain/src/courier-stats.ts CourierStats, as GET /courier-tracking/analytics answers it (with from/to). */
export type CourierAnalytics = {
  from: string | null;
  to: string | null;
  totals: ParcelBucket;
  companies: (ParcelBucket & { name: string; accounts: (ParcelBucket & { id: number | null; name: string })[] })[];
  months: (ParcelBucket & { month: string })[];
  cities: (ParcelBucket & { city: string })[];
};

/* ------------------------------------------------------------------ existing: tracking status / check */

/** packages/db/src/couriers/tracking.ts lastTrackingRun */
export type TrackingLastRun = { at: string; checked: number; changed: number; failed: number; note: string | null; byPerson: boolean };

/** GET /courier-tracking/status → CourierTracking.status */
export type TrackingStatus = { last: TrackingLastRun | null; accounts: number[] };

/** POST /courier-tracking/check → TrackingRun */
export type TrackingRun = {
  checked: number;
  changed: number;
  failed: number;
  stoppedEarly: boolean;
  accounts: { accountId: number; checked: number; changed: number; failed: number; error: string | null }[];
};

/* ------------------------------------------------------------------ existing: COD ageing */

/** packages/db/src/reports/collection.ts */
export type Owed = { orders: number; amount: string };
export type CodAgeBucket = '0-7' | '8-15' | '16-30' | '31-60' | '60+';
export type CodForecast = { medianDays: number | null; paidParcels: number; thisWeek: Owed; nextWeek: Owed; overdue: Owed };
export type CodAgeingLine = { total: Owed; byBucket: Record<CodAgeBucket, Owed>; courierSaysPaid: Owed; oldSystem: Owed };
export type CodAgeingRow = CodAgeingLine & { courierAccountId: number | null; courier: string; company: string | null; oldestDays: number; forecast: CodForecast };
/** GET /finance-reports/cod-ageing?store= → CodAgeing */
export type CodAgeing = {
  asOf: string;
  buckets: { key: CodAgeBucket; label: string }[];
  rows: CodAgeingRow[];
  total: CodAgeingLine & { forecast: { thisWeek: Owed; nextWeek: Owed; overdue: Owed; noForecast: Owed } };
  weeks: { thisWeek: { from: string; to: string }; nextWeek: { from: string; to: string } };
  forecastMinParcels: number;
  books: { accountId: number; name: string; couriers: string[]; balance: string }[];
};

/* ------------------------------------------------------------------ existing: courier choice learning */

/** packages/db/src/automations/courier-learning.ts LearnedCourier */
export type LearnedCourier = {
  accountId: number;
  name: string;
  usable: boolean;
  judged: boolean;
  finished: number;
  delivered: number;
  cameBack: number;
  deliveredPct: number | null;
  returnPct: number | null;
  medianDays: number | null;
  shipment: string;
  returnCost: string;
  costPerDelivered: string | null;
  costFrom: 'courier' | 'settings' | 'units';
};
export type LearningCity = {
  cityKey: string;
  city: string;
  current: { accountId: number; name: string } | null;
  currentFrom: 'pinned' | 'learned' | 'default' | 'none';
  best: { accountId: number; name: string } | null;
  verdict: 'keep' | 'change' | 'unmeasured' | 'pinned';
  reason: string;
  outcome: string | null;
  mode: 'shadow' | 'on';
  couriers: LearnedCourier[];
};
/** GET /settings/courier-choice/learning → CourierLearningView.get */
export type CourierLearning = {
  name: string;
  mode: 'off' | 'shadow' | 'on';
  settings: { days: number; minParcels: number; tiePercent: number; runTime: string };
  lastRunAt: string | null;
  computedAt: string | null;
  mayChangeMode: boolean;
  cities: LearningCity[];
};

/* ------------------------------------------------------------------ existing: tracking summary */

/** GET /courier-tracking/summary → parcels with the courier by what their courier statuses say (shadow outcomes). */
export type TrackingSummary = { delivered: number; returned: number; lost: number; cancelled: number; moving: number; unclear: number; notEvaluated: number };

export const getAnalytics = (q: { from: string; to: string }) =>
  api.get<CourierAnalytics>('/courier-tracking/analytics', { query: q, demo: () => demo.previousAnalytics(q) });

/* ------------------------------------------------------------------ §2: GET /owner/couriers (contract) */

/** The outcomes POST /courier-tracking/apply takes. */
export type Outcome = 'delivered' | 'returned' | 'lost';

/** One group of parcels the tracker proposes the same outcome for, per courier account (`parcels`: how many). */
export type ProposedGroup = { courierAccountId: number; courier: string; outcome: Outcome; parcels: number };

/** COD ageing per courier account, as the contract trims it (the full rows are in GET /finance-reports/cod-ageing). */
export type OwnerCodAgeingRow = {
  /** null for COD that is on no courier account (the old system's) */
  courierAccountId: number | null;
  courier: string;
  /** the courier company, as analytics.companies[].name names it */
  company: string | null;
  total: Owed;
  oldestDays: number;
  byBucket: Record<CodAgeBucket, Owed>;
};

/** One dispatch month, all couriers and split by courier company (only companies that booked that month). */
export type CourierMonth = {
  /** YYYY-MM */
  month: string;
  deliveredPct: number | null;
  returnedPct: number | null;
  companies: { name: string; booked: number; delivered: number; returned: number; deliveredPct: number | null; returnedPct: number | null }[];
};

/** Parcels with the courier now, by §3's statuses; `noNewsDays` is the tracking setting's silent days. */
export type WithCourierNow = { inTransit: number; outForDelivery: number; comingBack: number; noNews: number; noNewsDays: number };

/** A courier account (the Parcels courier filter: `courier=` takes its id). */
export type CourierAccountRef = { id: number; name: string; company: string | null };

/**
 * GET /owner/couriers?from=&to=&store= (contract §2, row 19): analytics as GET /courier-tracking/analytics, the last
 * twelve months by company, COD ageing by courier account, the tracking summary as GET /courier-tracking/summary,
 * the parcels with the courier now, the proposed groups, the last check as /courier-tracking/status .last, the
 * accounts that refuse, and every courier account.
 */
export type OwnerCouriers = {
  analytics: CourierAnalytics;
  months: CourierMonth[];
  /** `total` is read as CodAgeing's total line (total and byBucket); this screen does not use it */
  codAgeing: { rows: OwnerCodAgeingRow[]; total: Pick<CodAgeingLine, 'total' | 'byBucket'> };
  withCourier: TrackingSummary;
  now: WithCourierNow;
  groups: ProposedGroup[];
  lastCheck: TrackingLastRun | null;
  refusing: { courierAccountId: number; courier: string }[];
  courierAccounts: CourierAccountRef[];
};

export const getOwnerCouriers = (q: { from: string; to: string; store: number | null }) =>
  api.get<OwnerCouriers>('/owner/couriers', { query: q, demo: () => demo.ownerCouriers(q.store) });

/** POST /courier-tracking/apply → { applied, skipped } (CourierService.apply). */
export type ApplyResult = { applied: number[]; skipped: { orderId: number; reason: string }[] };

/**
 * Existing { orderIds (≤ 200), outcome }, or §3 { group: { courierAccountId, outcome, storeId? } }: with storeId, that
 * store's parcels only (13-12-2026). Needs the fingerprint (the client asks).
 */
export type ApplyBody = { orderIds: number[]; outcome: Outcome } | { group: { courierAccountId: number; outcome: Outcome; storeId?: number } };

export const applyOutcomes = (body: ApplyBody) => api.post<ApplyResult>('/courier-tracking/apply', body, { demo: () => demo.apply(body) });

export const checkTrackingNow = () => api.post<TrackingRun>('/courier-tracking/check', undefined, { demo: () => demo.trackingRun() });

export const getCourierLearning = () => api.get<CourierLearning>('/settings/courier-choice/learning', { demo: () => demo.learning() });

export const getCodAgeing = (store: number | null) => api.get<CodAgeing>('/finance-reports/cod-ageing', { query: { store }, demo: () => demo.codAgeing() });

/* ------------------------------------------------------------------ §3: last 30 days' parcels */

export type ParcelStatus = 'in_transit' | 'out_for_delivery' | 'coming_back' | 'no_news' | 'delivered' | 'returned' | 'lost' | 'unknown';

export type Parcel = {
  orderId: number;
  orderNo: string | null;
  storeId: number;
  storeName: string;
  courierAccountId: number | null;
  courier: string | null;
  trackingNo: string;
  city: string | null;
  dispatchedAt: string;
  status: ParcelStatus;
  /** the courier's latest text, phone numbers blanked by Growtize */
  lastEvent: { text: string; at: string } | null;
  daysWithCourier: number;
  /** null for a prepaid order */
  /** amount: what the courier collects (total − paid ahead); paid: the courier's word; paidInBooks: received in the books (13-12-2026) */
  cod: { amount: string; paid: boolean; paidAt: string | null; paidInBooks: boolean } | null;
};

/**
 * GET /owner/couriers/parcels → one page of 100, newest dispatch first. `counts` follow every filter except `status`
 * (so the chips keep their numbers when one is picked); `total` follows them all.
 */
export type ParcelPage = { rows: Parcel[]; counts: Record<ParcelStatus, number>; total: number };

export type ParcelFilters = {
  days: number;
  status: ParcelStatus | null;
  /** a courier account id (courierAccounts[].id from /owner/couriers) */
  courier: number | null;
  city: string | null;
  store: number | null;
  codUnpaid: boolean;
  q: string;
};

export const PARCEL_PAGE = 100;

export const getParcels = (f: ParcelFilters, offset: number) =>
  api.get<ParcelPage>('/owner/couriers/parcels', {
    query: { days: f.days, status: f.status, courier: f.courier, city: f.city, store: f.store, codUnpaid: f.codUnpaid ? 1 : undefined, q: f.q.trim() || undefined, offset: offset || undefined },
    demo: () => demo.parcels(f, offset),
  });

/* ------------------------------------------------------------------ existing: one order's parcel */

/**
 * GET /orders/:id → OrderPage (packages/db/src/orders/queries.ts). Only the fields this app reads are typed; the
 * customer's name, phone and address are in the answer but never read or shown here.
 */
export type OrderBrief = {
  id: number;
  storeId: number;
  orderNo: string | null;
  version: number;
  state: string;
  placedAt: string;
  paymentMethod: string;
  paid: boolean;
  totals: { total: string };
  /** paid before delivery against a COD order: the courier collects the total less this */
  paidAhead?: string;
  customer: { city: string | null };
  booking: { requested: boolean; courierAccountId: number | null; courierName: string | null; trackingNo: string | null };
};
export const getOrderBrief = (id: number) => api.get<OrderBrief>(`/orders/${id}`, { demo: () => demo.order(id) });

/** GET /orders/:id/courier-events → CourierEventView[], newest first. */
export type CourierEvent = { status: string; at: string; trackingNo: string | null; source: 'legacy' | 'tracking' };
export const getCourierEvents = (id: number) => api.get<CourierEvent[]>(`/orders/${id}/courier-events`, { demo: () => demo.events(id) });

/** GET /orders/:id/courier-payment → { askable, payment } (CourierPayments.forOrder; CourierPaymentView). */
export type CourierPaymentView = {
  status: 'paid' | 'not_paid' | 'deducted' | 'unknown';
  statusText: string | null;
  collected: string | null;
  charges: string | null;
  payable: string | null;
  paidAt: string | null;
  chargeDetail: Record<string, string> | null;
  checkedAt: string;
  error: string | null;
};
export type OrderCourierPayment = { askable: boolean; payment: CourierPaymentView | null };
export const getOrderCourierPayment = (id: number) => api.get<OrderCourierPayment>(`/orders/${id}/courier-payment`, { demo: () => demo.orderPayment(id) });

/* ------------------------------------------------------------------ §4: courier payments */
/*
 * Contract §4 (row 15): a thin owner view over Growtize's ExpectedCourierPayments (Money › Courier remittances ›
 * Expected payments), with that service's field names. The portal's /money/courier-payments* and every remittance
 * route are not open to the phone; these owner routes are.
 */

/** expected: the courier says it paid, not confirmed in our bank · received · disputed: another amount came in (nothing posted). */
export type CourierPaymentStatus = 'expected' | 'received' | 'disputed';

export type CourierPayment = {
  id: number;
  version: number;
  courierAccountId: number;
  courier: string;
  /** the courier's own reference (Sonic a payment id, Leopards an invoice number); null when it gives none */
  ref: string | null;
  /** what to show: the reference, or "paid dd-mm-yyyy" */
  label: string;
  /** the courier's day (YYYY-MM-DD); the couriers give no due date */
  issuedOn: string | null;
  parcels: number;
  /** how many orders the payment covers */
  orders: number;
  /** of them, already received in the books */
  inBooks: number;
  /** what the courier says it paid us; null when it does not say */
  amount: string | null;
  collected: string | null;
  charges: string | null;
  gst: string | null;
  status: CourierPaymentStatus;
  /** still expected `overdueDays` (5) days after the courier's day: shown as Late */
  overdue: boolean;
  /** what came in: `bank` the account's name, `on` YYYY-MM-DD, `bankRef` the SMS reference */
  received: { on: string | null; amount: string | null; bank: string | null; bankRef: string | null; note: string | null } | null;
};

export type BankAccount = { id: number; name: string };

/** `expected` is a count of expected payments, `amount` what they come to, `oldest` the oldest courier day of them. */
export type CourierPaymentSummary = { expected: number; amount: string; oldest: string | null; overdue: number; disputed: number };

/** GET /owner/courier-payments: the newest 200 by the courier's day (no paging), the summary, the banks. */
export type CourierPaymentList = { rows: CourierPayment[]; summary: CourierPaymentSummary; banks: BankAccount[]; overdueDays: number };

/** open = expected and disputed (the default). */
export type PaymentFilter = 'open' | 'expected' | 'received' | 'disputed' | 'all';

/** The list has no paging: the newest this many rows of a status. */
export const PAYMENT_LIST_MAX = 200;
/** An expected payment is overdue this many days after the courier's day (the list answers it as overdueDays). */
export const OVERDUE_DAYS = 5;

export const getCourierPayments = (status: PaymentFilter) =>
  api.get<CourierPaymentList>('/owner/courier-payments', { query: { status }, demo: () => demo.payments(status) });

/** One order of a payment. `courierPaid − total` is the difference; `blocked` says why it cannot be posted. */
export type CourierPaymentOrder = { orderId: number; orderNo: string | null; tracking: string | null; total: string; courierPaid: string | null; inBooks: boolean; blocked: string | null };

/** A waiting bank statement line of the expected amount, near the courier's day. */
export type BankLine = { id: number; account: string; accountId: number; date: string; amount: string; reference: string | null };

export type CourierPaymentDetail = Omit<CourierPayment, 'orders'> & {
  /** what the books expect to come in (already received for its orders plus what the courier says for the rest) */
  expected: string | null;
  /** the account the orders already in the books went into: Mark received must use it */
  postedInto: BankAccount | null;
  orders: CourierPaymentOrder[];
  bankLines: BankLine[];
  /** the accounts courier money may come into (Settings › Accounting set-up) */
  banks: BankAccount[];
};

export const getCourierPayment = (id: number) => api.get<CourierPaymentDetail>(`/owner/courier-payments/${id}`, { demo: () => demo.payment(id) });

/**
 * `amount` differing from `expected` needs a `note` (3+ characters): nothing is posted and the payment becomes
 * disputed. `key`: 8–64 characters, one per tap (a retry with the same key gets the first answer).
 */
export type MarkReceivedBody = { amount: string; bankAccountId: number; receivedOn: string; bankRef?: string; note?: string; version: number; key: string };

/** The updated payment (GET /owner/courier-payments/:id's answer) plus what happened. */
export type MarkReceivedResult = CourierPaymentDetail & { result: { status: CourierPaymentStatus; posted: number; confirmed: number } };

/** Needs the fingerprint: the client asks and retries on FINGERPRINT_NEEDED. */
export const markPaymentReceived = (id: number, body: MarkReceivedBody) =>
  api.post<MarkReceivedResult>(`/owner/courier-payments/${id}/received`, body, { demo: () => demo.markReceived(id, body) });
