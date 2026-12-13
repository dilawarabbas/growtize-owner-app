import { ApiError } from '../client';
import type { CompetitorFlag, CompetitorOffer, CompetitorSites, MarketRow, OwnerMarket, PriceBatch } from '../market';

/** Sample data from the design canvas (Market, MarketItem, PriceDraft, Competitors). Not real figures. */

type Query = Record<string, string | number | boolean | null | undefined>;

const HOUR = 3600_000;
const money = (n: number) => n.toFixed(2);
/** today 06:00 Pakistan time, as an ISO instant */
function todayAt(h: number, m: number): string {
  const pk = new Date(Date.now() + 5 * HOUR).toISOString().slice(0, 10);
  return new Date(Date.parse(`${pk}T00:00:00Z`) + (h - 5) * HOUR + m * 60_000).toISOString();
}

type Def = {
  id: number;
  product: string;
  size: string;
  qty: number;
  unit: 'g' | 'ml' | 'pc';
  flags: CompetitorFlag[];
  price: number;
  costs: [number, number, number];
  floor: number;
  lowest: number;
  median: number;
  suggested: number;
  beat: number;
  sold: number;
  stake: number;
  offers: { competitor: string; price: number; qty: number; state: 'suggested' | 'confirmed'; seen: string }[];
};

const DEFS: Def[] = [
  {
    id: 101, product: 'Kalonji Oil', size: '100 ml', qty: 100, unit: 'ml', flags: ['above_market', 'to_review'], price: 690, costs: [310, 45, 62], floor: 417, lowest: 625, median: 650, suggested: 649, beat: 619, sold: 1612, stake: 1_110_000,
    offers: [
      { competitor: 'Competitor A', price: 650, qty: 100, state: 'confirmed', seen: todayAt(6, 2) },
      { competitor: 'Competitor B', price: 1250, qty: 200, state: 'confirmed', seen: new Date(Date.now() - 26 * HOUR).toISOString() },
      { competitor: 'Competitor C', price: 720, qty: 100, state: 'suggested', seen: todayAt(6, 9) },
    ],
  },
  {
    id: 102, product: 'Honey', size: '500 g', qty: 500, unit: 'g', flags: ['above_market'], price: 1350, costs: [820, 90, 96], floor: 1006, lowest: 1190, median: 1280, suggested: 1290, beat: 1189, sold: 804, stake: 1_080_000,
    offers: [
      { competitor: 'Competitor A', price: 1280, qty: 500, state: 'confirmed', seen: todayAt(6, 2) },
      { competitor: 'Competitor D', price: 1190, qty: 500, state: 'confirmed', seen: todayAt(6, 11) },
      { competitor: 'Competitor B', price: 2700, qty: 1000, state: 'confirmed', seen: todayAt(6, 5) },
    ],
  },
  {
    id: 103, product: 'Moringa Powder', size: '200 g', qty: 200, unit: 'g', flags: ['below_market'], price: 520, costs: [250, 60, 48], floor: 358, lowest: 560, median: 640, suggested: 590, beat: 559, sold: 1095, stake: 570_000,
    offers: [
      { competitor: 'Competitor A', price: 560, qty: 200, state: 'confirmed', seen: todayAt(6, 2) },
      { competitor: 'Competitor C', price: 720, qty: 200, state: 'confirmed', seen: todayAt(6, 9) },
    ],
  },
  {
    id: 104, product: 'Desi Ghee', size: '1 kg', qty: 1000, unit: 'g', flags: ['below_cost'], price: 2750, costs: [2310, 180, 230], floor: 2720, lowest: 2690, median: 2900, suggested: 2980, beat: 2720, sold: 160, stake: 440_000,
    offers: [
      { competitor: 'Competitor B', price: 2690, qty: 1000, state: 'confirmed', seen: todayAt(6, 5) },
      { competitor: 'Competitor D', price: 3100, qty: 1000, state: 'confirmed', seen: todayAt(6, 11) },
    ],
  },
  {
    id: 105, product: 'Olive Oil', size: '250 ml', qty: 250, unit: 'ml', flags: ['below_floor'], price: 790, costs: [640, 70, 105], floor: 815, lowest: 990, median: 1120, suggested: 1140, beat: 1100, sold: 190, stake: 210_000,
    offers: [
      { competitor: 'Competitor A', price: 990, qty: 250, state: 'confirmed', seen: todayAt(6, 2) },
      { competitor: 'Competitor C', price: 2500, qty: 500, state: 'confirmed', seen: todayAt(6, 9) },
    ],
  },
  {
    id: 106, product: 'Black Seed Capsules', size: '60', qty: 60, unit: 'pc', flags: ['to_review'], price: 1450, costs: [760, 80, 140], floor: 980, lowest: 1380, median: 1500, suggested: 1480, beat: 1379, sold: 124, stake: 180_000,
    offers: [
      { competitor: 'Competitor B', price: 1380, qty: 60, state: 'suggested', seen: todayAt(6, 5) },
      { competitor: 'Competitor D', price: 1500, qty: 60, state: 'suggested', seen: todayAt(6, 11) },
    ],
  },
];

/** match decisions made in this demo session */
const decided = new Map<number, 'confirmed' | 'rejected'>();

function row(d: Def): MarketRow {
  const offers: CompetitorOffer[] = d.offers
    .map((o, i) => ({
      matchId: d.id * 10 + i,
      state: decided.get(d.id * 10 + i) === 'confirmed' ? ('confirmed' as const) : o.state,
      method: 'rule' as const,
      competitor: o.competitor,
      name: `${d.product} ${o.qty}${d.unit === 'pc' ? ' capsules' : ` ${d.unit}`}`,
      url: null,
      price: money(o.price),
      pack: { qty: o.qty.toFixed(3), unit: d.unit },
      inStock: true,
      comparable: money(Math.round((o.price * d.qty) / o.qty)),
      seen: o.seen,
    }))
    .filter((o) => decided.get(o.matchId) !== 'rejected')
    .sort((a, b) => Number(a.comparable) - Number(b.comparable));
  const full = d.costs[0] + d.costs[1] + d.costs[2];
  // as Growtize (13-12-2026): marketing 5% of our price; the nightly floor = full cost + 10% minimum profit, after
  // marketing, up to Rs 5; the suggested price and the price to beat the cheapest are never below it
  const marketing = Math.round(d.price * 0.05 * 100) / 100;
  const nightly = Math.ceil((full * 1.1) / 0.95 / 5) * 5;
  // the service's flags: to_review while a suggested match is left
  const flags: CompetitorFlag[] = [...d.flags.filter((f) => f !== 'to_review'), ...(offers.some((o) => o.state === 'suggested') ? (['to_review'] as const) : [])];
  return {
    catalogItemId: d.id,
    productId: d.id - 100,
    product: d.product,
    size: d.size,
    store: 'Pansari',
    storeId: 1,
    pack: { qty: d.qty.toFixed(3), unit: d.unit },
    price: money(d.price),
    purchaseCost: money(d.costs[0]),
    costFrom: 'supplier_price',
    fullCost: money(full),
    targetMarkup: 35,
    offers,
    basis: offers.some((o) => o.state === 'confirmed') ? 'confirmed' : 'suggested',
    costs: { purchase: money(d.costs[0]), packing: money(d.costs[1]), other: money(d.costs[2]) },
    marketing: money(marketing),
    profit: money(d.price - full - marketing),
    advice: {
      position: flags.includes('above_market') ? 'above_market' : flags.includes('below_market') ? 'below_market' : 'at_market',
      belowOurCost: flags.includes('below_cost'),
      marketBelowFloor: d.median < d.floor,
      lowest: money(d.lowest),
      median: money(d.median),
      floor: money(d.floor),
      nightlyFloor: money(nightly),
      suggested: money(Math.max(d.suggested, nightly)),
      beatCheapest: money(Math.max(d.beat, nightly)),
    },
    flags,
    sales30: { qty: d.sold, amount: money(d.stake) },
  };
}

export function demoMarket(query: Query): OwnerMarket {
  const store = query.store ? Number(query.store) : null;
  const flag = query.flag ? (String(query.flag) as CompetitorFlag) : null;
  const all = store && store !== 1 ? [] : DEFS.map(row);
  const rows = all.filter((r) => !flag || r.flags.includes(flag));
  const reviewLeft = all.filter((r) => r.flags.includes('to_review')).length;
  return {
    counts: { below_cost: 6, below_floor: 11, above_market: 23, below_market: 14, to_review: 7 + reviewLeft, no_comparable: 12 },
    rows,
    // the sample's six sizes stand for the design's 214 matched
    total: flag ? rows.length : all.length ? 214 : 0,
  };
}

export function demoMarketSize(catalogItemId: number): MarketRow {
  const d = DEFS.find((x) => x.id === catalogItemId);
  if (!d) throw new ApiError(404, 'LINE_NOT_FOUND', 'That size has no competitor comparison.');
  return row(d);
}

export function demoSites(): CompetitorSites {
  const site = (id: number, name: string, products: number, h: number, m: number) => ({ id, name, url: `https://competitor-${id}.example`, active: true, lastRunAt: todayAt(h, m), lastOkAt: todayAt(h, m), lastError: null, products, matched: Math.round(products * 0.4) });
  return {
    readsOn: true,
    sites: [
      site(1, 'Competitor A', 412, 6, 2),
      site(2, 'Competitor B', 388, 6, 5),
      site(3, 'Competitor C', 290, 6, 9),
      site(4, 'Competitor D', 145, 6, 11),
      { id: 5, name: 'Competitor E', url: 'https://competitor-5.example', active: true, lastRunAt: todayAt(6, 12), lastOkAt: new Date(Date.now() - 3 * 24 * HOUR).toISOString(), lastError: 'The site refused the reader', products: 210, matched: 64 },
    ],
  };
}

export function demoDecide(matchId: number, state: 'confirmed' | 'rejected'): void {
  decided.set(matchId, state);
}

export function demoCheck(): void {
  /* nothing to do in the demo */
}

let lastSizes = 0;

export function demoFromPrices(body: unknown): { id: number; sizes: number } {
  const b = body as { prices?: unknown[] } | undefined;
  lastSizes = b?.prices?.length ?? 0;
  return { id: 501, sizes: lastSizes };
}

export function demoApply(): { version: number; applied: number; skipped: number; bundles: number } {
  return { version: 2, applied: lastSizes, skipped: 0, bundles: 0 };
}

export function demoBatch(id: number): PriceBatch {
  return {
    id,
    storeId: 1,
    storeName: 'Pansari',
    status: 'draft',
    summary: 'Pansari · prices chosen in Competitor pricing',
    note: null,
    sizes: lastSizes,
    version: 1,
    createdAt: new Date().toISOString(),
    createdBy: 'Owner',
    appliedAt: null,
    appliedBy: null,
    undoneAt: null,
    rule: { mode: 'chosen' },
    totals: { raised: 0, lowered: 0, belowCostBefore: 0, belowCostAfter: 0, skipped: 0, bundles: 0 },
    leftOut: {},
    lines: [],
    offset: 0,
  };
}
