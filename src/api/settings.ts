import { api } from './client';
import * as demo from './demo/settings';

/**
 * The owner's alerts, settings and daily brief (contract §2 owner/brief, §5, §6; changes 25–29).
 * Every route is owner-only and authenticated. Money is decimal text, as everywhere in Growtize.
 * Settings carry a `version`: a PUT with an old one answers 409 VERSION_CONFLICT, and the screen reloads.
 */

/* ---------- alerts ---------- */

export type AlertKind = 'money' | 'operations' | 'couriers' | 'market' | 'security';
export type AlertSeverity = 'red' | 'amber' | 'green' | 'info';

/**
 * Where tapping an alert goes (see alertHref in src/lib/push.ts). `screen` is one of Growtize's: courier_payment,
 * courier_payments, approval, price_batch, market_size, competitor_sites, cash, operations, couriers, parcels, market,
 * today, devices, people, brief; `id` the thing's id, or null.
 */
export type AlertLink = { screen: string; id: number | string | null };

/** An owner_alert row. Its words never carry a customer name or phone. */
export type OwnerAlert = {
  id: number;
  /** the rule's key (daily_brief for the brief) */
  key: string;
  kind: AlertKind;
  severity: AlertSeverity;
  title: string;
  text: string;
  link: AlertLink | null;
  createdAt: string;
  readAt: string | null;
  /** a condition that has ended (an event never is) */
  resolvedAt: string | null;
};

/** Newest first; `next` (an alert id, or null) is the next page's `before`. */
export type AlertsPage = { rows: OwnerAlert[]; unread: number; next: number | null };

export const ALERTS_PAGE = 50;

/** GET /owner/alerts?kind=&before=&limit= — before: an alert id (the last page's next); limit 1–100. */
export const getAlerts = (kind: AlertKind | null, before?: number | null, limit = ALERTS_PAGE) =>
  api.get<AlertsPage>('/owner/alerts', {
    query: { kind, before, limit: Math.min(100, Math.max(1, Math.round(limit))) },
    demo: ({ query }) => demo.alertsPage(kind, query.before === undefined || query.before === null ? null : Number(query.before), Number(query.limit ?? ALERTS_PAGE)),
  });

/** POST /owner/alerts/read { ids } or { upTo: id } (every alert up to and including that one), not both. */
export const markAlertsRead = (what: { ids: number[] } | { upTo: number }) =>
  api.post<{ read: number; unread: number }>('/owner/alerts/read', what, { demo: () => demo.markRead(what) });

/* ---------- alert rules ---------- */

export type AlertUnit = 'days' | 'hours' | 'percent' | 'count' | 'sizes';

export type AlertRule = {
  key: string;
  /** "Courier payment late" */
  label: string;
  kind: AlertKind;
  severity: AlertSeverity;
  /** what the rule watches, in a sentence */
  help: string;
  on: boolean;
  /** cannot be switched off (new device sign-in: 409 ACTION_NOT_ALLOWED) */
  alwaysOn: boolean;
  /** null (with unit, min and max) when the rule has no limit to set */
  limit: number | null;
  unit: AlertUnit | null;
  min: number | null;
  max: number | null;
  /** sales below normal: from when each day (hh:mm, Pakistan time) */
  time?: string;
  /** no website orders: the open hours that count (hh:mm, Pakistan time) */
  from?: string;
  to?: string;
};

export type AlertRules = { rules: AlertRule[]; version: number };

/** What a PUT sends for one rule: only what changes may be sent, but `on` always is. */
export type AlertRuleChange = { key: string; on: boolean; limit?: number | null; time?: string; from?: string; to?: string };

/** GET /owner/alert-rules (version 0: never saved) */
export const getAlertRules = () => api.get<AlertRules>('/owner/alert-rules', { demo: demo.alertRules });

/** PUT /owner/alert-rules { rules: only the rules that change, version } → every rule and the new version. */
export const putAlertRules = (rules: AlertRuleChange[], version: number) =>
  api.put<AlertRules>('/owner/alert-rules', { rules, version }, { demo: () => demo.saveAlertRules(rules, version) });

/* ---------- notification settings ---------- */

/** Whether Growtize's server sends push at all (never what is in its credentials). */
export type PushServer = 'off' | 'on' | 'unreadable';

/** What the owner sets (the PUT body, with version). */
export type NotificationChoices = {
  push: boolean;
  /** red alerts only, to whatsappNumber (needs one) */
  whatsapp: boolean;
  /** every alert but the brief, to emailTo */
  email: boolean;
  /** "23:00"; both null when quiet hours are off */
  quietFrom: string | null;
  quietTo: string | null;
  redBreaksThrough: boolean;
  /** the brief's push, "09:00"; null: none */
  briefAt: string | null;
  hideAmountsOnLockScreen: boolean;
  /** the owner's own number in Growtize's national form, "3001234567" (shown 0300-1234567); null: none */
  whatsappNumber: string | null;
  version: number;
};

export type NotificationSettings = NotificationChoices & {
  /** read-only */
  pushServer: PushServer;
  /** read-only: where alert e-mails go (Spike alerts' owner addresses, else the daily summary's) */
  emailTo: string[];
};

/** GET /owner/notification-settings */
export const getNotificationSettings = () => api.get<NotificationSettings>('/owner/notification-settings', { demo: demo.notificationSettings });

/**
 * PUT /owner/notification-settings → the saved settings and their new version. Growtize's schema is strict, so the
 * read-only pushServer and emailTo are never sent back.
 */
export const putNotificationSettings = (s: NotificationChoices) => {
  const body: NotificationChoices = {
    push: s.push,
    whatsapp: s.whatsapp,
    email: s.email,
    quietFrom: s.quietFrom,
    quietTo: s.quietTo,
    redBreaksThrough: s.redBreaksThrough,
    briefAt: s.briefAt,
    hideAmountsOnLockScreen: s.hideAmountsOnLockScreen,
    whatsappNumber: s.whatsappNumber,
    version: s.version,
  };
  return api.put<NotificationSettings>('/owner/notification-settings', body, { demo: () => demo.saveNotificationSettings(body) });
};

/** "3001234567" → "0300-1234567" (how the owner reads and types it). */
export const showMobile = (national: string | null) => (national && /^3\d{9}$/.test(national) ? `0${national.slice(0, 3)}-${national.slice(3)}` : '');

/**
 * A typed Pakistani mobile ("0300-1234567", "0300 1234567", "+92 300 1234567") → Growtize's national form
 * "3001234567"; "" → null (no number); undefined when it is not a mobile number.
 */
export function parseMobile(typed: string): string | null | undefined {
  let d = typed.replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('0092')) d = d.slice(4);
  else if (d.startsWith('92') && d.length === 12) d = d.slice(2);
  else if (d.startsWith('0')) d = d.slice(1);
  return /^3\d{9}$/.test(d) ? d : undefined;
}

/* ---------- targets ---------- */

export type StoreTarget = {
  storeId: number;
  store: string;
  /** The month's sales target, or null when none is set. */
  sales: string | null;
};

/** version 0 for a month never saved. */
export type Targets = { month: string; stores: StoreTarget[]; version: number };

/** GET /owner/targets?month=YYYY-MM */
export const getTargets = (month: string) => api.get<Targets>('/owner/targets', { query: { month }, demo: () => demo.targets(month) });

/** PUT /owner/targets { month, stores: [{ storeId, sales }], version } (sales null: no target for that store) */
export const putTargets = (month: string, stores: { storeId: number; sales: string | null }[], version: number) =>
  api.put<Targets>('/owner/targets', { month, stores, version }, { demo: () => demo.saveTargets(month, stores, version) });

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-12" → "December" */
export const monthName = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym;

/** Days in a "YYYY-MM" month. */
export const daysInMonth = (ym: string) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();

/**
 * The months the owner sets targets for: this month and the next two (Pakistan time). From the 20th the next month is
 * picked first, since that is the one being planned.
 */
export function targetMonths(now: Date = new Date()): { months: string[]; initial: string } {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(now).split('-').map(Number);
  const months = [0, 1, 2].map((k) => new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1 + k, 1)).toISOString().slice(0, 7));
  return { months, initial: ((d ?? 1) >= 20 ? months[1] : months[0]) ?? months[0]! };
}

/* ---------- push tokens ---------- */

export type PushToken = { id: number; provider: 'fcm' | 'expo'; createdAt: string };

/**
 * POST /owner/push-tokens { token, provider } (a Growtize Pulse session only) — one per device session. Only "fcm"
 * tokens are sent to (change 25), so the app sends its FCM device token.
 */
export const postPushToken = (token: string, provider: 'fcm') =>
  api.post<PushToken>('/owner/push-tokens', { token, provider }, { demo: () => ({ id: 1, provider, createdAt: new Date().toISOString() }) });

/** DELETE /owner/push-tokens/:id */
export const deletePushToken = (id: number) => api.del<void>(`/owner/push-tokens/${id}`, { demo: () => undefined });

/* ---------- daily brief ---------- */

type Counted = { orders: number; amount: string };

/**
 * GET /owner/brief: the daily summary e-mail's data (Growtize's buildOwnerSummary, OwnerSummaryData) for one Pakistan
 * day. Amounts are rupees as decimal text.
 */
export type Brief = {
  /** the day covered, YYYY-MM-DD (Pakistan time) */
  day: string;
  /** orders taken, every store, by source (website, phone, …) */
  taken: Counted & { bySource: ({ source: string } & Counted)[] };
  delivered: Counted;
  cancelled: Counted;
  returned: Counted;
  /** COD cash received from couriers (remittances posted) */
  collected: Counted;
  /** courier money waiting for a person: statement lines not matched, payouts left as drafts */
  held: { items: number; amount: string };
  /** stuck now: with the courier over 7 days, to verify over a day, to pack over 2 days */
  /** waiting to be verified more than a day (count, as of now) */
  stuck: { toVerify: number };
  /** late orders by stage against Settings › Order display › Dispatch times (counts, as of now; contract §2) */
  late: { pack: number; book: number; handover: number; deliver: number };
  belowZero: { items: number; names: string[] };
  lowStock: number;
  failedMessages: number;
  /** customer e-mails waiting past the reply target, when any */
  emailsWaiting?: { n: number; targetHours: number; oldestHours: number | null; byAddress: { address: string; n: number }[] };
  /** failed deliveries with an open call task now, and how many have had no call yet, when any */
  failedDeliveries?: { n: number; notCalled: number };
  /** why the month waiting to close cannot, in sentences */
  monthClose: string[];
  /** approval requests waiting for the owner (left out when none) */
  approvals?: number;
  /** courier payments expected (left out when none expected or disputed); oldest: the oldest courier day */
  courierPayments?: { expected: number; amount: string; oldest: string | null; overdue: number; disputed: number };
  /** Mondays: customer-data issues new this week */
  customerData?: { newIssues: number; bySection: { label: string; count: number }[] };
  /** Contract row 31 (feat/da-pulse-brief): shown only when present. Sales only, so orders can differ from `taken` (which
   *  counts cancelled ones too). */
  salesByStore?: { storeId: number; storeName: string; orders: number; sales: string }[];
  /** the day's top 10 */
  bestSellers?: { catalogItemId: number; name: string; size: string | null; units: number; sales: string }[];
  approvalsDecided?: { approved: number; rejected: number; items: { id: number; kind: string; amount: string | null; unit: 'rupees' | 'points'; decidedBy: string; decision: 'approved' | 'rejected' }[] };
};

/** GET /owner/brief?day= (yesterday when left out). */
export const getBrief = (day?: string | null) => api.get<Brief>('/owner/brief', { query: { day }, demo: ({ query }) => demo.brief(query.day as string | undefined) });
