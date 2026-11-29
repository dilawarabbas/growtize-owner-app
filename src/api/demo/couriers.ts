import type {
  ApplyBody,
  ApplyResult,
  CodAgeing,
  CodAgeingRow,
  CourierAnalytics,
  CourierAccount,
  CourierEvent,
  CourierLearning,
  CourierPayment,
  CourierPaymentDetail,
  CourierPaymentList,
  LearnedCourier,
  MarkReceivedBody,
  OrderBrief,
  OrderCourierPayment,
  OwnerCouriers,
  Parcel,
  ParcelBucket,
  ParcelFilters,
  ParcelPage,
  ParcelStatus,
  PaymentFilter,
  RemittancesForms,
  TrackingRun,
} from '../couriers';

/** Sample data from the design canvas (Couriers, Parcels, Courier payments, Cheque detail). Not real figures. */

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

/* ------------------------------------------------------------------ overview */

const monthKeys = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
const sonicMonths = [84.1, 85.0, 85.6, 86.4, 86.9, 87.5];
const leopardsMonths = [80.2, 81.5, 80.9, 82.4, 82.0, 83.1];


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
  codRow(21, 'CourierManager', 'Others', 6, 10000, 5),
];

const totals: ParcelBucket = { booked: 5248, delivered: 3902, returned: 412, lost: 18, cancelled: 0, unknown: 195, known: 4332, deliveredPct: 86.2, returnedPct: 9.1, medianDays: 3.2, daysCount: 3902 };

const share: Record<number, number> = { 1: 0.82, 2: 0.12, 3: 0.06 };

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
        { name: 'Others', ...scale(bucket(126, 78.6, 9.5, 4.6)), accounts: [{ id: 21, name: 'CourierManager', ...scale(bucket(126, 78.6, 9.5, 4.6)) }] },
      ],
      months: monthKeys.map((month, i) => ({ month, ...scale(bucket(5000, ((sonicMonths[i] ?? 85) + (leopardsMonths[i] ?? 82)) / 2, 9.4, 3.3)) })),
      cities: [
        { city: 'Lahore', ...scale(bucket(1640, 90.1, 6.0, 2.1)) },
        { city: 'Karachi', ...scale(bucket(1102, 85.4, 9.2, 3.4)) },
        { city: 'Hyderabad', ...scale(bucket(212, 72.0, 22.0, 4.2)) },
        { city: 'Sukkur', ...scale(bucket(96, 76.0, 19.0, 4.6)) },
        { city: 'Quetta', ...scale(bucket(88, 79.0, 17.0, 5.1)) },
        { city: 'Multan', ...scale(bucket(301, 88.0, 8.0, 3.0)) },
      ],
    },
    codAgeing: {
      rows: codRows.map((r) => ({ courier: r.courier, total: r.total, oldestDays: r.oldestDays, byBucket: r.byBucket })),
      total: { total: owed(736, 1260000), byBucket: { '0-7': owed(515, 882000), '8-15': owed(110, 189000), '16-30': owed(74, 126000), '31-60': owed(37, 63000), '60+': owed(0, 0) } },
    },
    withCourier: { delivered: n(214 + 58), returned: n(31 + 3), lost: n(3), cancelled: 0, moving: n(613), unclear: n(108), notEvaluated: 0 },
    groups: [
      { courierAccountId: SONIC, courier: 'Sonic', outcome: 'delivered', parcels: n(214) },
      { courierAccountId: SONIC, courier: 'Sonic', outcome: 'returned', parcels: n(31) },
      { courierAccountId: LEOPARDS, courier: 'Leopards', outcome: 'delivered', parcels: n(58) },
      { courierAccountId: LEOPARDS, courier: 'Leopards', outcome: 'returned', parcels: n(3) || 1 },
      { courierAccountId: LEOPARDS, courier: 'Leopards', outcome: 'lost', parcels: n(3) || 1 },
    ],
    lastCheck: { at: at(0, '15:05'), checked: 812, changed: 64, failed: 3, note: null, byPerson: false },
    refusing: [{ courierAccountId: SONIC_8, courier: 'Sonic account 8' }],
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
    const g = ownerCouriers(null).groups.find((x) => x.courierAccountId === body.group.courierAccountId && x.outcome === body.group.outcome);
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

export function accounts(): CourierAccount[] {
  const a = (id: number, name: string, company: string, withCourier: number): CourierAccount => ({ id, name, company, codAllowed: true, legacyAutoBooking: false, apiBooking: true, booksByApi: true, active: true, withCourier });
  return [a(SONIC, 'Sonic', 'Sonic', 390), a(SONIC_8, 'Sonic account 8', 'Sonic', 120), a(LEOPARDS, 'Leopards', 'Leopards', 205), a(21, 'CourierManager', 'Others', 6)];
}

/* ------------------------------------------------------------------ parcels */

type Row = [orderNo: string, store: number, courier: string, trk: string, city: string, sentDaysAgo: number, status: ParcelStatus, lastDaysAgo: number, lastAt: string, text: string, cod: number | null, paidDaysAgo: number | null];
const designRows: Row[] = [
  ['PS-118422', 1, 'Sonic', 'TRX 30412559871', 'Lahore', 1, 'out_for_delivery', 0, '14:22', 'Out for delivery', 2180, null],
  ['OK-20431', 2, 'Leopards', 'LE 7734410283', 'Karachi', 1, 'in_transit', 0, '09:40', 'Arrived at the Karachi station', 1460, null],
  ['PS-118377', 1, 'Sonic', 'TRX 30412551102', 'Faisalabad', 2, 'delivered', 0, '12:05', 'Delivered', 3320, null],
  ['AA-3391', 3, 'Sonic', 'TRX 30412549918', 'Hyderabad', 2, 'coming_back', 0, '10:30', 'Refused by the customer, returning to the shipper', 1890, null],
  ['PS-118204', 1, 'Sonic', 'TRX 30412188020', 'Lahore', 4, 'returned', 1, '14:10', 'Returned to the shipper', null, null],
  ['PS-118011', 1, 'Leopards', 'LE 7734398812', 'Quetta', 7, 'no_news', 5, '08:15', 'Left the Karachi hub', 2640, null],
  ['PS-117830', 1, 'Sonic', 'TRX 30411920077', 'Multan', 11, 'delivered', 8, '16:40', 'Delivered', 1150, 3],
];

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
  const out: Parcel[] = designRows.map(([orderNo, store, courier, trk, city, sent, status, lastDays, lastAt, text, cod, paid], i) => ({
    orderId: 118_500 - i,
    orderNo,
    store,
    courier,
    trackingNo: trk,
    city,
    dispatchedAt: at(sent, '16:32'),
    status,
    lastEvent: { text, at: at(lastDays, lastAt) },
    daysWithCourier: Math.max(1, sent - lastDays) || 1,
    cod: cod === null ? null : { amount: cod.toFixed(2), paid: paid !== null, paidAt: paid === null ? null : at(paid, '11:00') },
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
    const cod = i % 6 === 0 ? null : 900 + ((i * 173) % 3200);
    const paid = status === 'delivered' && i % 3 === 0;
    out.push({
      orderId: 117_800 - i,
      orderNo: `${store === 2 ? 'OK-20' : store === 3 ? 'AA-33' : 'PS-117'}${String(700 - i).padStart(3, '0')}`,
      store,
      courier: sonic ? 'Sonic' : 'Leopards',
      trackingNo: sonic ? `TRX 3041${String(1800000 - i * 917).padStart(7, '0')}` : `LE 77343${String(90000 - i * 31).padStart(5, '0')}`,
      city: CITIES[i % CITIES.length] ?? 'Lahore',
      dispatchedAt: at(sent, '17:10'),
      status,
      lastEvent: { text: TEXT[status], at: at(Math.max(0, sent - 2), '12:00') },
      daysWithCourier: Math.min(sent, 2 + (i % 4)),
      cod: cod === null ? null : { amount: cod.toFixed(2), paid, paidAt: paid ? at(Math.max(0, sent - 4), '11:00') : null },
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
      (!f.store || p.store === f.store) &&
      (!f.courier || (f.courier === LEOPARDS ? p.courier === 'Leopards' : p.courier === 'Sonic')) &&
      (!f.city || (p.city ?? '').toLowerCase() === f.city.toLowerCase()) &&
      (!f.codUnpaid || (p.cod !== null && !p.cod.paid)) &&
      (!q || (p.orderNo ?? '').toUpperCase().includes(q) || p.trackingNo.toUpperCase().replace(/\s+/g, '').includes(q)),
  );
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
    storeId: typeof p.store === 'number' ? p.store : 1,
    orderNo: p.orderNo,
    version: 4,
    state,
    placedAt: new Date(new Date(p.dispatchedAt).getTime() - DAY).toISOString(),
    paymentMethod: p.cod ? 'cod' : 'prepaid',
    paid: !!p.cod?.paid,
    totals: { total: p.cod?.amount ?? '1980.00' },
    customer: { city: p.city },
    booking: { requested: true, courierAccountId: p.courier === 'Leopards' ? LEOPARDS : SONIC, courierName: p.courier, trackingNo: p.trackingNo },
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
  list.push(e(`Arrived at the ${city} station`, Math.max(0, d - 1), '07:10'), e('Left the hub', d, '23:40'), e(`Picked up from ${p.store === 2 ? 'Organic Kitchen' : p.store === 3 ? 'Aansa' : 'Pansari'}`, d, '18:05'), e('Booked', d, '16:32'));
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

/* ------------------------------------------------------------------ courier payments */

const payList: CourierPayment[] = [
  { id: 41, version: 1, courier: 'Sonic', courierAccountId: SONIC, chequeNo: '004417', createdAt: at(0, '15:28'), amount: '486200.00', orders: 212, dueOn: day(2), status: 'expected', received: null },
  { id: 40, version: 1, courier: 'Leopards', courierAccountId: LEOPARDS, chequeNo: '77821', createdAt: at(2, '11:10'), amount: '132450.00', orders: 61, dueOn: day(1), status: 'expected', received: null },
  { id: 38, version: 2, courier: 'Leopards', courierAccountId: LEOPARDS, chequeNo: '77790', createdAt: at(4, '10:00'), amount: '98300.00', orders: 47, dueOn: day(-1), status: 'received', received: { amount: '98300.00', account: 'HBL', on: day(-1), smsRef: null, by: 'Dilawar Abbas' } },
  { id: 36, version: 2, courier: 'Sonic', courierAccountId: SONIC, chequeNo: '004391', createdAt: at(5, '15:02'), amount: '512900.00', orders: 231, dueOn: day(-3), status: 'received', received: { amount: '512900.00', account: 'HBL', on: day(-3), smsRef: 'FT26330551', by: 'Dilawar Abbas' } },
  { id: 33, version: 2, courier: 'Sonic', courierAccountId: SONIC, chequeNo: '004362', createdAt: at(8, '15:11'), amount: '455700.00', orders: 204, dueOn: day(-6), status: 'received', received: { amount: '454500.00', account: 'HBL', on: day(-6), smsRef: null, by: 'Dilawar Abbas' } },
];

export function payments(status: PaymentFilter): CourierPaymentList {
  const items = payList.filter((p) => status === 'all' || (status === 'expected' ? p.status !== 'received' : p.status === 'received'));
  const open = payList.filter((p) => p.status !== 'received');
  const got = payList.filter((p) => p.status === 'received');
  return {
    items,
    totals: {
      expected: open.reduce((a, p) => a + Number(p.amount), 0).toFixed(2),
      expectedCount: open.length,
      receivedThisMonth: (2940000 + got.slice(0, Math.max(0, got.length - 3)).reduce((a, p) => a + Number(p.received?.amount ?? 0), 0)).toFixed(2),
      receivedCount: 14 + Math.max(0, got.length - 3),
    },
  };
}

const sampleLines = [
  { orderNo: 'PS-118341', days: 1, amount: 2980, diff: null },
  { orderNo: 'PS-118255', days: 2, amount: 1210, diff: null },
  { orderNo: 'OK-20398', days: 2, amount: 1760, diff: 300 },
  { orderNo: 'PS-118122', days: 3, amount: 990, diff: null },
];

export function payment(id: number): CourierPaymentDetail {
  const p = payList.find((x) => x.id === id) ?? payList[0]!;
  const paid = Number(p.amount);
  const charges = Math.round(paid * 0.045);
  const tax = Math.round(paid * 0.005);
  const lines = sampleLines.map((l, i) => ({ orderId: 118_341 - i * 50, orderNo: l.orderNo, deliveredAt: at(l.days, '12:00'), amount: l.amount.toFixed(2), difference: l.diff === null ? null : l.diff.toFixed(2) }));
  for (let i = lines.length; i < p.orders; i++) {
    lines.push({ orderId: 118_100 - i, orderNo: `PS-11${String(8100 - i).padStart(4, '0')}`, deliveredAt: at(3 + (i % 4), '12:00'), amount: (900 + ((i * 211) % 3000)).toFixed(2), difference: i === 40 || i === 77 ? '-320.00' : null });
  }
  return {
    ...p,
    workedOut: { collected: (paid + charges + tax).toFixed(2), charges: charges.toFixed(2), tax: tax.toFixed(2), paid: p.amount },
    comparison: { matching: Math.max(0, p.orders - 3), paidMore: { count: 1, amount: '300.00' }, deductedMore: { count: 2, amount: '640.00' } },
    orderLines: lines,
  };
}

export function markReceived(id: number, body: MarkReceivedBody): CourierPayment {
  const i = payList.findIndex((x) => x.id === id);
  const p = payList[i] ?? payList[0]!;
  const bank = remittances().banks.find((b) => b.id === body.bankAccountId)?.name ?? 'Bank';
  const next: CourierPayment = { ...p, version: p.version + 1, status: 'received', received: { amount: body.amount, account: bank, on: body.receivedOn, smsRef: body.smsRef ?? null, by: 'You' } };
  if (i >= 0) payList[i] = next;
  return next;
}

export function remittances(): RemittancesForms {
  return {
    banks: [
      { id: 1012, name: 'HBL' },
      { id: 1015, name: 'Easypaisa' },
      { id: 1001, name: 'Cash in hand' },
    ],
    couriers: [
      { id: SONIC, name: 'Sonic' },
      { id: LEOPARDS, name: 'Leopards' },
    ],
  };
}

