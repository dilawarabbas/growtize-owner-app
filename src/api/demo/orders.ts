import type { CourierEvent, IntelOrders, OrderPage, RealisedOrder, RealisedOrders } from '../orders';

/** Sample data from the design canvas (OrderDetail, DrillOrders). Not real figures, not a real customer. */

const known: Record<number, { no: string; storeId: number }> = {
  90412: { no: 'PS-118204', storeId: 1 },
  90433: { no: 'OK-20417', storeId: 2 },
  90455: { no: 'PS-118377', storeId: 1 },
  90460: { no: 'AA-3391', storeId: 3 },
};

export function demoOrder(id: number): OrderPage {
  const o = baseOrder(id);
  // OK-20431 (the second parcel in Couriers › Parcels): a COD order paid Rs 500 ahead, still with the courier, which collects the rest
  if (id === 118_499) {
    return {
      ...o,
      storeId: 2,
      orderNo: 'OK-20431',
      totals: { subtotal: '1960.00', shipping: '0.00', discount: '0.00', legacyAdjustment: '0.00', total: '1960.00' },
      customer: { ...o.customer, city: 'Karachi' },
      booking: { requested: true, courierAccountId: 12, courierName: 'Leopards', trackingNo: 'LE 7734410283' },
      state: 'in_transit',
      paymentMethod: 'cod',
      paid: false,
      paidAhead: '500.00',
      refund: { requested: null, refunded: false },
      flags: { ...o.flags, returnedByCourier: false, returnReceived: false },
      lines: [o.lines[0]!, { id: 3, itemName: 'Rose Water 250 ml', sku: 'OK-0311', count: 1, unitPrice: '580.00', form: 'Bottle', productName: 'Rose Water', packSize: '250 ml' }],
      timeline: [
        { at: '2026-11-25T12:02:00.000Z', type: 'shipped', detail: 'Shipped with Leopards', by: 'Packing' },
        { at: '2026-11-24T09:30:00.000Z', type: 'payment', detail: 'Rs 500 paid ahead by bank transfer', by: 'Support desk' },
        { at: '2026-11-24T06:15:00.000Z', type: 'verified', detail: 'Verified · WhatsApp reply YES', by: 'Automation' },
      ],
    };
  }
  return o;
}

function baseOrder(id: number): OrderPage {
  const k = known[id] ?? { no: 'PS-118204', storeId: 1 };
  return {
    id,
    storeId: k.storeId,
    orderNo: k.no,
    version: 9,
    state: 'returned',
    heldFrom: null,
    source: 'website',
    placedAt: '2026-11-24T05:52:00.000Z',
    paymentMethod: 'bank_transfer',
    paid: true,
    totals: { subtotal: '2450.00', shipping: '0.00', discount: '0.00', legacyAdjustment: '0.00', total: '2450.00' },
    customer: { id: 20931, name: null, phone: '03000000000', email: null, address: null, city: 'Lahore' },
    booking: { requested: true, courierAccountId: 4, courierName: 'Sonic', trackingNo: 'TRX 30412188020' },
    refund: { requested: '2450.00', refunded: false },
    flags: { sold: true, returnedByCourier: true, returnReceived: true, historyBeforeImport: false, replacementOf: null },
    lines: [
      { id: 1, itemName: 'Kalonji Oil 100 ml', sku: 'PS-1203', count: 2, unitPrice: '690.00', form: 'Oil', productName: 'Kalonji Oil', packSize: '100 ml' },
      { id: 2, itemName: 'Honey 500 g', sku: 'PS-1202', count: 1, unitPrice: '1070.00', form: 'Jar', productName: 'Honey', packSize: '500 g' },
    ],
    timeline: [
      { at: '2026-11-29T07:40:00.000Z', type: 'refund', detail: 'Refund of Rs 2,450 asked', by: 'Support desk' },
      { at: '2026-11-28T09:10:00.000Z', type: 'returned', detail: 'Returned to shipper, box damaged', by: 'Courier' },
      { at: '2026-11-25T12:02:00.000Z', type: 'shipped', detail: 'Shipped with Sonic', by: 'Packing' },
      { at: '2026-11-24T06:15:00.000Z', type: 'verified', detail: 'Verified · WhatsApp reply YES', by: 'Automation' },
    ],
  };
}

export function demoCourierEvents(id: number): CourierEvent[] {
  if (id === 118_499)
    return [
      { status: 'Arrived at the Karachi station', at: '2026-11-27T04:40:00.000Z', trackingNo: 'LE 7734410283', source: 'tracking' },
      { status: 'Booked', at: '2026-11-25T12:02:00.000Z', trackingNo: 'LE 7734410283', source: 'tracking' },
    ];
  return [
    { status: 'Returned to shipper', at: '2026-11-28T09:10:00.000Z', trackingNo: 'TRX 30412188020', source: 'tracking' },
    { status: 'Refused, box damaged', at: '2026-11-27T08:30:00.000Z', trackingNo: 'TRX 30412188020', source: 'tracking' },
    { status: 'Out for delivery', at: '2026-11-27T04:05:00.000Z', trackingNo: 'TRX 30412188020', source: 'tracking' },
    { status: 'Booked', at: '2026-11-25T12:02:00.000Z', trackingNo: 'TRX 30412188020', source: 'tracking' },
  ];
}

const raw: [string, string, string, number, string, RealisedOrder['outcome']][] = [
  // order no, placed, payment, revenue, contribution, outcome
  ['PS-118390', '2026-11-28', 'cod', 1640, '-395.00', 'returned'],
  ['PS-118341', '2026-11-27', 'cod', 2980, '512.00', 'delivered'],
  ['PS-118302', '2026-11-27', 'cod', 860, '-352.00', 'returned'],
  ['PS-118255', '2026-11-26', 'cod', 1210, '141.00', 'delivered'],
  ['PS-118218', '2026-11-26', 'cod', 3450, '-470.00', 'returned'],
  ['PS-118160', '2026-11-25', 'bank_transfer', 2100, '388.00', 'delivered'],
  ['PS-118122', '2026-11-24', 'cod', 990, '-36.00', 'delivered'],
  ['PS-118077', '2026-11-24', 'cod', 1780, '-410.00', 'returned'],
  ['PS-118031', '2026-11-23', 'cod', 2240, '297.00', 'delivered'],
];

const realised: RealisedOrder[] = raw.map(([no, placed, pay, revenue, contribution, outcome], i) => ({
  id: 91000 + i,
  orderNo: no,
  storeId: 1,
  placedAt: `${placed}T07:00:00.000Z`,
  state: outcome === 'delivered' ? 'completed' : 'returned',
  outcome,
  paymentMethod: pay,
  city: 'Hyderabad',
  courierName: 'Sonic',
  revenue: `${revenue}.00`,
  contribution,
  marginPercent: Math.round((Number(contribution) / revenue) * 1000) / 10,
  // the newest return is still on its way back: a loss until received
  provisional: outcome === 'returned' && i === 0,
}));

export function demoRealisedOrders(q: Record<string, unknown>): RealisedOrders {
  let rows = realised;
  let total = 158;
  if (q.outcome === 'came_back') {
    rows = rows.filter((r) => r.outcome !== 'delivered');
    total = 38;
  } else if (q.outcome === 'delivered') {
    rows = rows.filter((r) => r.outcome === 'delivered');
    total = 120;
  }
  if (q.losing === '1') {
    rows = rows.filter((r) => Number(r.contribution) < 0);
    total = q.outcome === 'came_back' ? 38 : 52;
  }
  return { rows, total, offset: 0, page: 100 };
}

export function demoIntelOrders(): IntelOrders {
  return {
    rows: realised.map((r) => ({ id: r.id, orderNo: r.orderNo, storeId: r.storeId, placedAt: r.placedAt, state: r.state, city: r.city, total: r.revenue, customer: null, note: r.outcome === 'delivered' ? 'Delivered' : 'Refused at the door' })),
    total: 9,
    more: false,
  };
}
