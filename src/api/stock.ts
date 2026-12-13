import { api } from './client';
import { demoCountSheet, demoSaveCount } from './demo/stock';

/*
 * Stock count (contract §10, growtize-node 50a163eb / #241): the portal's Stock › Count, opened to the phone.
 * - GET  /stock/count-sheet?q=&packaging=yes|no&offset=   stock: view · pages of 300, by name
 * - POST /stock/counts                                    stock: edit · **F** (the 15-minute confirmation, as §8) · key
 */

export type StockUnit = 'g' | 'ml' | 'pc';
/** One item on the sheet: `onHand` (3 decimals) is what the system holds now; send `version` and `onHand` back. */
export type SheetRow = { stockItemId: number; name: string; unit: StockUnit; packaging: boolean; onHand: string; version: number };
export type CountSheet = { total: number; rows: SheetRow[] };
export const SHEET_PAGE = 300;
/** Growtize takes 1 to 500 different items in one save. */
export const COUNT_MAX = 500;

/** `packaging`: true packing material only, false goods only, null both. */
export type SheetFilter = { q: string; packaging: boolean | null; offset: number };

export const getCountSheet = (f: SheetFilter) => {
  const q = f.q.trim();
  const query: Record<string, string | number> = {};
  if (q) query.q = q.slice(0, 100);
  if (f.packaging !== null) query.packaging = f.packaging ? 'yes' : 'no';
  if (f.offset) query.offset = f.offset;
  return api.get<CountSheet>('/stock/count-sheet', { query, demo: () => demoCountSheet(f) });
};

/** What was counted for an item, with the sheet row it was counted against (its version and on hand). */
export type Counted = { row: SheetRow; counted: string };
/** One outcome per item, in the order sent: ok+changed posted; ok alone the same as held; not ok refused (`error`). */
export type CountOutcome = { stockItemId: number; ok: boolean; changed: boolean; error: string | null };

/** **F key**. A new key for each Save tap; a retry with the same key and body answers the first answer. */
export const saveCount = (counts: Map<number, Counted>, note: string, key: string) => {
  const body = {
    items: [...counts.values()].map((c) => ({ stockItemId: c.row.stockItemId, counted: c.counted.replace(/,/g, '').trim(), version: c.row.version, onHand: c.row.onHand })),
    note: note.trim() || null,
    key,
  };
  return api.post<CountOutcome[]>('/stock/counts', body, { demo: () => demoSaveCount(body) });
};

/** What Growtize would refuse about one count, said before Save; null when it is fine. */
export function countProblem(v: string): string | null {
  const t = v.replace(/,/g, '').trim();
  if (!t) return 'Enter what you counted.';
  if (v.trim().length > 20) return 'That amount is too large.';
  if (t.startsWith('-')) return 'A count is 0 or more.';
  if (!/^\d+(\.\d+)?$/.test(t)) return 'Enter a number.';
  if (/\.\d{4,}$/.test(t)) return 'At most 3 decimals.';
  return null;
}

/** counted − on hand, in the item's unit (to 3 decimals). */
export function countDifference(row: Pick<SheetRow, 'onHand'>, counted: string): number {
  const d = Number(counted.replace(/,/g, '')) - Number(row.onHand);
  return Math.round(d * 1000) / 1000;
}

export function sortOutcomes(out: CountOutcome[]): { posted: number[]; same: number[]; refused: { stockItemId: number; error: string }[] } {
  return {
    posted: out.filter((o) => o.ok && o.changed).map((o) => o.stockItemId),
    same: out.filter((o) => o.ok && !o.changed).map((o) => o.stockItemId),
    refused: out.filter((o) => !o.ok).map((o) => ({ stockItemId: o.stockItemId, error: o.error ?? 'Not saved.' })),
  };
}
