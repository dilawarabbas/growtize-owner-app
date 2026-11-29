import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { api } from './client';
import { demoApply, demoBatch, demoCheck, demoCompetitorPricing, demoDecide, demoFromPrices, demoMarket, demoSites } from './demo/market';

/**
 * Market: competitor prices and price drafts.
 * - NEW: GET /owner/market?store=&flag=&offset= (PULSE-CONTRACT.md §2): the competitor pricing counts and each size
 *   (the competitor-pricing row) with its last 30 days' sales, ranked by them (sales at stake). 100 a page (as the report).
 * - EXISTING: /reports/competitor-pricing (the report, filtered by q for one size's detail), /sites, /matches/:id,
 *   /check (packages/db/src/catalog/competitors.ts) and /catalog/pricing/from-prices then /:id/apply
 *   (packages/db/src/catalog/pricing.ts).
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
  /** the full cost in parts: the default supplier's price, packing, and the rest (wastage, cleaning, shipment, overhead) */
  costs: { purchase: string | null; packing: string; other: string } | null;
  advice: {
    position: PricePosition;
    belowOurCost: boolean;
    marketBelowFloor: boolean;
    lowest: string | null;
    median: string | null;
    floor: string | null;
    suggested: string | null;
    beatCheapest: string | null;
  };
};

export type FlagCounts = Record<CompetitorFlag | 'no_comparable', number>;

/** GET /reports/competitor-pricing (existing) */
export type CompetitorReport = { rows: CompetitorRow[]; total: number; counts: FlagCounts };

/** A size on the Market list: the report's row with its last 30 days' sales (new). */
export type MarketRow = CompetitorRow & {
  /** the last 30 Pakistan days' sales of this size: what is at stake */
  sales30: { qty: number; amount: string };
};

/** GET /owner/market (new): counts as the report's, the rows asked for (flag, store), most sales at stake first. */
export type OwnerMarket = { counts: FlagCounts; rows: MarketRow[]; total: number };

export const MARKET_PAGE = 100;

export const getMarket = (f: { store?: number | null; flag?: CompetitorFlag | null; offset?: number }) =>
  api.get<OwnerMarket>('/owner/market', {
    query: { store: f.store ?? undefined, flag: f.flag ?? undefined, offset: f.offset || undefined },
    demo: ({ query }) => demoMarket(query),
  });

/** The existing report, narrowed by a product name (it has no id filter): used to read one size's detail. */
export const getCompetitorPricing = (q: string) =>
  api.get<CompetitorReport>('/reports/competitor-pricing', { query: { q: q.slice(0, 100) }, demo: ({ query }) => demoCompetitorPricing(query) });

/** The flags a size carries, worked out as the report's service does (CompetitorPricing.report → flagged). */
export function flagsOf(r: CompetitorRow): CompetitorFlag[] {
  const out: CompetitorFlag[] = [];
  if (r.advice.belowOurCost) out.push('below_cost');
  if (r.advice.floor !== null && Number(r.price) < Number(r.advice.floor)) out.push('below_floor');
  if (r.advice.position === 'above_market' || r.advice.position === 'dearest') out.push('above_market');
  if (r.advice.position === 'below_market' || r.advice.position === 'cheapest') out.push('below_market');
  if (r.offers.some((o) => o.state === 'suggested')) out.push('to_review');
  return out;
}

/** One size, found in the report by its id. null: no longer matched (or the name changed). */
export async function getCompetitorRow(catalogItemId: number, q: string): Promise<CompetitorRow | null> {
  const r = await getCompetitorPricing(q);
  return r.rows.find((x) => x.catalogItemId === catalogItemId) ?? null;
}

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
  below_cost: 'Below our cost',
  below_floor: 'Below our floor',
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
 * Sizes already loaded under ['market', …] (the Market list's pages, its summary, a size's detail), by id: the detail and
 * the price draft read names, costs and 30 days' sales from here instead of asking again.
 */
export function cachedSizes(qc: QueryClient): Map<number, CompetitorRow & { sales30?: MarketRow['sales30'] }> {
  const out = new Map<number, CompetitorRow & { sales30?: MarketRow['sales30'] }>();
  const add = (r: CompetitorRow & { sales30?: MarketRow['sales30'] }) => {
    const had = out.get(r.catalogItemId);
    out.set(r.catalogItemId, had?.sales30 && !r.sales30 ? { ...r, sales30: had.sales30 } : r);
  };
  for (const [, data] of qc.getQueriesData<unknown>({ queryKey: ['market'] })) {
    if (!data || typeof data !== 'object') continue;
    const d = data as Partial<InfiniteData<OwnerMarket>> & Partial<OwnerMarket> & Partial<CompetitorRow>;
    if (Array.isArray(d.pages)) d.pages.forEach((pg) => pg.rows.forEach(add));
    else if (Array.isArray(d.rows)) d.rows.forEach(add);
    else if (typeof d.catalogItemId === 'number') add(d as CompetitorRow);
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
