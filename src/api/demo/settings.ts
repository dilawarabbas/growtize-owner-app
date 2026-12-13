import { ApiError } from '../client';
import type { AlertKind, AlertRule, AlertRuleChange, AlertRules, AlertsPage, Brief, NotificationChoices, NotificationSettings, OwnerAlert, Targets } from '../settings';

/** Sample data from the design canvas (Alerts, AlertRules, Notifications, Targets, Brief). Not real figures. */

const pkDay = (offsetDays: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date(Date.now() - offsetDays * 86400_000));
const at = (offsetDays: number, hhmm: string) => new Date(`${pkDay(offsetDays)}T${hhmm}:00+05:00`).toISOString();

/* ---------- alerts ---------- */

let readUpTo = 0;
let readIds = new Set<number>([5, 6]);

type Sample = Omit<OwnerAlert, 'readAt' | 'resolvedAt'> & { resolved?: string };

const samples: Sample[] = [
  { id: 12, key: 'no_website_orders', kind: 'operations', severity: 'red', title: 'No website orders: Aansa', text: 'No website order at Aansa for 2 open hours (the last at 13:22 on 29-11-2026). The website or its link to Growtize may be down.', link: { screen: 'today', id: null }, createdAt: at(0, '15:32') },
  { id: 11, key: 'courier_payment_created', kind: 'money', severity: 'green', title: 'Courier payment: Sonic', text: 'Sonic says it paid Rs 486,200 for 212 parcels (PAY-004417, 28-11-2026). Mark it received when the bank confirms.', link: { screen: 'courier_payment', id: 4420 }, createdAt: at(0, '15:28') },
  { id: 10, key: 'approval_waiting', kind: 'money', severity: 'amber', title: 'Waiting for you: refund', text: 'Refund of Rs 2,450 on #PS-118204 (Pansari) has waited 3 hours.', link: { screen: 'approval', id: 101 }, createdAt: at(0, '14:10') },
  { id: 9, key: 'city_returns', kind: 'couriers', severity: 'amber', title: 'Returns in Hyderabad: 24%', text: 'Hyderabad: 38 of 158 parcels dispatched in the last 14 days with a known outcome came back (24%).', link: { screen: 'couriers', id: null }, createdAt: at(0, '13:05') },
  { id: 8, key: 'parcels_silent', kind: 'couriers', severity: 'amber', title: 'Parcels silent', text: '37 parcels with the courier have had no news for 5 days or more (Sonic 29, Leopards 8).', link: { screen: 'parcels', id: null }, createdAt: at(0, '11:00') },
  { id: 7, key: 'competitor_below_floor', kind: 'market', severity: 'amber', title: 'Below our floor: Honey 500 g', text: 'Honey 500 g (Pansari), a best seller (Rs 312,000 in 30 days), is priced Rs 1,250, below our lowest price without a loss of Rs 1,260; the cheapest competitor asks Rs 1,190.', link: { screen: 'market_size', id: 412 }, createdAt: at(0, '06:10'), resolved: at(0, '12:10') },
  { id: 6, key: 'daily_brief', kind: 'operations', severity: 'info', title: 'Yesterday: 212 orders, Rs 1,900,000', text: 'Yesterday: 212 orders for Rs 1,900,000; delivered 214, returned 19; Rs 620,000 received from couriers.', link: { screen: 'brief', id: null }, createdAt: at(0, '09:00') },
  { id: 5, key: 'cash_short', kind: 'money', severity: 'red', title: 'Cash short soon', text: 'The cash forecast goes short on 04-12-2026 (in 5 days): Rs 120,000 short.', link: { screen: 'cash', id: null }, createdAt: at(1, '17:44'), resolved: at(1, '20:05') },
  { id: 4, key: 'new_device_sign_in', kind: 'security', severity: 'red', title: 'New sign-in on Growtize Pulse', text: 'owner signed in to Growtize Pulse on Pixel 8 at 09:20. Not you? Sign that phone out in Devices.', link: { screen: 'devices', id: null }, createdAt: at(1, '09:20') },
  { id: 3, key: 'courier_refuses', kind: 'couriers', severity: 'red', title: 'Courier refuses tracking: TCS Lahore', text: 'TCS Lahore refused or did not answer the tracking check at 06:00 on 28-11-2026; its parcels are not being followed.', link: { screen: 'couriers', id: null }, createdAt: at(1, '06:05'), resolved: at(1, '12:00') },
  { id: 2, key: 'role_changed', kind: 'security', severity: 'amber', title: 'Role changed: Packer', text: 'owner changed the rights of Packer at 18:40.', link: { screen: 'people', id: null }, createdAt: at(2, '18:40') },
  { id: 1, key: 'competitor_site_not_read', kind: 'market', severity: 'amber', title: 'Competitor site not read: herbalshop.pk', text: 'herbalshop.pk has not been read for 2 days or more (last read 26-11-2026).', link: { screen: 'competitor_sites', id: 3 }, createdAt: at(2, '06:00') },
];

const alerts = (): OwnerAlert[] =>
  samples.map(({ resolved, ...a }) => ({ ...a, resolvedAt: resolved ?? null, readAt: a.id <= readUpTo || readIds.has(a.id) ? a.createdAt : null }));

/** Newest first (by id), `before` an alert id, `next` the last id of the page when more are left. */
export function alertsPage(kind: AlertKind | null, before: number | null, limit: number): AlertsPage {
  const all = alerts();
  const matching = all.filter((a) => (!kind || a.kind === kind) && (before === null || a.id < before));
  const rows = matching.slice(0, limit);
  return { rows, unread: all.filter((a) => !a.readAt).length, next: matching.length > limit ? rows[rows.length - 1]!.id : null };
}

export function markRead(what: { ids: number[] } | { upTo: number }): { read: number; unread: number } {
  const before = alerts().filter((a) => !a.readAt).length;
  if ('ids' in what) readIds = new Set([...readIds, ...what.ids]);
  else readUpTo = Math.max(readUpTo, what.upTo);
  const unread = alerts().filter((a) => !a.readAt).length;
  return { read: before - unread, unread };
}

/* ---------- alert rules (as Growtize's ALERT_RULES) ---------- */

type Def = Omit<AlertRule, 'on' | 'limit' | 'time' | 'from' | 'to'> & { limit: number | null; time?: string; from?: string; to?: string };

const def = (key: string, label: string, kind: AlertKind, severity: AlertRule['severity'], help: string, limit: [AlertRule['unit'], number, number, number] | null, extra: Partial<Def> = {}): Def => ({
  key,
  label,
  kind,
  severity,
  help,
  alwaysOn: false,
  limit: limit ? limit[1] : null,
  unit: limit ? limit[0] : null,
  min: limit ? limit[2] : null,
  max: limit ? limit[3] : null,
  ...extra,
});

const ruleDefs: Def[] = [
  def('courier_payment_created', 'Courier payment created', 'money', 'green', 'A courier says it paid us: a new expected payment.', null),
  def('courier_payment_late', 'Courier payment late', 'money', 'amber', 'An expected courier payment not marked received this many days after the courier’s day.', ['days', 5, 1, 60]),
  def('cash_short', 'Cash short soon', 'money', 'red', 'The cash forecast goes below nothing within this many days.', ['days', 7, 1, 30]),
  def('approval_waiting', 'Approval waiting', 'money', 'amber', 'An approval request or a price batch has waited for you this many hours.', ['hours', 4, 1, 168]),
  def('sales_below_normal', 'Sales below normal', 'operations', 'amber', 'By this time, today’s sales are below this share of the same weekday last week up to the same time.', ['percent', 60, 5, 100], { time: '18:00' }),
  def('no_website_orders', 'No website orders', 'operations', 'red', 'A store’s website has taken no order for this many hours, counting only open hours (the website or its webhook may be down).', ['hours', 3, 1, 48], { from: '10:00', to: '23:00' }),
  def('order_waiting', 'Order waiting', 'operations', 'amber', 'The oldest order waiting to verify, pack or book has waited this many hours.', ['hours', 6, 1, 168]),
  def('stuck_orders', 'Stuck orders', 'operations', 'amber', 'Orders not yet with the courier that have not moved for this many days.', ['days', 2, 1, 30]),
  def('city_returns', 'Returns in a city', 'couriers', 'amber', 'Parcels dispatched in the last 14 days to a city came back more than this share of those with a known outcome (at least 10 known).', ['percent', 30, 5, 100]),
  def('parcels_silent', 'Parcels silent', 'couriers', 'amber', 'Parcels with the courier that it has said nothing about for this many days.', ['days', 5, 1, 30]),
  def('courier_refuses', 'Courier refuses tracking', 'couriers', 'red', 'A courier account refused or did not answer the last tracking check.', null),
  def('competitor_below_floor', 'Competitor below our floor', 'market', 'amber', 'A competitor sells one of our best sellers (this many sizes with most sales in 30 days) below our lowest price.', ['sizes', 20, 1, 200]),
  def('selling_below_cost', 'Selling below cost', 'market', 'red', 'A size that sold in the last 30 days is priced below its cost.', null),
  def('competitor_site_not_read', 'Competitor site not read', 'market', 'amber', 'A competitor’s website has not been read for this many days.', ['days', 2, 1, 30]),
  def('new_device_sign_in', 'New device sign-in', 'security', 'red', 'Someone signed in to Growtize Pulse on a phone. Always on.', null, { alwaysOn: true }),
  def('wrong_passwords', 'Many wrong passwords', 'security', 'red', 'This many failed sign-ins in 15 minutes, whoever they were for.', ['count', 10, 3, 500]),
  def('role_changed', 'Role or right changed', 'security', 'amber', 'A role, its rights or limits, or someone’s role was changed, or a person added.', null),
];

let rulesState: { saved: Record<string, Omit<AlertRuleChange, 'key'>>; version: number } = { saved: { stuck_orders: { on: false }, competitor_site_not_read: { on: false } }, version: 1 };

export function alertRules(): AlertRules {
  return {
    version: rulesState.version,
    rules: ruleDefs.map((d) => {
      const s: Partial<Omit<AlertRuleChange, 'key'>> = rulesState.saved[d.key] ?? {};
      return {
        ...d,
        on: d.alwaysOn || s.on !== false,
        limit: s.limit ?? d.limit,
        ...(d.time !== undefined && { time: s.time ?? d.time }),
        ...(d.from !== undefined && { from: s.from ?? d.from, to: s.to ?? d.to }),
      };
    }),
  };
}

const refuse = (status: number, code: string, title: string) => new ApiError(status, code, title);

/** As Growtize: only the rules sent change; a stale version 409 VERSION_CONFLICT; an always-on rule off 409 ACTION_NOT_ALLOWED. */
export function saveAlertRules(changes: AlertRuleChange[], version: number): AlertRules {
  if (version !== rulesState.version) throw refuse(409, 'VERSION_CONFLICT', 'These settings changed a moment ago (on another screen). Reload and try again.');
  const saved = { ...rulesState.saved };
  for (const c of changes) {
    const d = ruleDefs.find((x) => x.key === c.key);
    if (!d) throw refuse(409, 'ACTION_NOT_ALLOWED', `There is no alert rule "${c.key}".`);
    if (d.alwaysOn && !c.on) throw refuse(409, 'ACTION_NOT_ALLOWED', `"${d.label}" is always on.`);
    const { key: _key, ...rest } = c;
    void _key;
    saved[c.key] = { ...saved[c.key], ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) } as Omit<AlertRuleChange, 'key'>;
  }
  rulesState = { saved, version: rulesState.version + 1 };
  return alertRules();
}

/* ---------- notification settings ---------- */

let notif: NotificationChoices = {
  push: true,
  whatsapp: true,
  email: true,
  quietFrom: '23:00',
  quietTo: '08:00',
  redBreaksThrough: true,
  briefAt: '09:00',
  hideAmountsOnLockScreen: false,
  whatsappNumber: '3001234567',
  version: 1,
};

export const notificationSettings = (): NotificationSettings => ({ ...notif, pushServer: 'on', emailTo: ['owner@pansari.pk'] });

export function saveNotificationSettings(s: NotificationChoices): NotificationSettings {
  if (s.version !== notif.version) throw refuse(409, 'VERSION_CONFLICT', 'These settings changed a moment ago (on another screen). Reload and try again.');
  if (s.whatsapp && !s.whatsappNumber) throw refuse(409, 'ACTION_NOT_ALLOWED', 'Give your WhatsApp number to have red alerts sent there.');
  notif = { ...s, version: notif.version + 1 };
  return notificationSettings();
}

/* ---------- targets ---------- */

const STORES: Record<number, string> = { 1: 'Pansari', 2: 'Organic Kitchen', 3: 'Aansa' };
const sample: Record<number, string> = { 1: '8600000.00', 2: '1300000.00', 3: '600000.00' };
/** month → its saved targets and version (a month never saved: version 0, the sample targets for this month only) */
const targetStore: Record<string, { stores: Record<number, string | null>; version: number }> = {};

export function targets(month: string): Targets {
  const saved = targetStore[month];
  const thisMonth = pkDay(0).slice(0, 7);
  return {
    month,
    version: saved?.version ?? 0,
    stores: [1, 2, 3].map((storeId) => ({ storeId, store: STORES[storeId]!, sales: saved ? (saved.stores[storeId] ?? null) : month === thisMonth ? (sample[storeId] ?? null) : null })),
  };
}

export function saveTargets(month: string, stores: { storeId: number; sales: string | null }[], version: number): Targets {
  if (version !== (targetStore[month]?.version ?? 0)) throw refuse(409, 'VERSION_CONFLICT', 'Someone changed this month’s targets a moment ago. Reload and try again.');
  targetStore[month] = { stores: Object.fromEntries(stores.map((s) => [s.storeId, s.sales])), version: version + 1 };
  return targets(month);
}

/* ---------- daily brief (OwnerSummaryData) ---------- */

export function brief(day?: string): Brief {
  return {
    day: day ?? pkDay(1),
    taken: {
      orders: 212,
      amount: '1900000.00',
      bySource: [
        { source: 'website', orders: 151, amount: '1372000.00' },
        { source: 'phone', orders: 38, amount: '356000.00' },
        { source: 'whatsapp', orders: 23, amount: '172000.00' },
      ],
    },
    delivered: { orders: 214, amount: '1932000.00' },
    cancelled: { orders: 9, amount: '61000.00' },
    returned: { orders: 19, amount: '148000.00' },
    collected: { orders: 288, amount: '620000.00' },
    held: { items: 3, amount: '8400.00' },
    stuck: { toVerify: 4 },
    late: { pack: 7, book: 3, handover: 2, deliver: 12 },
    belowZero: { items: 2, names: ['Kalonji Oil 100 ml', 'Rose Water 250 ml'] },
    lowStock: 6,
    failedMessages: 3,
    failedDeliveries: { n: 4, notCalled: 1 },
    emailsWaiting: { n: 2, targetHours: 4, oldestHours: 7, byAddress: [{ address: "care@", n: 2 }] },
    monthClose: ['October 2026 has 2 draft journal entries.'],
    approvals: 7,
    courierPayments: { expected: 2, amount: '618650.00', oldest: '2026-11-22', overdue: 1, disputed: 0 },
    salesByStore: [
      { storeId: 1, storeName: 'Pansari', orders: 171, sales: '1560000.00' },
      { storeId: 2, storeName: 'Organic Kitchen', orders: 28, sales: '240000.00' },
      { storeId: 3, storeName: 'Aansa', orders: 13, sales: '100000.00' },
    ],
    bestSellers: [
      { catalogItemId: 101, name: 'Kalonji Oil', size: '100 ml', units: 64, sales: '44160.00' },
      { catalogItemId: 102, name: 'Honey', size: '500 g', units: 41, sales: '55350.00' },
      { catalogItemId: 103, name: 'Moringa Powder', size: '200 g', units: 33, sales: '17160.00' },
    ],
    approvalsDecided: {
      approved: 5,
      rejected: 1,
      items: [
        { id: 31, kind: 'refund', amount: '1450.00', unit: 'rupees', decidedBy: 'owner', decision: 'approved' },
        { id: 32, kind: 'points', amount: '600', unit: 'points', decidedBy: 'owner', decision: 'rejected' },
      ],
    },
  };
}
