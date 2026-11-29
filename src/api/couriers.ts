import { api } from './client';
import * as demo from './demo/couriers';

/**
 * Couriers: the Overview / Parcels / Payments tabs, a parcel, applying the couriers' outcomes and the courier payments
 * (cheques). Money is decimal text ("486200.00"), as everywhere in Growtize. Every call is authenticated.
 *
 * NEW routes (docs/prompts/GROWTIZE-PULSE-APIS.md): §2 GET /owner/couriers, §3 GET /owner/couriers/parcels and the
 * grouped POST /courier-tracking/apply, §4 /owner/courier-payments. The rest are routes Growtize already has; their
 * types copy the service's return type (named beside each one).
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

/* ------------------------------------------------------------------ NEW §2: GET /owner/couriers (contract) */

/** The outcomes POST /courier-tracking/apply takes. */
export type Outcome = 'delivered' | 'returned' | 'lost';

/** One group of parcels the tracker proposes the same outcome for, per courier account (`parcels`: how many). */
export type ProposedGroup = { courierAccountId: number; courier: string; outcome: Outcome | 'cancelled' | 'moving' | 'unclear'; parcels: number };

/** COD ageing per courier, as the contract trims it (the full rows are in GET /finance-reports/cod-ageing). */
export type OwnerCodAgeingRow = { courier: string; total: Owed; oldestDays: number; byBucket: Record<CodAgeBucket, Owed> };

/**
 * GET /owner/couriers?from=&to=&store= (contract §2): analytics as GET /courier-tracking/analytics, COD ageing by
 * courier, the tracking summary as GET /courier-tracking/summary, the proposed groups, the last check as
 * /courier-tracking/status .last, and the accounts that refuse.
 */
export type OwnerCouriers = {
  analytics: CourierAnalytics;
  /** `total` is read as CodAgeing's total line (total and byBucket); this screen does not use it */
  codAgeing: { rows: OwnerCodAgeingRow[]; total: Pick<CodAgeingLine, 'total' | 'byBucket'> };
  withCourier: TrackingSummary;
  groups: ProposedGroup[];
  lastCheck: TrackingLastRun | null;
  refusing: { courierAccountId: number; courier: string }[];
};

export const getOwnerCouriers = (q: { from: string; to: string; store: number | null }) =>
  api.get<OwnerCouriers>('/owner/couriers', { query: q, demo: () => demo.ownerCouriers(q.store) });

/** POST /courier-tracking/apply → { applied, skipped } (CourierService.apply). */
export type ApplyResult = { applied: number[]; skipped: { orderId: number; reason: string }[] };

/** Existing { orderIds (≤ 200), outcome }, or NEW §3 { group: { courierAccountId, outcome } }. Needs the fingerprint (the client asks). */
export type ApplyBody = { orderIds: number[]; outcome: Outcome } | { group: { courierAccountId: number; outcome: Outcome } };

export const applyOutcomes = (body: ApplyBody) => api.post<ApplyResult>('/courier-tracking/apply', body, { demo: () => demo.apply(body) });

export const checkTrackingNow = () => api.post<TrackingRun>('/courier-tracking/check', undefined, { demo: () => demo.trackingRun() });

export const getCourierLearning = () => api.get<CourierLearning>('/settings/courier-choice/learning', { demo: () => demo.learning() });

export const getCodAgeing = (store: number | null) => api.get<CodAgeing>('/finance-reports/cod-ageing', { query: { store }, demo: () => demo.codAgeing() });

/** GET /courier-accounts → CourierAccountView[] (the accounts that can be booked; the Parcels courier filter). */
export type CourierAccount = {
  id: number;
  name: string;
  company: string;
  codAllowed: boolean;
  legacyAutoBooking: boolean;
  apiBooking: boolean;
  booksByApi: boolean;
  active: boolean;
  withCourier: number;
};
export const getCourierAccounts = () => api.get<CourierAccount[]>('/courier-accounts', { demo: () => demo.accounts() });

/* ------------------------------------------------------------------ NEW §3: last 30 days' parcels */

export type ParcelStatus = 'in_transit' | 'out_for_delivery' | 'coming_back' | 'no_news' | 'delivered' | 'returned' | 'lost' | 'unknown';

export type Parcel = {
  orderId: number;
  orderNo: string | null;
  /** the store: the contract does not say whether this is the id or the name, so both are read */
  store: number | string;
  courier: string | null;
  trackingNo: string;
  city: string | null;
  dispatchedAt: string;
  status: ParcelStatus;
  /** the courier's latest text, phone numbers blanked by Growtize */
  lastEvent: { text: string; at: string } | null;
  daysWithCourier: number;
  /** null for a prepaid order */
  cod: { amount: string; paid: boolean; paidAt: string | null } | null;
};

/** GET /owner/couriers/parcels → one page of 100, newest dispatch first, with the counts per status and the total. */
export type ParcelPage = { rows: Parcel[]; counts: Record<ParcelStatus, number>; total: number };

export type ParcelFilters = {
  days: number;
  status: ParcelStatus | null;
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

/* ------------------------------------------------------------------ NEW §4: courier payments (cheques) */
/*
 * Contract §4 wraps a service still being built (Growtize branch feat/da-expected-courier-payments) and keeps the
 * request's shapes until it is merged. Everything §4 is in this block, so it can change in one place.
 */

export type CourierPaymentStatus = 'expected' | 'late' | 'received';

export type CourierPayment = {
  id: number;
  version: number;
  courier: string;
  courierAccountId: number;
  chequeNo: string;
  createdAt: string;
  amount: string;
  /** how many orders the payment covers */
  orders: number;
  /** YYYY-MM-DD */
  dueOn: string;
  status: CourierPaymentStatus;
  /** `account` is the bank account's name, `on` YYYY-MM-DD, `by` the person who marked it */
  received: { amount: string; account: string; on: string; smsRef: string | null; by: string } | null;
};

export type CourierPaymentList = {
  items: CourierPayment[];
  totals: { expected: string; expectedCount: number; receivedThisMonth: string; receivedCount: number };
};

export type PaymentFilter = 'expected' | 'received' | 'all';

export const getCourierPayments = (status: PaymentFilter) =>
  api.get<CourierPaymentList>('/owner/courier-payments', { query: { status }, demo: () => demo.payments(status) });

export type CourierPaymentDetail = CourierPayment & {
  /** how the courier worked it out: COD collected, its charges, tax deducted, paid to us */
  workedOut: { collected: string; charges: string; tax: string; paid: string };
  /** against Growtize: orders whose amounts match, paid more than the order, deducted more than usual */
  comparison: { matching: number; paidMore: { count: number; amount: string }; deductedMore: { count: number; amount: string } };
  /** `difference`: what the courier paid minus the order's amount (decimal text, signed); null when it matches */
  orderLines: { orderId: number; orderNo: string; deliveredAt: string | null; amount: string; difference: string | null }[];
};

export const getCourierPayment = (id: number) => api.get<CourierPaymentDetail>(`/owner/courier-payments/${id}`, { demo: () => demo.payment(id) });

export type MarkReceivedBody = { amount: string; bankAccountId: number; receivedOn: string; smsRef?: string; version: number };

/** Answers the payment as it now stands. The client asks for the fingerprint and retries on FINGERPRINT_NEEDED. */
export const markPaymentReceived = (id: number, body: MarkReceivedBody) =>
  api.post<CourierPayment>(`/owner/courier-payments/${id}/received`, body, { demo: () => demo.markReceived(id, body) });

/** GET /money/remittances → { rows, couriers, banks }: only `banks` (the money accounts) is read, for "Into". */
export type RemittancesForms = { banks: { id: number; name: string }[]; couriers: { id: number; name: string }[] };
export const getBankAccounts = () =>
  api.get<RemittancesForms>('/money/remittances', { query: { status: 'draft' }, demo: () => demo.remittances() }).then((r) => r.banks);
