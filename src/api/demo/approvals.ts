import type { ApprovalDecision, ApprovalList, ApprovalRow, ApprovalStatus, Inbox, InboxItem, InboxKind, PriceBatch, RepairRow, RepairState } from '../approvals';

/** Sample data from the design canvas (Approvals, ApprovalDetail, PriceBatch, StockRepair, ApprovalHistory). Not real figures. */

const minsAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

/** What was decided in this demo session, so the lists move on like the real ones. */
const decided = new Map<string, { status: ApprovalStatus; note: string | null; at: string }>();
const key = (source: InboxItem['source'], id: number) => `${source}:${id}`;

function inboxRows(): InboxItem[] {
  return [
    { source: 'approval', id: 101, version: 1, kind: 'refund', store: 'Pansari', storeId: 1, title: 'PS-118204', amount: '2450.00', reason: 'Parcel came back damaged; the customer paid by bank transfer.', askedBy: 'Support desk', askedAt: minsAgo(180), needsFingerprint: true },
    { source: 'approval', id: 102, version: 1, kind: 'refund', store: 'Organic Kitchen', storeId: 2, title: 'OK-20417', amount: '1180.00', reason: 'Wrong jar sent; the customer keeps it.', askedBy: 'Support desk', askedAt: minsAgo(60), needsFingerprint: true },
    { source: 'approval', id: 103, version: 1, kind: 'discount', store: 'Pansari', storeId: 1, title: 'PS-118377', amount: '800.00', reason: 'Repeat customer, 12 items in one phone order.', askedBy: 'Phone orders', askedAt: minsAgo(52), needsFingerprint: true },
    { source: 'approval', id: 104, version: 1, kind: 'discount', store: 'Aansa', storeId: 3, title: 'AA-3391', amount: '650.00', reason: 'Matched to the offer on the website.', askedBy: 'Phone orders', askedAt: minsAgo(25), needsFingerprint: true },
    { source: 'price_batch', id: 31, version: 2, kind: 'price', store: 'Pansari', storeId: 1, title: '14 sizes · avg +6.2%', amount: '38000.00', reason: 'From Market suggestions; 2 sizes go above the market median.', askedBy: 'Catalog', askedAt: minsAgo(120), needsFingerprint: true },
    { source: 'stock_repair', id: 12, version: 1, kind: 'stock', store: 'Pansari', storeId: 1, title: 'Kalonji Oil 100 ml · 42 → 31', amount: '-6820.00', reason: 'Counted 28-11-2026; 11 bottles short since the last count.', askedBy: 'Stock repair', askedAt: minsAgo(120), needsFingerprint: true },
    { source: 'approval', id: 105, version: 1, kind: 'points', store: 'Pansari', storeId: 1, title: 'Customer C-20931', amount: '750', reason: 'Goodwill for a delayed order.', askedBy: 'Loyalty desk', askedAt: minsAgo(40), needsFingerprint: true },
  ];
}

/** Oldest asked first, 50 a page, as Growtize answers. */
export function demoInbox(kind: InboxKind | undefined, offset: number): Inbox {
  const rows = inboxRows()
    .filter((r) => !decided.has(key(r.source, r.id)))
    .filter((r) => !kind || r.kind === kind || (kind === 'discount' && r.kind === 'phone_order'))
    .sort((a, b) => a.askedAt.localeCompare(b.askedAt));
  return { rows: rows.slice(offset, offset + 50), total: rows.length };
}

const pending: ApprovalRow[] = [
  { id: 101, action: 'refund', label: 'Refund', summary: 'Refund of Rs 2,450 on #PS-118204', amount: '2450.00', unit: 'rupees', storeId: 1, store: 'Pansari', entity: { type: 'order', id: 90412, ref: '#PS-118204' }, reason: 'Parcel came back damaged; the customer paid by bank transfer.', requestedBy: 'Support desk', requestedAt: minsAgo(180), status: 'pending', decidedBy: null, decidedAt: null, decisionNote: null, changedSince: false, version: 1 },
  { id: 102, action: 'refund', label: 'Refund', summary: 'Refund of Rs 1,180 on #OK-20417', amount: '1180.00', unit: 'rupees', storeId: 2, store: 'Organic Kitchen', entity: { type: 'order', id: 90433, ref: '#OK-20417' }, reason: 'Wrong jar sent; the customer keeps it.', requestedBy: 'Support desk', requestedAt: minsAgo(60), status: 'pending', decidedBy: null, decidedAt: null, decisionNote: null, changedSince: false, version: 1 },
  { id: 103, action: 'order_discount', label: 'Order discount', summary: 'Discount of Rs 800 on #PS-118377', amount: '800.00', unit: 'rupees', storeId: 1, store: 'Pansari', entity: { type: 'order', id: 90455, ref: '#PS-118377' }, reason: 'Repeat customer, 12 items in one phone order.', requestedBy: 'Phone orders', requestedAt: minsAgo(52), status: 'pending', decidedBy: null, decidedAt: null, decisionNote: null, changedSince: false, version: 1 },
  { id: 104, action: 'order_discount', label: 'Order discount', summary: 'Discount of Rs 650 on #AA-3391', amount: '650.00', unit: 'rupees', storeId: 3, store: 'Aansa', entity: { type: 'order', id: 90460, ref: '#AA-3391' }, reason: 'Matched to the offer on the website.', requestedBy: 'Phone orders', requestedAt: minsAgo(25), status: 'pending', decidedBy: null, decidedAt: null, decisionNote: null, changedSince: false, version: 1 },
  { id: 105, action: 'points', label: 'Loyalty points added by hand', summary: '750 points for Customer 20931', amount: '750', unit: 'points', storeId: 1, store: 'Pansari', entity: { type: 'customer', id: 20931, ref: 'Customer 20931' }, reason: 'Goodwill for a delayed order.', requestedBy: 'Loyalty desk', requestedAt: minsAgo(40), status: 'pending', decidedBy: null, decidedAt: null, decisionNote: null, changedSince: false, version: 1 },
];

const today = (h: number, m: number) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const daysAgo = (n: number, h: number, m: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

const past = (id: number, action: ApprovalRow['action'], ref: string, entityType: 'order' | 'customer', amount: string, status: ApprovalStatus, at: string, note: string | null, by = 'Owner'): ApprovalRow => ({
  id,
  action,
  label: action,
  summary: ref,
  amount,
  unit: action === 'points' ? 'points' : 'rupees',
  storeId: 1,
  store: 'Pansari',
  entity: { type: entityType, id: entityType === 'customer' ? Number(ref.replace(/\D/g, '')) : id + 80000, ref: entityType === 'order' ? `#${ref}` : `Customer ${ref.replace(/\D/g, '')}` },
  reason: '',
  requestedBy: 'Support desk',
  requestedAt: at,
  status,
  decidedBy: status === 'expired' ? null : by,
  decidedAt: at,
  decisionNote: note,
  changedSince: false,
  version: 2,
});

const history: ApprovalRow[] = [
  past(91, 'refund', 'AA-3360', 'order', '1450.00', 'approved', today(11, 20), null),
  past(90, 'order_discount', 'PS-118120', 'order', '700.00', 'approved', today(10, 5), null),
  past(89, 'points', 'C-18877', 'customer', '600', 'rejected', daysAgo(1, 18, 40), 'Not a loyalty case'),
  past(88, 'courier_writeoff', 'PS-117455', 'order', '2180.00', 'approved', daysAgo(1, 12, 15), 'Courier lost it'),
  past(87, 'order_discount', 'OK-20380', 'order', '900.00', 'expired', daysAgo(2, 15, 0), 'The order changed after this was asked (someone worked on it), so nothing was done.'),
  past(86, 'refund', 'PS-117201', 'order', '3200.00', 'rejected', daysAgo(3, 16, 30), 'Replace instead'),
];

export function demoApprovals(status: ApprovalStatus | 'all' | undefined): ApprovalList {
  const nowPending = pending.filter((r) => !decided.has(key('approval', r.id)));
  const justDecided = pending
    .filter((r) => decided.has(key('approval', r.id)))
    .map((r) => {
      const d = decided.get(key('approval', r.id))!;
      return { ...r, status: d.status, decidedBy: 'Owner', decidedAt: d.at, decisionNote: d.note, version: r.version + 1 };
    });
  const all = [...nowPending, ...justDecided, ...history];
  const rows = !status || status === 'pending' ? nowPending : status === 'all' ? all : all.filter((r) => r.status === status);
  return { rows, total: rows.length, pending: nowPending.length };
}

export function demoApprove(id: number, version: number): ApprovalDecision {
  const r = pending.find((x) => x.id === id);
  decided.set(key('approval', id), { status: 'approved', note: null, at: new Date().toISOString() });
  return { id, status: 'approved', message: r ? `Approved: ${r.summary}.` : 'Approved.', version: version + 1 };
}

export function demoReject(id: number, version: number, note: string): ApprovalDecision {
  decided.set(key('approval', id), { status: 'rejected', note, at: new Date().toISOString() });
  return { id, status: 'rejected', message: 'Rejected. Nothing was done.', version: version + 1 };
}

/* price batch */

const batchLines: [string, number, number, number][] = [
  // name, old, new, cost
  ['Ashwagandha Powder 100 g', 450, 495, 349],
  ['Black Seed Honey 250 g', 980, 1090, 737],
  ['Honey 500 g', 1350, 1290, 1063],
  ['Kalonji Oil 100 ml', 690, 649, 500],
  ['Moringa Powder 200 g', 520, 590, 424],
  ['Neem Powder 200 g', 260, 290, 220],
  ['Rose Water 250 ml', 220, 240, 182],
  ['Shilajit Resin 20 g', 2400, 2650, 1803],
  ['Amla Powder 200 g', 280, 310, 215],
  ['Castor Oil 200 ml', 340, 365, 262],
  ['Fenugreek Seeds 250 g', 190, 210, 150],
  ['Olive Oil 250 ml', 890, 940, 712],
  ['Sidr Honey 500 g', 2950, 3150, 2280],
  ['Triphala Powder 100 g', 320, 345, 251],
];

const markup = (cost: number, price: number) => Math.round(((price - cost) / cost) * 10_000) / 100;

export function demoPriceBatch(id: number): PriceBatch {
  const status = decided.get(key('price_batch', id))?.status;
  return {
    id,
    storeId: 1,
    storeName: 'Pansari',
    status: status === 'approved' ? 'applied' : status === 'rejected' ? 'discarded' : 'pending',
    summary: '14 sizes from Market suggestions',
    note: 'From Market suggestions; 2 sizes go above the market median.',
    sizes: batchLines.length,
    version: 2,
    createdAt: minsAgo(120),
    createdBy: 'Catalog',
    appliedAt: null,
    appliedBy: null,
    undoneAt: null,
    rule: { mode: 'percent', value: 6, rounding: 5 },
    totals: { raised: 12, lowered: 2, belowCostBefore: 0, belowCostAfter: 0, skipped: 0, bundles: 1 },
    leftOut: {},
    lines: batchLines.map(([name, o, n, c], i) => ({
      catalogItemId: 500 + i,
      name,
      sku: `PS-${1200 + i}`,
      productId: 40 + i,
      oldPrice: `${o}.00`,
      newPrice: `${n}.00`,
      cost: `${c}.00`,
      markupBefore: markup(c, o),
      markupAfter: markup(c, n),
      outcome: 'pending',
    })),
    offset: 0,
  };
}

export function demoApplyBatch(id: number, version: number) {
  decided.set(key('price_batch', id), { status: 'approved', note: null, at: new Date().toISOString() });
  return { version: version + 1, applied: batchLines.length, skipped: 0, bundles: 1 };
}

export function demoDiscardBatch(id: number, version: number) {
  decided.set(key('price_batch', id), { status: 'rejected', note: null, at: new Date().toISOString() });
  return { version: version + 1 };
}

/* stock repair */

const repair: RepairRow = {
  id: 12,
  kind: 'log_drift',
  label: 'Stored stock differs from the old log',
  stockItemId: 3021,
  name: 'Kalonji Oil 100 ml',
  unit: 'pc',
  action: 'set_qty',
  currentQty: '42.000',
  proposedQty: '31.000',
  currentCost: '620.0000',
  proposedCost: null,
  valueBefore: '26040.00',
  valueChange: '-6820.00',
  evidence: {
    lastCount: '2026-11-12',
    countedThen: '54',
    received: '60',
    sold: '72',
    shelf: '42',
    countedNow: '31',
    note: 'Breakage noted on 2 orders this month (PS-117902, PS-118011). Last short count of this item: 3 bottles, August.',
  },
  state: 'open',
  foundAt: minsAgo(120),
  decidedBy: null,
  decidedAt: null,
  note: null,
  version: 1,
};

export function demoStockRepairs(state: RepairState | undefined): { rows: RepairRow[]; total: number } {
  const d = decided.get(key('stock_repair', repair.id));
  const now: RepairRow = d ? { ...repair, state: d.status === 'approved' ? 'approved' : 'rejected', version: 2 } : repair;
  const rows = now.state === (state ?? 'open') ? [now] : [];
  return { rows, total: rows.length };
}

export function demoRepairApprove(id: number, _version: number) {
  decided.set(key('stock_repair', id), { status: 'approved', note: null, at: new Date().toISOString() });
  return { adjustmentId: 7781 };
}

export function demoRepairReject(id: number, _version: number): { ok: true } {
  decided.set(key('stock_repair', id), { status: 'rejected', note: null, at: new Date().toISOString() });
  return { ok: true };
}
