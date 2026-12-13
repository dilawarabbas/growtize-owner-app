import { ApiError } from '../client';
import type {
  ApplyBody,
  ApplyResult,
  BankAccount,
  CodAgeing,
  CodAgeingRow,
  CourierAccountRef,
  CourierAnalytics,
  CourierEvent,
  CourierLearning,
  CourierMonth,
  CourierPayment,
  CourierPaymentDetail,
  CourierPaymentList,
  CourierPaymentOrder,
  LearnedCourier,
  MarkReceivedBody,
  MarkReceivedResult,
  OrderBrief,
  OrderCourierPayment,
  OwnerCouriers,
  Parcel,
  ParcelBucket,
  ParcelFilters,
  ParcelPage,
  ParcelStatus,
  PaymentFilter,
  TrackingRun,
} from '../couriers';

/** Sample data from the design canvas (Couriers, Parcels, Courier payments, Payment detail). Not real figures. */

const DAY = 86_400_000;
const now = () => Date.now();
/** An instant `days` ago at a Pakistan clock time (PKT is UTC+5, no daylight saving). */
const at = (days: number, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(now() - days * DAY + 5 * 3600_000);
  d.setUTCHours(h ?? 0, m ?? 0, 0, 0);
  return new Date(d.getTime() - 5 * 3600_000).toISOString();
};
/** A Pakistan day `days` from today, YYYY-MM-DD. */
const day = (days: number) => new Date(now() + days * DAY + 5 * 3600_000).toISOString().slice(0, 10);
const money = (n: number) => n.toFixed(2);

const bucket = (booked: number, deliveredPct: number, returnedPct: number, medianDays: number): ParcelBucket => {
  const delivered = Math.round(booked * deliveredPct * 0.0086);
  const returned = Math.round(booked * returnedPct * 0.0086);
  const lost = Math.round(booked * 0.0034);
  const unknown = Math.round(booked * 0.037);
  return { booked, delivered, returned, lost, cancelled: 0, unknown, known: delivered + returned + lost, deliveredPct, returnedPct, medianDays, daysCount: delivered };
};

const SONIC = 7;
const SONIC_8 = 8;
const LEOPARDS = 12;
const COURIER_MANAGER = 21;

const STORE_NAMES: Record<number, string> = { 1: 'Pansari', 2: 'Organic Kitchen', 3: 'Aansa' };

const ACCOUNTS: CourierAccountRef[] = [
  { id: COURIER_MANAGER, name: 'CourierManager', company: 'Others' },
  { id: LEOPARDS, name: 'Leopards', company: 'Leopards' },
  { id: SONIC, name: 'Sonic', company: 'Sonic' },
  { id: SONIC_8, name: 'Sonic account 8', company: 'Sonic' },
];

/* ------------------------------------------------------------------ overview */

/** the last twelve dispatch months; the design's six are the last six */
const monthKeys = ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
const sonicMonths = [82.0, 82.6, 83.1, 83.0, 83.7, 84.0, 84.1, 85.0, 85.6, 86.4, 86.9, 87.5];
const leopardsMonths = [79.0, 79.4, 78.8, 79.9, 80.3, 80.0, 80.2, 81.5, 80.9, 82.4, 82.0, 83.1];

const owed = (orders: number, amount: number) => ({ orders, amount: amount.toFixed(2) });
const codRow = (courierAccountId: number, courier: string, company: string, orders: number, amount: number, medianDays: number): CodAgeingRow => ({
  courierAccountId,
  courier,
  company,
  total: owed(orders, amount),
  byBucket: { '0-7': owed(Math.round(orders * 0.7), amount * 0.7), '8-15': owed(Math.round(orders * 0.15), amount * 0.15), '16-30': owed(Math.round(orders * 0.1), amount * 0.1), '31-60': owed(Math.round(orders * 0.05), amount * 0.05), '60+': owed(0, 0) },
  courierSaysPaid: owed(Math.round(orders * 0.2), amount * 0.2),
  oldSystem: owed(0, 0),
  oldestDays: 41,
  forecast: { medianDays, paidParcels: 900, thisWeek: owed(Math.round(orders * 0.6), amount * 0.6), nextWeek: owed(Math.round(orders * 0.3), amount * 0.3), overdue: owed(Math.round(orders * 0.1), amount * 0.1) },
});
const codRows: CodAgeingRow[] = [
  codRow(SONIC, 'Sonic', 'Sonic', 402, 640000, 2),
  codRow(SONIC_8, 'Sonic account 8', 'Sonic', 188, 300000, 2),
  codRow(LEOPARDS, 'Leopards', 'Leopards', 140, 310000, 3),
  codRow(COURIER_MANAGER, 'CourierManager', 'Others', 6, 10000, 5),
];

const totals: ParcelBucket = { booked: 5248, delivered: 3902, returned: 412, lost: 18, cancelled: 0, unknown: 195, known: 4332, deliveredPct: 86.2, returnedPct: 9.1, medianDays: 3.2, daysCount: 3902 };

const share: Record<number, number> = { 1: 0.82, 2: 0.12, 3: 0.06 };

/** the design's "with the courier now" figures (all stores) */
const NOW = { inTransit: 465, outForDelivery: 148, comingBack: 71, noNews: 37 };
/** the tracking setting's silent days */
const SILENT_DAYS = 5;

function months(n: (v: number) => number): CourierMonth[] {
  return monthKeys.map((month, i) => {
    const company = (name: string, booked: number, deliveredPct: number, returnedPct: number) => {
      const b = n(booked);
      return { name, booked: b, delivered: Math.round(b * deliveredPct * 0.0096), returned: Math.round(b * returnedPct * 0.0096), deliveredPct, returnedPct };
    };
    const sonic = company('Sonic', 3700 + i * 20, sonicMonths[i] ?? 85, 8.6);
    const leopards = company('Leopards', 1150 + i * 6, leopardsMonths[i] ?? 82, 11.0);
    const booked = sonic.booked + leopards.booked;
    const pct = (k: 'deliveredPct' | 'returnedPct') => (booked ? Math.round(((sonic[k] * sonic.booked + leopards[k] * leopards.booked) / booked) * 10) / 10 : null);
    return { month, deliveredPct: pct('deliveredPct'), returnedPct: pct('returnedPct'), companies: [leopards, sonic].filter((c) => c.booked > 0) };
  });
}

export function ownerCouriers(store: number | null): OwnerCouriers {
  const f = store ? (share[store] ?? 1) : 1;
  const n = (v: number) => Math.round(v * f);
  const scale = (b: ParcelBucket): ParcelBucket => ({ ...b, booked: n(b.booked), delivered: n(b.delivered), returned: n(b.returned), lost: n(b.lost), unknown: n(b.unknown), known: n(b.known), daysCount: n(b.daysCount) });
  return {
    analytics: {
      from: day(-29),
      to: day(0),
      totals: scale(totals),
      companies: [
        { name: 'Sonic', ...scale(bucket(3910, 87.5, 8.4, 3.0)), accounts: [{ id: SONIC, name: 'Sonic', ...scale(bucket(2700, 87.9, 8.1, 3.0)) }, { id: SONIC_8, name: 'Sonic account 8', ...scale(bucket(1210, 86.6, 9.0, 3.1)) }] },
        { name: 'Leopards', ...scale(bucket(1212, 83.1, 11.2, 3.8)), accounts: [{ id: LEOPARDS, name: 'Leopards', ...scale(bucket(1212, 83.1, 11.2, 3.8)) }] },
        { name: 'Others', ...scale(bucket(126, 78.6, 9.5, 4.6)), accounts: [{ id: COURIER_MANAGER, name: 'CourierManager', ...scale(bucket(126, 78.6, 9.5, 4.6)) }] },
      ],
      months: monthKeys.map((month, i) => ({ month, ...scale(bucket(4900, ((sonicMonths[i] ?? 85) + (leopardsMonths[i] ?? 82)) / 2, 9.4, 3.3)) })),
      cities: [
        { city: 'Lahore', ...scale(bucket(1640, 90.1, 6.0, 2.1)) },
        { city: 'Karachi', ...scale(bucket(1102, 85.4, 9.2, 3.4)) },
        { city: 'Hyderabad', ...scale(bucket(212, 72.0, 22.0, 4.2)) },
        { city: 'Sukkur', ...scale(bucket(96, 76.0, 19.0, 4.6)) },
        { city: 'Quetta', ...scale(bucket(88, 79.0, 17.0, 5.1)) },
        { city: 'Multan', ...scale(bucket(301, 88.0, 8.0, 3.0)) },
      ],
    },
    months: months(n),
    codAgeing: {
      rows: codRows.map((r) => ({ courierAccountId: r.courierAccountId, courier: r.courier, company: r.company, total: r.total, oldestDays: r.oldestDays, byBucket: r.byBucket })),
      total: { total: owed(736, 1260000), byBucket: { '0-7': owed(515, 882000), '8-15': owed(110, 189000), '16-30': owed(74, 126000), '31-60': owed(37, 63000), '60+': owed(0, 0) } },
    },
    withCourier: { delivered: n(214 + 58), returned: n(31 + 3), lost: n(3), cancelled: 0, moving: n(613), unclear: n(108), notEvaluated: 0 },
    now: { inTransit: n(NOW.inTransit), outForDelivery: n(NOW.outForDelivery), comingBack: n(NOW.comingBack), noNews: n(NOW.noNews), noNewsDays: SILENT_DAYS },
    groups: [
      { courierAccountId: SONIC, courier: 'Sonic', outcome: 'delivered', parcels: n(214) },
      { courierAccountId: SONIC, courier: 'Sonic', outcome: 'returned', parcels: n(31) },
      { courierAccountId: LEOPARDS, courier: 'Leopards', outcome: 'delivered', parcels: n(58) },
      { courierAccountId: LEOPARDS, courier: 'Leopards', outcome: 'returned', parcels: n(3) || 1 },
      { courierAccountId: LEOPARDS, courier: 'Leopards', outcome: 'lost', parcels: n(3) || 1 },
    ],
    lastCheck: { at: at(0, '15:05'), checked: 812, changed: 64, failed: 3, note: null, byPerson: false },
    refusing: [{ courierAccountId: SONIC_8, courier: 'Sonic account 8' }],
    courierAccounts: ACCOUNTS,
  };
}

/** GET /courier-tracking/analytics for the period before (all stores): the "+1.4 pts" comparison. */
export function previousAnalytics(q: { from: string; to: string }): CourierAnalytics {
  const a = ownerCouriers(null).analytics;
  return { ...a, from: q.from, to: q.to, totals: { ...totals, booked: 5011, deliveredPct: 84.8, returnedPct: 9.7, medianDays: 3.4 } };
}

function ids(count: number, from: number): number[] {
  return Array.from({ length: count }, (_, i) => from + i);
}

export function apply(body: ApplyBody): ApplyResult {
  if ('group' in body) {
    const g = ownerCouriers(body.group.storeId ?? null).groups.find((x) => x.courierAccountId === body.group.courierAccountId && x.outcome === body.group.outcome);
    return { applied: ids(g?.parcels ?? 0, 70_000 + body.group.courierAccountId * 1000), skipped: [] };
  }
  return { applied: body.orderIds, skipped: [] };
}

export function trackingRun(): TrackingRun {
  return { checked: 1, changed: 0, failed: 0, stoppedEarly: false, accounts: [{ accountId: SONIC, checked: 1, changed: 0, failed: 0, error: null }] };
}

export function learning(): CourierLearning {
  const c = (accountId: number, name: string, finished: number, returnPct: number): LearnedCourier => ({
    accountId, name, usable: true, judged: true, finished, delivered: Math.round(finished * (1 - returnPct / 100)), cameBack: Math.round((finished * returnPct) / 100),
    deliveredPct: 100 - returnPct, returnPct, medianDays: 3.5, shipment: '220.00', returnCost: '440.00', costPerDelivered: '286.00', costFrom: 'courier',
  });
  const city = (name: string, best: [number, string], couriers: LearnedCourier[]) => ({
    cityKey: name.toLowerCase(), city: name, current: { accountId: SONIC, name: 'Sonic' }, currentFrom: 'default' as const, best: { accountId: best[0], name: best[1] },
    verdict: best[0] === SONIC ? ('keep' as const) : ('change' as const), reason: '', outcome: null, mode: 'shadow' as const, couriers,
  });
  return {
    name: 'Courier choice learning', mode: 'shadow', settings: { days: 90, minParcels: 30, tiePercent: 5, runTime: '02:30' }, lastRunAt: at(0, '02:30'), computedAt: at(0, '02:31'), mayChangeMode: true,
    cities: [
      city('Hyderabad', [LEOPARDS, 'Leopards'], [c(SONIC, 'Sonic', 160, 25), c(LEOPARDS, 'Leopards', 52, 12)]),
      city('Sukkur', [SONIC, 'Sonic'], [c(SONIC, 'Sonic', 70, 17), c(LEOPARDS, 'Leopards', 26, 24)]),
      city('Quetta', [SONIC, 'Sonic'], [c(SONIC, 'Sonic', 60, 14), c(LEOPARDS, 'Leopards', 28, 23)]),
    ],
  };
}

export function codAgeing(): CodAgeing {
  const sum = (k: (r: CodAgeingRow) => { orders: number; amount: string }) => owed(codRows.reduce((a, r) => a + k(r).orders, 0), codRows.reduce((a, r) => a + Number(k(r).amount), 0));
  return {
    asOf: day(0),
    buckets: [{ key: '0-7', label: '0–7 days' }, { key: '8-15', label: '8–15 days' }, { key: '16-30', label: '16–30 days' }, { key: '31-60', label: '31–60 days' }, { key: '60+', label: 'Over 60 days' }],
    rows: codRows,
    total: {
      total: sum((r) => r.total),
      byBucket: { '0-7': sum((r) => r.byBucket['0-7']), '8-15': sum((r) => r.byBucket['8-15']), '16-30': sum((r) => r.byBucket['16-30']), '31-60': sum((r) => r.byBucket['31-60']), '60+': sum((r) => r.byBucket['60+']) },
      courierSaysPaid: sum((r) => r.courierSaysPaid),
      oldSystem: owed(0, 0),
      forecast: { thisWeek: sum((r) => r.forecast.thisWeek), nextWeek: sum((r) => r.forecast.nextWeek), overdue: sum((r) => r.forecast.overdue), noForecast: owed(0, 0) },
    },
    weeks: { thisWeek: { from: day(-6), to: day(0) }, nextWeek: { from: day(1), to: day(7) } },
    forecastMinParcels: 20,
    books: [{ accountId: 1130, name: 'Courier receivable', couriers: ['Sonic', 'Leopards'], balance: '1260000.00' }],
  };
}

/* ------------------------------------------------------------------ parcels */

type Row = [orderNo: string, store: number, account: number, trk: string, city: string, sentDaysAgo: number, status: ParcelStatus, lastDaysAgo: number, lastAt: string, text: string, cod: number | null, paidDaysAgo: number | null];
const designRows: Row[] = [
  ['PS-118422', 1, SONIC, 'TRX 30412559871', 'Lahore', 1, 'out_for_delivery', 0, '14:22', 'Out for delivery', 2180, null],
  ['OK-20431', 2, LEOPARDS, 'LE 7734410283', 'Karachi', 1, 'in_transit', 0, '09:40', 'Arrived at the Karachi station', 1460, null],
  ['PS-118377', 1, SONIC, 'TRX 30412551102', 'Faisalabad', 2, 'delivered', 0, '12:05', 'Delivered', 3320, null],
  ['AA-3391', 3, SONIC_8, 'TRX 30412549918', 'Hyderabad', 2, 'coming_back', 0, '10:30', 'Refused by the customer, returning to the shipper', 1890, null],
  ['PS-118204', 1, SONIC, 'TRX 30412188020', 'Lahore', 4, 'returned', 1, '14:10', 'Returned to the shipper', null, null],
  ['PS-118011', 1, LEOPARDS, 'LE 7734398812', 'Quetta', 7, 'no_news', 5, '08:15', 'Left the Karachi hub', 2640, null],
  ['PS-117830', 1, SONIC, 'TRX 30411920077', 'Multan', 11, 'delivered', 8, '16:40', 'Delivered', 1150, 3],
];
const accountName = (id: number) => ACCOUNTS.find((a) => a.id === id)?.name ?? `Account ${id}`;

const STATUSES: ParcelStatus[] = ['in_transit', 'out_for_delivery', 'coming_back', 'no_news', 'delivered', 'returned', 'lost', 'unknown'];
const CITIES = ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Sialkot', 'Gujranwala', 'Hyderabad'];
const TEXT: Record<ParcelStatus, string> = {
  in_transit: 'Left the hub',
  out_for_delivery: 'Out for delivery',
  coming_back: 'Returning to the shipper',
  no_news: 'Arrived at the station',
  delivered: 'Delivered',
  returned: 'Returned to the shipper',
  lost: 'Shipment lost',
  unknown: 'Booked',
};

function makeParcels(): Parcel[] {
  const out: Parcel[] = designRows.map(([orderNo, store, account, trk, city, sent, status, lastDays, lastAt, text, cod, paid], i) => ({
    orderId: 118_500 - i,
    orderNo,
    storeId: store,
    storeName: STORE_NAMES[store] ?? `Store ${store}`,
    courierAccountId: account,
    courier: accountName(account),
    trackingNo: trk,
    city,
    dispatchedAt: at(sent, '16:32'),
    status,
    lastEvent: { text, at: at(lastDays, lastAt) },
    daysWithCourier: Math.max(1, sent - lastDays) || 1,
    // PS-118377: Sonic paid it early into the wallet, so the books have it before Sonic says paid (Growtize #228)
    cod: cod === null ? null : { amount: cod.toFixed(2), paid: paid !== null, paidAt: paid === null ? null : at(paid, '11:00'), paidInBooks: paid !== null || orderNo === 'PS-118377' },
  }));
  // more parcels so paging can be tried; status weights follow the design's counts
  const weights: [ParcelStatus, number][] = [['delivered', 60], ['in_transit', 12], ['out_for_delivery', 6], ['returned', 9], ['coming_back', 3], ['no_news', 2], ['unknown', 6], ['lost', 2]];
  const pick = (i: number): ParcelStatus => {
    let k = (i * 37) % 100;
    for (const [s, w] of weights) {
      if (k < w) return s;
      k -= w;
    }
    return 'delivered';
  };
  for (let i = 0; i < 243; i++) {
    const status = pick(i);
    const sent = 1 + Math.floor(i / 9);
    const store = i % 7 === 0 ? 2 : i % 11 === 0 ? 3 : 1;
    const sonic = i % 4 !== 0;
    const account = !sonic ? LEOPARDS : i % 5 === 1 ? SONIC_8 : SONIC;
    const cod = i % 6 === 0 ? null : 900 + ((i * 173) % 3200);
    const paid = status === 'delivered' && i % 3 === 0;
    out.push({
      orderId: 117_800 - i,
      orderNo: `${store === 2 ? 'OK-20' : store === 3 ? 'AA-33' : 'PS-117'}${String(700 - i).padStart(3, '0')}`,
      storeId: store,
      storeName: STORE_NAMES[store] ?? `Store ${store}`,
      courierAccountId: account,
      courier: accountName(account),
      trackingNo: sonic ? `TRX 3041${String(1800000 - i * 917).padStart(7, '0')}` : `LE 77343${String(90000 - i * 31).padStart(5, '0')}`,
      city: CITIES[i % CITIES.length] ?? 'Lahore',
      dispatchedAt: at(sent, '17:10'),
      status,
      lastEvent: { text: TEXT[status], at: at(Math.max(0, sent - 2), '12:00') },
      daysWithCourier: Math.min(sent, 2 + (i % 4)),
      cod: cod === null ? null : { amount: cod.toFixed(2), paid, paidAt: paid ? at(Math.max(0, sent - 4), '11:00') : null, paidInBooks: paid },
    });
  }
  return out;
}

let parcelStore: Parcel[] | null = null;
const allParcels = () => (parcelStore ??= makeParcels());

const designCounts: Record<ParcelStatus, number> = { in_transit: 465, out_for_delivery: 148, coming_back: 71, no_news: 37, delivered: 3902, returned: 412, lost: 18, unknown: 195 };

export function parcels(f: ParcelFilters, offset: number): ParcelPage {
  const q = f.q.trim().toUpperCase().replace(/\s+/g, '');
  const base = allParcels().filter(
    (p) =>
      (!f.store || p.storeId === f.store) &&
      (!f.courier || p.courierAccountId === f.courier) &&
      (!f.city || (p.city ?? '').toLowerCase() === f.city.toLowerCase()) &&
      (!f.codUnpaid || (p.cod !== null && !p.cod.paid && !p.cod.paidInBooks)) &&
      (!q || (p.orderNo ?? '').toUpperCase().includes(q) || p.trackingNo.toUpperCase().replace(/\s+/g, '').includes(q)),
  );
  // counts follow every filter but status; with none, the design's figures
  const filtered = !f.store && !f.courier && !f.city && !f.codUnpaid && !q;
  const counts = filtered ? designCounts : (Object.fromEntries(STATUSES.map((s) => [s, base.filter((p) => p.status === s).length])) as Record<ParcelStatus, number>);
  const rows = f.status ? base.filter((p) => p.status === f.status) : base;
  const total = filtered ? (f.status ? designCounts[f.status] : Object.values(designCounts).reduce((a, b) => a + b, 0)) : rows.length;
  return { rows: rows.slice(offset, offset + 100), counts, total };
}

/* ------------------------------------------------------------------ one parcel */

function findParcel(id: number): Parcel {
  return allParcels().find((p) => p.orderId === id) ?? allParcels()[0]!;
}

export function order(id: number): OrderBrief {
  const p = findParcel(id);
  const state = p.status === 'delivered' ? 'completed' : p.status === 'returned' ? 'returned' : p.status === 'lost' ? 'lost' : 'in_transit';
  return {
    id,
    storeId: p.storeId,
    orderNo: p.orderNo,
    version: 4,
    state,
    placedAt: new Date(new Date(p.dispatchedAt).getTime() - DAY).toISOString(),
    paymentMethod: p.cod ? 'cod' : 'prepaid',
    paid: !!p.cod?.paid,
    totals: { total: p.cod?.amount ?? '1980.00' },
    customer: { city: p.city },
    booking: { requested: true, courierAccountId: p.courierAccountId, courierName: p.courier, trackingNo: p.trackingNo },
  };
}

export function events(id: number): CourierEvent[] {
  const p = findParcel(id);
  const city = p.city ?? 'Lahore';
  const sent = (new Date(p.dispatchedAt).getTime() - now()) / DAY;
  const d = Math.round(-sent);
  const e = (status: string, days: number, hhmm: string): CourierEvent => ({ status, at: at(days, hhmm), trackingNo: p.trackingNo, source: 'tracking' });
  const list: CourierEvent[] = [];
  if (p.lastEvent && p.lastEvent.text !== `Arrived at the ${city} station`) list.push({ status: p.lastEvent.text, at: p.lastEvent.at, trackingNo: p.trackingNo, source: 'tracking' });
  list.push(e(`Arrived at the ${city} station`, Math.max(0, d - 1), '07:10'), e('Left the hub', d, '23:40'), e(`Picked up from ${p.storeName}`, d, '18:05'), e('Booked', d, '16:32'));
  return list;
}

export function orderPayment(id: number): OrderCourierPayment {
  const p = findParcel(id);
  if (!p.cod || p.status !== 'delivered') return { askable: false, payment: null };
  return {
    askable: !p.cod.paid,
    payment: {
      status: p.cod.paid ? 'paid' : 'not_paid',
      statusText: p.cod.paid ? 'Paid' : 'Not paid',
      collected: p.cod.amount,
      charges: '210.00',
      payable: (Number(p.cod.amount) - 210).toFixed(2),
      paidAt: p.cod.paidAt,
      chargeDetail: { Delivery: '180.00', Fuel: '30.00' },
      checkedAt: at(0, '06:00'),
      error: null,
    },
  };
}


/* ------------------------------------------------------------------ courier payments (§4) */

const BANKS: BankAccount[] = [
  { id: 1012, name: 'HBL' },
  { id: 1015, name: 'Easypaisa' },
  { id: 1001, name: 'Cash in hand' },
];
const HBL = BANKS[0]!;
const OVERDUE_DAYS = 5;

const dmy = (ymd: string) => ymd.split('-').reverse().join('-');
const addDay = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** A payment as the demo keeps it: its orders, what the books expect, and the account its orders already went into. */
type DemoPayment = Omit<CourierPaymentDetail, 'banks'>;

/**
 * The orders of a payment. When the courier says what it paid, `courierPaid` is the order less the courier's charges
 * and GST (about 5%), the last one evened up so they add up to the payment; one order was paid Rs 300 more than it is.
 */
function demoOrders(seed: number, n: number, paid: number | null, inBooks: number): CourierPaymentOrder[] {
  const nos = ['PS-118341', 'PS-118255', 'OK-20398', 'PS-118122'];
  const raw = Array.from({ length: n }, (_, i) => 900 + ((i * 211 + seed * 7) % 3000));
  // order totals sized so that, less about 5%, they come to what the courier paid
  const f = paid === null ? 1 : paid / (0.95 * raw.reduce((a, v) => a + v, 0));
  const out: CourierPaymentOrder[] = raw.map((v, i) => {
    const total = Math.round((v * f) / 10) * 10;
    return {
      orderId: seed * 1000 + 118_000 - i,
      orderNo: nos[i] ?? `PS-11${String(8100 - i - seed).padStart(4, '0')}`,
      tracking: `TRX 3041${String(2_000_000 - seed * 977 - i * 131).padStart(7, '0')}`,
      total: money(total),
      courierPaid: paid === null ? null : money(i === 2 ? total + 300 : Math.round(total * 0.95)),
      inBooks: i < inBooks,
      blocked: null,
    };
  });
  if (paid !== null && out.length) {
    const sum = out.reduce((a, o) => a + Number(o.courierPaid), 0);
    const last = out[out.length - 1]!;
    last.courierPaid = money(Number(last.courierPaid) + paid - sum);
  }
  // two orders sent in one parcel: Growtize gives the whole parcel's amount on each of its orders
  if (paid !== null && out.length >= 5) {
    const a = out[3]!;
    const b = out[4]!;
    b.tracking = a.tracking;
    a.courierPaid = b.courierPaid = money(Number(a.courierPaid) + Number(b.courierPaid));
  }
  return out;
}

function demoPayment(p: {
  id: number;
  version: number;
  account: number;
  ref: string | null;
  issuedDaysAgo: number;
  orders: number;
  inBooks?: number;
  amount: number | null;
  status: CourierPayment['status'];
  received?: { daysAgo: number; amount: number; bankRef: string | null; note: string | null };
  postedInto?: BankAccount;
  bankLine?: { daysAgo: number; reference: string };
}): DemoPayment {
  const issuedOn = day(-p.issuedDaysAgo);
  const orders = demoOrders(p.id, p.orders, p.amount, p.status === 'received' ? p.orders : (p.inBooks ?? 0));
  const collected = orders.reduce((a, o) => a + Number(o.total), 0);
  const kept = p.amount === null ? null : collected - p.amount;
  return {
    id: p.id,
    version: p.version,
    courierAccountId: p.account,
    courier: accountName(p.account),
    ref: p.ref,
    label: p.ref ?? `paid ${dmy(issuedOn)}`,
    issuedOn,
    // orders in one parcel count once (demoOrders puts two in one parcel when there are 5 or more)
    parcels: new Set(orders.map((o) => o.tracking)).size,
    inBooks: orders.filter((o) => o.inBooks).length,
    amount: p.amount === null ? null : money(p.amount),
    collected: p.amount === null ? null : money(collected),
    charges: kept === null ? null : money(Math.round(kept * 0.84)),
    gst: kept === null ? null : money(kept - Math.round(kept * 0.84)),
    status: p.status,
    overdue: false,
    received: p.received ? { on: day(-p.received.daysAgo), amount: money(p.received.amount), bank: HBL.name, bankRef: p.received.bankRef, note: p.received.note } : null,
    expected: p.amount === null ? null : money(p.amount),
    postedInto: p.status === 'received' ? HBL : (p.postedInto ?? null),
    orders,
    bankLines: p.bankLine && p.amount !== null ? [{ id: 9000 + p.id, account: HBL.name, accountId: HBL.id, date: day(-p.bankLine.daysAgo), amount: money(p.amount), reference: p.bankLine.reference }] : [],
  };
}

/** The design's payments, plus a late CourierManager one (it says no amount) and a disputed Sonic one. */
const payList: DemoPayment[] = [
  demoPayment({ id: 41, version: 1, account: SONIC, ref: '004417', issuedDaysAgo: 0, orders: 212, amount: 486_200, status: 'expected' }),
  demoPayment({ id: 40, version: 1, account: LEOPARDS, ref: '77821', issuedDaysAgo: 2, orders: 61, inBooks: 2, amount: 132_450, status: 'expected', postedInto: HBL, bankLine: { daysAgo: 1, reference: 'FT26332904' } }),
  demoPayment({ id: 39, version: 1, account: COURIER_MANAGER, ref: null, issuedDaysAgo: 7, orders: 3, amount: null, status: 'expected' }),
  demoPayment({ id: 38, version: 2, account: LEOPARDS, ref: '77790', issuedDaysAgo: 4, orders: 47, amount: 98_300, status: 'received', received: { daysAgo: 1, amount: 98_300, bankRef: null, note: null } }),
  demoPayment({ id: 36, version: 2, account: SONIC, ref: '004391', issuedDaysAgo: 5, orders: 231, amount: 512_900, status: 'received', received: { daysAgo: 3, amount: 512_900, bankRef: 'FT26330551', note: null } }),
  demoPayment({ id: 33, version: 2, account: SONIC, ref: '004362', issuedDaysAgo: 8, orders: 204, amount: 455_700, status: 'disputed', received: { daysAgo: 6, amount: 454_500, bankRef: null, note: 'Rs 1,200 short: Sonic says a damaged parcel was charged back' } }),
];

/** overdue is worked out on each read, from today */
const live = (p: DemoPayment): DemoPayment => ({ ...p, overdue: p.status === 'expected' && p.issuedOn !== null && addDay(p.issuedOn, OVERDUE_DAYS) < day(0) });

const listRow = (p: DemoPayment): CourierPayment => {
  const { expected: _e, postedInto: _p, bankLines: _b, orders, ...rest } = live(p);
  return { ...rest, orders: orders.length };
};

export function payments(status: PaymentFilter): CourierPaymentList {
  const all = payList.map(live);
  const rows = all.filter((p) => status === 'all' || (status === 'open' ? p.status !== 'received' : p.status === status));
  const expected = all.filter((p) => p.status === 'expected');
  const oldest = expected.map((p) => p.issuedOn).filter((d): d is string => d !== null).sort()[0] ?? null;
  return {
    rows: rows.map(listRow),
    summary: {
      expected: expected.length,
      amount: money(expected.reduce((a, p) => a + Number(p.amount ?? 0), 0)),
      oldest,
      overdue: expected.filter((p) => p.overdue).length,
      disputed: all.filter((p) => p.status === 'disputed').length,
    },
    banks: BANKS,
    overdueDays: OVERDUE_DAYS,
  };
}

export function payment(id: number): CourierPaymentDetail {
  const p = payList.find((x) => x.id === id);
  if (!p) throw new ApiError(404, 'LINE_NOT_FOUND', 'That courier payment was not found.');
  return { ...live(p), banks: BANKS };
}

/** Mark received as the service does it: another amount than the books expect needs a note and leaves it Disputed. */
export function markReceived(id: number, body: MarkReceivedBody): MarkReceivedResult {
  const i = payList.findIndex((x) => x.id === id);
  const p = payList[i];
  if (!p) throw new ApiError(404, 'LINE_NOT_FOUND', 'That courier payment was not found.');
  if (body.version !== p.version) throw new ApiError(409, 'VERSION_CONFLICT', 'This courier payment changed a moment ago. Reload to see it.');
  if (p.status === 'received') throw new ApiError(409, 'ACTION_NOT_ALLOWED', 'This courier payment is already marked received.');
  const bank = BANKS.find((b) => b.id === body.bankAccountId);
  if (!bank) throw new ApiError(409, 'ACTION_NOT_ALLOWED', 'Choose the bank, cash or wallet account it came into.');
  if (p.postedInto && p.postedInto.id !== bank.id) throw new ApiError(409, 'ACTION_NOT_ALLOWED', `Some of its orders are already in the books in ${p.postedInto.name}: choose ${p.postedInto.name}.`);
  const note = body.note?.trim() || null;
  const received = { on: body.receivedOn, amount: body.amount, bank: bank.name, bankRef: body.bankRef?.trim() || null, note };
  let next: DemoPayment;
  let result: MarkReceivedResult['result'];
  if (p.expected !== null && Number(body.amount) !== Number(p.expected)) {
    if (!note || note.length < 3) throw new ApiError(409, 'ACTION_NOT_ALLOWED', `Rs ${body.amount} is not the Rs ${p.expected} the books expect: say why in a note (it is then marked Disputed and nothing is posted).`);
    next = { ...p, version: p.version + 1, status: 'disputed', received };
    result = { status: 'disputed', posted: 0, confirmed: 0 };
  } else {
    const confirmed = p.orders.filter((o) => o.inBooks).length;
    next = { ...p, version: p.version + 1, status: 'received', received, inBooks: p.orders.length, postedInto: bank, bankLines: [], orders: p.orders.map((o) => ({ ...o, inBooks: true })) };
    result = { status: 'received', posted: p.orders.length - confirmed, confirmed };
  }
  payList[i] = next;
  return { ...live(next), banks: BANKS, result };
}
