import type { AlertKind, AlertRule, AlertRules, AlertsPage, Brief, NotificationSettings, OwnerAlert, Targets } from '../settings';

/** Sample data from the design canvas (Alerts, AlertRules, Notifications, Targets, Brief). Not real figures. */

const pkDay = (offsetDays: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date(Date.now() - offsetDays * 86400_000));
const at = (offsetDays: number, hhmm: string) => `${pkDay(offsetDays)}T${hhmm}:00+05:00`;

/* ---------- alerts ---------- */

let readIds = new Set<number>([4, 5, 6, 7, 8, 9]);

const alerts = (): OwnerAlert[] =>
  [
    { id: 1, key: 'no_website_orders', kind: 'operations', severity: 'red', title: 'No Aansa website orders for 2 h 10 m', text: 'Usually 6 an hour at this time. The website may be down.', link: { screen: 'today' }, createdAt: at(0, '15:32') },
    { id: 2, key: 'courier_payment_created', kind: 'money', severity: 'green', title: 'Sonic made a payment: Rs 486,200', text: 'Cheque 004417 · 212 orders · expected in your bank by 01-12-2026', link: { screen: 'courier_payment', id: 'cp-004417' }, createdAt: at(0, '15:28') },
    { id: 3, key: 'returns_city_high', kind: 'couriers', severity: 'red', title: 'Returns in Hyderabad at 24% this week', text: 'Sonic · 38 of 158 parcels. Leopards returns 12% there.', link: { screen: 'couriers' }, createdAt: at(0, '13:05') },
    { id: 4, key: 'parcels_silent', kind: 'couriers', severity: 'amber', title: '37 parcels silent for 5+ days', text: 'No courier update since 24-11-2026 or earlier.', link: { screen: 'parcels' }, createdAt: at(0, '11:00') },
    { id: 5, key: 'competitor_below_floor', kind: 'market', severity: 'amber', title: 'Honey 500 g undercut below our floor', text: 'Lowest competitor Rs 1,190 · our floor Rs 1,260', link: { screen: 'market_item', id: 412 }, createdAt: at(0, '06:10') },
    { id: 6, key: 'daily_brief', kind: 'operations', severity: 'info', title: 'Daily brief: 212 orders, Rs 1.90 m', text: 'Saturday 28-11-2026 · +6% against last Saturday', link: { screen: 'brief', id: pkDay(2) }, createdAt: at(1, '08:00') },
    { id: 7, key: 'courier_payment_received', kind: 'money', severity: 'green', title: 'Leopards payment marked received', text: 'Rs 98,300 · cheque 77790 · by you', link: { screen: 'courier_payments' }, createdAt: at(1, '17:44') },
    { id: 8, key: 'new_device_sign_in', kind: 'security', severity: 'info', title: 'New sign-in on this phone', text: 'Pixel 8 · Lahore · if this was not you, sign it out', link: { screen: 'devices' }, createdAt: at(1, '09:20') },
    { id: 9, key: 'backup_done', kind: 'operations', severity: 'green', title: 'Nightly backup finished', text: 'Saved off-site at 03:12', link: null, createdAt: at(1, '03:12') },
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((a) => ({ ...a, kind: a.kind as AlertKind, severity: a.severity as OwnerAlert['severity'], readAt: readIds.has(a.id) ? a.createdAt : null }));

export function alertsPage(kind: AlertKind | null, before?: string): AlertsPage {
  const all = alerts();
  const items = all.filter((a) => (!kind || a.kind === kind) && (!before || a.createdAt < before));
  return { items, unread: all.filter((a) => !a.readAt).length, nextBefore: null };
}

export function markRead(what: { ids: number[] } | { upTo: string }) {
  const all = alerts();
  const ids = 'ids' in what ? what.ids : all.filter((a) => a.createdAt <= what.upTo).map((a) => a.id);
  readIds = new Set([...readIds, ...ids]);
}

/* ---------- alert rules ---------- */

const days = (ns: number[], word: (n: number) => string) => ns.map((n) => ({ value: n, text: word(n) }));
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

const ruleDefs: Omit<AlertRule, 'on' | 'limitText'>[] = [
  { key: 'courier_payment_created', group: 'money', label: 'A courier creates a payment (cheque)', locked: false, limit: null, choices: [] },
  { key: 'courier_payment_late', group: 'money', label: 'A courier payment is late', locked: false, limit: 1, choices: days([1, 2, 3, 5], (n) => `${plural(n, 'day')} after it was due`) },
  { key: 'cash_short', group: 'money', label: 'Cash will run short', locked: false, limit: 7, choices: days([3, 7, 14, 30], (n) => `within ${n} days`) },
  { key: 'approval_waiting', group: 'money', label: 'An approval waits too long', locked: false, limit: 2, choices: days([1, 2, 4, 8], (n) => `over ${plural(n, 'hour')}`) },
  { key: 'sales_below_normal', group: 'operations', label: 'Sales are below normal', locked: false, limit: 20, choices: days([10, 20, 30, 40], (n) => `${n}% under by 18:00`) },
  { key: 'no_website_orders', group: 'operations', label: 'No website orders', locked: false, limit: 2, choices: days([1, 2, 3, 4], (n) => `for ${plural(n, 'hour')}, 09:00 to 23:00`) },
  { key: 'order_waiting', group: 'operations', label: 'An order waits too long', locked: false, limit: 4, choices: days([2, 4, 6, 8], (n) => `over ${n} hours to verify or pack`) },
  { key: 'orders_stuck', group: 'operations', label: 'Orders are stuck', locked: false, limit: 1, choices: days([1, 2, 3], (n) => `over ${plural(n, 'day')}`) },
  { key: 'returns_city_high', group: 'couriers', label: 'Returns are high in a city', locked: false, limit: 20, choices: days([15, 20, 25, 30], (n) => `over ${n}% this week`) },
  { key: 'parcels_silent', group: 'couriers', label: 'Parcels go silent', locked: false, limit: 5, choices: days([3, 5, 7, 10], (n) => `no news for ${n} days`) },
  { key: 'courier_refuses_tracking', group: 'couriers', label: 'A courier refuses tracking', locked: false, limit: null, choices: [] },
  { key: 'competitor_below_floor', group: 'market', label: 'A competitor goes below our floor', locked: false, limit: null, choices: [] },
  { key: 'selling_below_cost', group: 'market', label: 'We sell below our cost', locked: false, limit: null, choices: [] },
  { key: 'competitor_site_not_read', group: 'market', label: 'A competitor site is not read', locked: false, limit: 2, choices: days([1, 2, 3, 7], (n) => `for ${plural(n, 'day')}`) },
  { key: 'new_device_sign_in', group: 'security', label: 'The owner signs in on a new device', locked: true, limit: null, choices: [] },
  { key: 'many_wrong_passwords', group: 'security', label: 'Many wrong passwords', locked: false, limit: 10, choices: days([5, 10, 20], (n) => `${n} in 15 minutes`) },
  { key: 'role_changed', group: 'security', label: 'A role or right is changed', locked: false, limit: null, choices: [] },
];

const fixedText: Record<string, string> = {
  courier_payment_created: 'Every one',
  courier_refuses_tracking: 'any account',
  competitor_below_floor: 'best sellers only',
  selling_below_cost: 'any size',
  new_device_sign_in: 'always',
  role_changed: 'every change',
};

let rulesState: { on: Record<string, boolean>; limit: Record<string, number | null>; version: number } = {
  on: { orders_stuck: false, competitor_site_not_read: false },
  limit: {},
  version: 1,
};

export function alertRules(): AlertRules {
  return {
    version: rulesState.version,
    rules: ruleDefs.map((d) => {
      const limit = d.key in rulesState.limit ? (rulesState.limit[d.key] ?? null) : d.limit;
      return {
        ...d,
        limit,
        on: d.locked || rulesState.on[d.key] !== false,
        limitText: fixedText[d.key] ?? d.choices.find((c) => c.value === limit)?.text ?? '',
      };
    }),
  };
}

export function saveAlertRules(rules: { key: string; on: boolean; limit: number | null }[]): AlertRules {
  const on = { ...rulesState.on };
  const limit = { ...rulesState.limit };
  for (const r of rules) {
    on[r.key] = r.on;
    limit[r.key] = r.limit;
  }
  rulesState = { on, limit, version: rulesState.version + 1 };
  return alertRules();
}

/* ---------- notification settings ---------- */

let notif: NotificationSettings = {
  push: true,
  whatsapp: true,
  email: false,
  quietFrom: '23:00',
  quietTo: '08:00',
  redBreaksThrough: true,
  briefAt: '08:00',
  hideAmountsOnLockScreen: false,
  version: 1,
};

export const notificationSettings = (): NotificationSettings => ({ ...notif });
export function saveNotificationSettings(s: NotificationSettings): NotificationSettings {
  notif = { ...s, version: notif.version + 1 };
  return { ...notif };
}

/* ---------- targets ---------- */

const targetStore: Record<string, Record<number, string>> = {};
const sample: Record<number, { sales: string; prev: string }> = {
  1: { sales: '8600000.00', prev: '8100000.00' },
  2: { sales: '1300000.00', prev: '1200000.00' },
  3: { sales: '600000.00', prev: '540000.00' },
};

function prevMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 2, 1));
  return d.toISOString().slice(0, 7);
}

let targetsVersion = 1;
export function targets(month: string): Targets {
  const saved = targetStore[month];
  return {
    month,
    version: targetsVersion,
    stores: [1, 2, 3].map((storeId) => ({
      storeId,
      sales: saved?.[storeId] ?? sample[storeId]?.sales ?? null,
      previous: { month: prevMonth(month), sales: sample[storeId]?.prev ?? '0.00', throughDay: 29 },
    })),
  };
}

export function saveTargets(month: string, stores: { storeId: number; sales: string }[]): Targets {
  targetStore[month] = Object.fromEntries(stores.map((s) => [s.storeId, s.sales]));
  targetsVersion += 1;
  return targets(month);
}

/* ---------- daily brief ---------- */

export function brief(): Brief {
  return {
    day: '2026-11-28',
    sentAt: '2026-11-29T08:00:00+05:00',
    sales: {
      total: '1900000.00',
      orders: 212,
      avgOrder: '8962.00',
      sameWeekdayLastWeek: '1792000.00',
      byStore: [
        { storeId: 1, name: 'Pansari', orders: 171, sales: '1560000.00' },
        { storeId: 2, name: 'Organic Kitchen', orders: 28, sales: '240000.00' },
        { storeId: 3, name: 'Aansa', orders: 13, sales: '100000.00' },
      ],
    },
    delivered: 214,
    returned: 19,
    moneyReceived: '620000.00',
    approvals: { approved: 5, rejected: 1 },
    bestSellers: [
      { name: 'Kalonji Oil 100 ml', sold: 64 },
      { name: 'Honey 500 g', sold: 41 },
      { name: 'Moringa Powder 200 g', sold: 33 },
    ],
    lookAt: [
      '63 orders waiting to pack; the oldest has waited 5.4 hours.',
      'Sonic’s payment of Rs 486,200 is due in your bank by 01-12-2026.',
      'Honey 500 g: a competitor is now below our floor.',
    ],
    approvalsWaiting: 7,
  };
}
