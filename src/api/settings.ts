import { api } from './client';
import * as demo from './demo/settings';

/**
 * The owner's alerts, settings and daily brief (docs/prompts/GROWTIZE-PULSE-APIS.md §2 owner/brief, §5, §6).
 * Every route is owner-only and authenticated. Money is decimal text, as everywhere in Growtize.
 * Settings carry a `version`: a PUT with an old one answers 409, and the screen reloads.
 */

/* ---------- alerts ---------- */

export type AlertKind = 'money' | 'operations' | 'couriers' | 'market' | 'security';
export type AlertSeverity = 'red' | 'amber' | 'green' | 'info';

/** Where tapping an alert goes. `screen` names an app screen (see alertHref in src/lib/push.ts). */
export type AlertLink = { screen: string; id?: string | number | null };

/** An owner_alert row. Its text never carries a customer name or phone. */
export type OwnerAlert = {
  id: number;
  key: string;
  kind: AlertKind;
  severity: AlertSeverity;
  title: string;
  text: string;
  link: AlertLink | null;
  createdAt: string;
  readAt: string | null;
};

export type AlertsPage = { items: OwnerAlert[]; unread: number; nextBefore: string | null };

/** GET /owner/alerts?kind=&before=&limit= — newest first. */
export const getAlerts = (kind: AlertKind | null, before?: string | null, limit = 50) =>
  api.get<AlertsPage>('/owner/alerts', { query: { kind, before, limit }, demo: ({ query }) => demo.alertsPage(kind, query.before as string | undefined) });

/** POST /owner/alerts/read { ids } or { upTo } (every alert up to that time). */
export const markAlertsRead = (what: { ids: number[] } | { upTo: string }) =>
  api.post<void>('/owner/alerts/read', what, { demo: () => demo.markRead(what) });

/* ---------- alert rules ---------- */

export type RuleGroup = 'money' | 'operations' | 'couriers' | 'market' | 'security';

export type AlertRule = {
  key: string;
  group: RuleGroup;
  /** "A courier payment is late" */
  label: string;
  on: boolean;
  /** Always on (new device sign-in). */
  locked: boolean;
  limit: number | null;
  /** The limit in words: "1 day after it was due". */
  limitText: string;
  /** The limits the owner may pick from; empty when the rule has no limit to change. */
  choices: { value: number; text: string }[];
};

export type AlertRules = { rules: AlertRule[]; version: number };

/** GET /owner/alert-rules */
export const getAlertRules = () => api.get<AlertRules>('/owner/alert-rules', { demo: demo.alertRules });

/** PUT /owner/alert-rules { rules: [{ key, on, limit }], version } → the saved rules and their new version. */
export const putAlertRules = (rules: Pick<AlertRule, 'key' | 'on' | 'limit'>[], version: number) =>
  api.put<AlertRules>('/owner/alert-rules', { rules, version }, { demo: () => demo.saveAlertRules(rules) });

/* ---------- notification settings ---------- */

export type NotificationSettings = {
  push: boolean;
  whatsapp: boolean;
  email: boolean;
  /** "23:00"; both null when quiet hours are off. */
  quietFrom: string | null;
  quietTo: string | null;
  redBreaksThrough: boolean;
  /** "08:00" */
  briefAt: string;
  hideAmountsOnLockScreen: boolean;
  version: number;
};

/** GET /owner/notification-settings */
export const getNotificationSettings = () => api.get<NotificationSettings>('/owner/notification-settings', { demo: demo.notificationSettings });

/** PUT /owner/notification-settings → the saved settings and their new version. */
export const putNotificationSettings = (s: NotificationSettings) =>
  api.put<NotificationSettings>('/owner/notification-settings', s, { demo: () => demo.saveNotificationSettings(s) });

/* ---------- targets ---------- */

export type StoreTarget = {
  storeId: number;
  /** The month's sales target, or null when none is set. */
  sales: string | null;
  /** The month before: what the store sold up to the same day, for the hint under the field. */
  previous: { month: string; sales: string; throughDay: number } | null;
};

export type Targets = { month: string; stores: StoreTarget[]; version: number };

/** GET /owner/targets?month=YYYY-MM */
export const getTargets = (month: string) => api.get<Targets>('/owner/targets', { query: { month }, demo: () => demo.targets(month) });

/** PUT /owner/targets { month, stores: [{ storeId, sales }], version } */
export const putTargets = (month: string, stores: { storeId: number; sales: string }[], version: number) =>
  api.put<Targets>('/owner/targets', { month, stores, version }, { demo: () => demo.saveTargets(month, stores) });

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

export type PushToken = { id: number };

/** POST /owner/push-tokens { token, provider } — one per device session. */
export const postPushToken = (token: string, provider: 'fcm' | 'expo') =>
  api.post<PushToken>('/owner/push-tokens', { token, provider }, { demo: () => ({ id: 1 }) });

/** DELETE /owner/push-tokens/:id */
export const deletePushToken = (id: number) => api.del<void>(`/owner/push-tokens/${id}`, { demo: () => undefined });

/* ---------- daily brief ---------- */

export type Brief = {
  /** The day the brief is about (YYYY-MM-DD, Pakistan time). */
  day: string;
  /** When it was sent, or null if it has not gone out yet. */
  sentAt: string | null;
  sales: {
    total: string;
    orders: number;
    avgOrder: string;
    /** The same weekday a week before, to compare. */
    sameWeekdayLastWeek: string;
    byStore: { storeId: number; name: string; orders: number; sales: string }[];
  };
  delivered: number;
  returned: number;
  moneyReceived: string;
  approvals: { approved: number; rejected: number };
  bestSellers: { name: string; sold: number }[];
  /** "Worth a look today", already in words (no customer names). */
  lookAt: string[];
  /** Approvals waiting now. */
  approvalsWaiting: number;
};

/** GET /owner/brief?day= (yesterday when left out). */
export const getBrief = (day?: string | null) => api.get<Brief>('/owner/brief', { query: { day }, demo: demo.brief });
