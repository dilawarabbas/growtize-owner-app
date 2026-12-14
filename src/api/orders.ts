import { api } from './client';
import type { Tone } from '@/ui/theme';
import { demoCourierEvents, demoIntelOrders, demoOrder, demoRealisedOrders } from './demo/orders';

/* ------------------------------------------------------------------ */
/* GET /orders/:id (existing: OrderQueries.page → OrderPage)            */
/* ------------------------------------------------------------------ */

export type OrderState =
  | 'to_verify'
  | 'payment_to_confirm'
  | 'form_missing'
  | 'procurement'
  | 'production'
  | 'to_pack'
  | 'to_book'
  | 'manual_booking'
  | 'in_transit'
  | 'on_hold'
  | 'not_responding'
  | 'returned'
  | 'refund'
  | 'lost'
  | 'completed'
  | 'cancelled'
  | 'fake'
  | 'blacklisted'
  | 'completed_legacy'
  | 'closed_legacy';

/** packages/db/src/orders/queries.ts OrderPage: the fields the phone reads (the rest is left out of the type). */
export type OrderPage = {
  id: number;
  storeId: number;
  orderNo: string | null;
  version: number;
  state: OrderState;
  heldFrom: OrderState | null;
  source: string;
  placedAt: string;
  paymentMethod: string;
  paid: boolean;
  totals: { subtotal: string; shipping: string; discount: string; legacyAdjustment: string; total: string };
  /** name, phone, email and address only to people who may see the store's orders; the phone never shows on screen */
  customer: { id: number | null; name: string | null; phone: string | null; email: string | null; address: string | null; city: string | null };
  booking: { requested: boolean; courierAccountId: number | null; courierName: string | null; trackingNo: string | null };
  refund: { requested: string | null; refunded: boolean };
  /** paid before delivery against a COD order (part payments, migration 537): the courier collects the total less this; optional for an older server */
  paidAhead?: string;
  flags: { sold: boolean; returnedByCourier: boolean; returnReceived: boolean; historyBeforeImport: boolean; replacementOf: number | null };
  lines: {
    id: number;
    itemName: string | null;
    sku: string | null;
    count: number;
    unitPrice: string;
    form: string | null;
    productName: string | null;
    packSize: string | null;
  }[];
  timeline: { at: string; type: string; detail: string; by: string }[];
};

export const getOrder = (id: number) => api.get<OrderPage>(`/orders/${id}`, { demo: () => demoOrder(id) });

/** packages/db/src/couriers/service.ts CourierEventView: what the courier reported, newest first. */
export type CourierEvent = { status: string; at: string; trackingNo: string | null; source: 'legacy' | 'tracking' };

export const getCourierEvents = (id: number) => api.get<CourierEvent[]>(`/orders/${id}/courier-events`, { demo: () => demoCourierEvents(id) });

export const STATE_LABEL: Record<OrderState, string> = {
  to_verify: 'To verify',
  payment_to_confirm: 'Payment to confirm',
  form_missing: 'Form missing',
  procurement: 'Procurement',
  production: 'Production',
  to_pack: 'To pack',
  to_book: 'To book',
  manual_booking: 'Manual booking',
  in_transit: 'With the courier',
  on_hold: 'On hold',
  not_responding: 'Not responding',
  returned: 'Returned',
  refund: 'Refund',
  lost: 'Lost',
  completed: 'Delivered',
  cancelled: 'Cancelled',
  fake: 'Fake',
  blacklisted: 'Black List',
  completed_legacy: 'Delivered (old system)',
  closed_legacy: 'Closed (old system)',
};

export function stateLabel(s: string): string {
  return STATE_LABEL[s as OrderState] ?? s.replace(/_/g, ' ');
}

export function stateTone(s: string): Tone {
  if (['returned', 'refund', 'lost', 'cancelled', 'fake', 'blacklisted'].includes(s)) return 'bad';
  if (['on_hold', 'not_responding', 'form_missing', 'payment_to_confirm'].includes(s)) return 'warn';
  if (['completed', 'completed_legacy'].includes(s)) return 'ok';
  if (s === 'in_transit') return 'info';
  return 'muted';
}

const PAYMENT: Record<string, string> = { cod: 'COD', bank_transfer: 'Bank transfer', easypaisa: 'Easypaisa', card: 'Card' };
export function paymentLabel(m: string): string {
  return PAYMENT[m] ?? m.replace(/_/g, ' ');
}

/* ------------------------------------------------------------------ */
/* Orders behind a figure                                              */
/* ------------------------------------------------------------------ */

/**
 * RealisedOrder (packages/db/src/reports/realised-profit.ts): the contract's main fields, plus paymentMethod, which
 * the service sends too (the contract's "…"). Customer names and ids are never read on the phone.
 */
export type RealisedOrder = {
  id: number;
  orderNo: string | null;
  storeId: number;
  placedAt: string;
  state: string;
  outcome: 'delivered' | 'returned' | 'lost';
  city: string | null;
  courierName: string;
  revenue: string;
  /** what the order earned after every cost, before marketing; null when a line has no cost */
  contribution: string | null;
  marginPercent: number | null;
  paymentMethod?: string;
  /** a return not received back yet: its goods count as a loss until it is (Growtize #247) */
  provisional?: boolean;
};

/** what happened to the order, telling a return not received yet apart from one received */
export function realisedOutcome(r: RealisedOrder): RealisedOrder['outcome'] | 'not_received' {
  return r.provisional ? 'not_received' : r.outcome;
}

export type RealisedOrders = { rows: RealisedOrder[]; total: number; offset: number; page: number };

export type RealisedQuery = { from: string; to: string; store?: string; by?: string; key?: string; outcome?: 'delivered' | 'came_back'; losing?: '1'; sort?: 'loss' | 'placed'; offset?: number };

/** GET /reports/realised-profit/orders?from=&to=&store=&by=&key=&outcome=&losing=1&sort=&offset= (100 a page) */
export const getRealisedOrders = (q: RealisedQuery) =>
  api.get<RealisedOrders>('/reports/realised-profit/orders', { query: q, demo: ({ query }) => demoRealisedOrders(query) });

/** packages/db/src/reports/order-intel.ts IntelOrder */
export type IntelOrder = {
  id: number;
  orderNo: string | null;
  storeId: number;
  placedAt: string;
  state: string;
  city: string | null;
  total: string;
  customer: string | null;
  /** what the group says about this order: its reason, outcome or channel */
  note: string;
};

export type IntelOrders = { rows: IntelOrder[]; total: number; more: boolean };

export type IntelQuery = { view: string; dim: string; key?: string; from: string; to: string; store?: string; bands?: string };

/** GET /reports/order-intel/orders?view=&dim=&key=&from=&to=&store=&bands= (500 at most) */
export const getIntelOrders = (q: IntelQuery) => api.get<IntelOrders>('/reports/order-intel/orders', { query: q, demo: () => demoIntelOrders() });
