import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { toNumber } from '@/lib/format';
import { api } from './client';
import { demoApply, demoBatch, demoCheck, demoDecide, demoFromPrices, demoMarket, demoMarketSize, demoSites } from './demo/market';

/**
 * Market: competitor prices and price drafts.
 * - OWNER (contract §2, row 21): GET /owner/market?store=&flag=&offset=: the competitor pricing counts and each size
 *   (the competitor-pricing row) with its flags and last 30 days' sales, ranked by them (sales at stake), 50 a page;
 *   GET /owner/market/:catalogItemId: one such row (the size detail), 404 when the report has no such size.
 * - EXISTING (§7): /reports/competitor-pricing/sites, /matches/:id, /check (packages/db/src/catalog/competitors.ts) and
 *   /catalog/pricing/from-prices then /:id/apply (packages/db/src/catalog/pricing.ts).
 */

export type CompetitorFlag = 'below_cost' | 'above_market' | 'below_market' | 'below_floor' | 'to_review';
export type PricePosition = 'cheapest' | 'below_market' | 'at_market' | 'above_market' | 'dearest' | 'alone';
type Pack = { qty: string; unit: 'g' | 'ml' | 'pc' };

export type CompetitorOffer = {
  matchId: number;
  state: 'suggested' | 'confirmed';
  method: 'rule' | 'ai' | 'person';
  /** the competitor's name, as set in Growtize */
  competitor: string;
  name: string;
  url: string | null;
  price: string;
  pack: Pack | null;
  inStock: boolean;
  /** its price scaled to our pack (null when the pack is unknown or in another unit) */
  comparable: string | null;
  /** ISO time it was last seen on the site */
  seen: string;
};

/** One of our sizes against its matched offers (CompetitorRow in growtize-node). */
export type CompetitorRow = {
  catalogItemId: number;
  productId: number | null;
  product: string;
  size: string;
  store: string;
  storeId: number;
  pack: Pack | null;
  price: string;
  purchaseCost: string | null;
  /** in the service's row; not in the contract's list of main fields */
  costFrom?: string | null;
  fullCost: string | null;
  targetMarkup: number | null;
  offers: CompetitorOffer[];
  basis: 'confirmed' | 'suggested';
  /** the full cost in parts: the default supplier's price, packing, and the rest (wastage, cleaning, shipment, overhead, labour) */
  costs: { purchase: string | null; packing: string; other: string } | null;
  /** marketing's share of our price (Settings › Costing), and what a sale leaves: price − full cost − marketing (13-12-2026) */
  marketing: string | null;
  profit: string | null;
  advice: {
    position: PricePosition;
    belowOurCost: boolean;
    marketBelowFloor: boolean;
    lowest: string | null;
    median: string | null;
    floor: string | null;
    /** the lowest price nightly pricing keeps (full cost + minimum profit, after marketing); suggested and beatCheapest are never below it */
    nightlyFloor: string | null;
    suggested: string | null;
    beatCheapest: string | null;
  };
};

/** Growtize's suggested price is under the floor (the full cost); Growtize never suggests that now, so this is a guard. */
export const suggestedBelowFloor = (a: { suggested: string | null; floor: string | null }) =>
  a.suggested !== null && a.floor !== null && toNumber(a.suggested) < toNumber(a.floor);

/**
 * What one sale at our price leaves: Growtize's profit (price − full cost − marketing) when it sends one, else the price
 * over the full cost; rupees, and as a share of our price (negative is a loss). `marketing` null: not taken off.
 */
export function profitOf(r: Pick<CompetitorRow, 'price' | 'fullCost' | 'marketing' | 'profit'>): { cost: number; marketing: number | null; amount: number; pct: number } | null {
  const p = toNumber(r.price);
  if (r.fullCost === null || p <= 0) return null;
  const cost = toNumber(r.fullCost);
  const after = r.profit !== null && r.marketing !== null;
  const amount = after ? toNumber(r.profit) : p - cost;
  return { cost, marketing: after ? toNumber(r.marketing) : null, amount, pct: (amount / p) * 100 };
}

const packDistance = (a: Pack | null, b: Pack | null) => (!a || !b ? 1e15 : Math.abs(Math.log(Number(a.qty) / Number(b.qty))));

/**
 * Why the lowest and median leave this offer out, or null when it is counted. Follows Growtize's rule
 * (packages/db/src/catalog/competitors.ts): in stock, a known pack in our unit, a match of the row's basis
 * (confirmed when any is), and one size per shop, the one nearest our pack.
 */
export function notCounted(r: Pick<CompetitorRow, 'pack' | 'basis' | 'offers'>, o: CompetitorOffer): string | null {
  if (!r.pack) return null;
  if (!o.inStock) return 'out of stock';
  if (!o.pack) return 'pack size not known';
  if (o.pack.unit !== r.pack.unit) return 'sold by another unit';
  if (o.state !== r.basis) return 'match not checked yet';
  const mine = packDistance(r.pack, o.pack);
  const nearer = r.offers.some(
    (x) => x.matchId !== o.matchId && x.competitor === o.competitor && x.inStock && x.pack && x.pack.unit === r.pack!.unit && x.state === r.basis && packDistance(r.pack, x.pack) < mine,
  );
  return nearer ? 'another of their sizes is nearer ours' : null;
}

export type FlagCounts = Record<CompetitorFlag | 'no_comparable', number>;

/** A size on the Market list: the report's row with the service's flags and its last 30 days' sales. */
export type MarketRow = CompetitorRow & {
  /** the competitor pricing service's own rules (the same that make `counts` and `flag=`) */
  flags: CompetitorFlag[];
  /** the last 30 Pakistan days' sales of this size: what is at stake */
  sales30: { qty: number; amount: string };
};

/** GET /owner/market: counts as the report's, the rows asked for (flag, store), most sales at stake first. */
export type OwnerMarket = { counts: FlagCounts; rows: MarketRow[]; total: number };

export const MARKET_PAGE = 50;

export const getMarket = (f: { store?: number | null; flag?: CompetitorFlag | null; offset?: number }) =>
  api.get<OwnerMarket>('/owner/market', {
    query: { store: f.store ?? undefined, flag: f.flag ?? undefined, offset: f.offset || undefined },
    demo: ({ query }) => demoMarket(query),
  });

/** GET /owner/market/:catalogItemId: one size (every matched offer, costs, floor, suggested price, price to beat the cheapest). 404: no such size. */
export const getMarketSize = (catalogItemId: number) => api.get<MarketRow>(`/owner/market/${catalogItemId}`, { demo: () => demoMarketSize(catalogItemId) });

export type CompetitorSite = { id: number; name: string; url: string; active: boolean; lastRunAt: string | null; lastOkAt: string | null; lastError: string | null; products: number; matched: number };
export type CompetitorSites = { readsOn: boolean; sites: CompetitorSite[] };

export const getSites = () => api.get<CompetitorSites>('/reports/competitor-pricing/sites', { demo: () => demoSites() });

/** Confirm or reject a suggested match (catalog edit in the size's store). 204. */
export const decideMatch = (matchId: number, state: 'confirmed' | 'rejected') =>
  api.post<void>(`/reports/competitor-pricing/matches/${matchId}`, { state }, { demo: () => demoDecide(matchId, state) });

/** Read every competitor on the worker's next turn (owner). 204. */
export const checkNow = () => api.post<void>('/reports/competitor-pricing/check', undefined, { demo: () => demoCheck() });

/** A draft price change from prices chosen size by size. Prices are rupees as decimal text. */
export const draftFromPrices = (storeId: number, prices: { catalogItemId: number; price: string }[], note: string | null) =>
  api.post<{ id: number; sizes: number }>('/catalog/pricing/from-prices', { storeId, prices, note }, { demo: ({ body }) => demoFromPrices(body) });

export type PriceBatch = {
  id: number;
  storeId: number;
  storeName: string;
  status: 'draft' | 'pending' | 'applied' | 'undone' | 'discarded';
  summary: string;
  note: string | null;
  sizes: number;
  version: number;
  createdAt: string;
  createdBy: string;
  appliedAt: string | null;
  appliedBy: string | null;
  undoneAt: string | null;
  rule: unknown;
  totals: { raised: number; lowered: number; belowCostBefore: number; belowCostAfter: number; skipped: number; bundles: number };
  leftOut: Record<string, number>;
  lines: { catalogItemId: number; name: string; sku: string | null; productId: number | null; oldPrice: string; newPrice: string; cost: string | null; markupBefore: number | null; markupAfter: number | null; outcome: string }[];
  offset: number;
};

/** One price change (from-prices does not return the version, so it is read here before applying). */
export const getPriceBatch = (id: number) => api.get<PriceBatch>(`/catalog/pricing/${id}`, { demo: () => demoBatch(id) });

/** Apply a draft (money action: the client asks for the fingerprint when Growtize answers FINGERPRINT_NEEDED). */
export const applyPriceBatch = (id: number, version: number) =>
  api.post<{ version: number; applied: number; skipped: number; bundles: number }>(`/catalog/pricing/${id}/apply`, { version }, { demo: () => demoApply() });

/* ---------- shared wording ---------- */

export const FLAG_LABEL: Record<CompetitorFlag, string> = {
  // below_floor: our price is under the floor, which is the full cost (growtize-node catalog/competitors.ts: a loss on
  // every sale); below_cost: a competitor's cheapest is under our full cost (advice.belowOurCost)
  below_cost: 'Competitor under our cost',
  below_floor: 'Selling at a loss',
  above_market: 'Above the market',
  below_market: 'Room to raise',
  to_review: 'Matches to review',
};

export const POSITION_LABEL: Record<PricePosition, string> = {
  cheapest: 'Cheapest',
  below_market: 'Below the market',
  at_market: 'At the market',
  above_market: 'Above the market',
  dearest: 'Dearest',
  alone: 'No comparable offer',
};

/** "Kalonji Oil 100 ml": the product and its size. */
export const sizeName = (r: Pick<CompetitorRow, 'product' | 'size'>) => (r.size && !r.product.includes(r.size) ? `${r.product} ${r.size}` : r.product);

/**
 * Sizes already loaded under ['market', …] (the Market list's pages, its summary, a size's detail, the price draft's
 * lookups), by id: the detail and the price draft read names, costs and 30 days' sales from here instead of asking again.
 */
export function cachedSizes(qc: QueryClient): Map<number, MarketRow> {
  const out = new Map<number, MarketRow>();
  const add = (r: MarketRow) => out.set(r.catalogItemId, r);
  for (const [, data] of qc.getQueriesData<unknown>({ queryKey: ['market'] })) {
    if (!data || typeof data !== 'object') continue;
    if (Array.isArray(data)) {
      (data as unknown[]).forEach((r) => r && typeof (r as MarketRow).catalogItemId === 'number' && add(r as MarketRow));
      continue;
    }
    const d = data as Partial<InfiniteData<OwnerMarket>> & Partial<OwnerMarket> & Partial<MarketRow>;
    if (Array.isArray(d.pages)) d.pages.forEach((pg) => pg.rows.forEach(add));
    else if (Array.isArray(d.rows)) d.rows.forEach(add);
    else if (typeof d.catalogItemId === 'number') add(d as MarketRow);
  }
  return out;
}

/** "100 ml", "1 kg", "60 pieces" */
export function packText(p: { qty: string; unit: 'g' | 'ml' | 'pc' } | null): string {
  if (!p) return 'pack not known';
  const n = Number(p.qty);
  if (p.unit === 'pc') return `${n} ${n === 1 ? 'piece' : 'pieces'}`;
  if (n >= 1000 && n % 100 === 0) return `${n / 1000} ${p.unit === 'g' ? 'kg' : 'litre'}`;
  return `${n} ${p.unit}`;
}
