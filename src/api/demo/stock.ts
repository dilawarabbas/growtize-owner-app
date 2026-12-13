import { ApiError } from '../client';
import type { CountOutcome, CountSheet, SheetFilter, SheetRow } from '../stock';

/** Sample stock for the count sheet. Not real figures. `reserved`: held for orders (a count below it is refused, as Growtize). */
type Item = SheetRow & { reserved: number };
const items: Item[] = [
  ['Amla Powder 200 g', 'pc', false, 84, 0],
  ['Bottle 100 ml amber', 'pc', true, 1260, 0],
  ['Bottle 250 ml clear', 'pc', true, 740, 0],
  ['Box, small (courier)', 'pc', true, 2100, 0],
  ['Coconut Oil (bulk)', 'ml', false, 48500, 0],
  ['Honey 500 g', 'pc', false, 132, 18],
  ['Honey, raw (bulk)', 'g', false, 86250.5, 0],
  ['Kalonji Oil 100 ml', 'pc', false, 210, 40],
  ['Kalonji seeds (bulk)', 'g', false, 31800, 0],
  ['Label roll, Pansari', 'pc', true, 14, 0],
  ['Moringa Powder 200 g', 'pc', false, 96, 6],
  ['Olive Oil 250 ml', 'pc', false, 58, 4],
  ['Rose Water 250 ml', 'pc', false, 0, 0],
  ['Shrink sleeve 100 ml', 'pc', true, 3400, 0],
  ['Tape, brown', 'pc', true, 22, 0],
].map(([name, unit, packaging, onHand, reserved], i) => ({
  stockItemId: 51 + i,
  name: name as string,
  unit: unit as SheetRow['unit'],
  packaging: packaging as boolean,
  onHand: (onHand as number).toFixed(3),
  version: 3,
  reserved: reserved as number,
}));

const PAGE = 300;

export function demoCountSheet(f: SheetFilter): CountSheet {
  const q = f.q.trim().toLowerCase();
  const all = items.filter((r) => (!q || r.name.toLowerCase().includes(q)) && (f.packaging === null || r.packaging === f.packaging));
  return { total: all.length, rows: all.slice(f.offset, f.offset + PAGE).map(({ reserved: _r, ...row }) => ({ ...row })) };
}

type Body = { items: { stockItemId: number; counted: string; version: number; onHand?: string }[]; note: string | null; key: string };
const answers = new Map<string, { body: string; out: CountOutcome[] }>();

/** As Growtize: each item on its own; a moved item, a bad number or a count below what is reserved is refused alone. */
export function demoSaveCount(b: Body): CountOutcome[] {
  const sent = JSON.stringify(b.items) + (b.note ?? '');
  const again = answers.get(b.key);
  if (again) {
    if (again.body !== sent) throw new ApiError(409, 'ACTION_NOT_ALLOWED', 'This tap was already used for something else. Try again.');
    return again.out.map((o) => ({ ...o }));
  }
  const ids = b.items.map((i) => i.stockItemId);
  if (!ids.length || ids.length > 500 || new Set(ids).size !== ids.length) throw new ApiError(409, 'ACTION_NOT_ALLOWED', 'Count 1 to 500 different items at once.');
  const out = b.items.map((i): CountOutcome => {
    const it = items.find((x) => x.stockItemId === i.stockItemId);
    const refuse = (error: string): CountOutcome => ({ stockItemId: i.stockItemId, ok: false, changed: false, error });
    if (!it) return refuse(`Stock item ${i.stockItemId} not found.`);
    if (it.version !== i.version && it.onHand !== i.onHand) return refuse(`The stock of ${it.name} changed a moment ago. Look at it again, then try again.`);
    if (!/^\d+(\.\d{1,3})?$/.test(i.counted)) return refuse('What was counted is not a number (at most 3 decimals).');
    const n = Number(i.counted);
    if (n < it.reserved) return refuse(`${n} counted is less than the ${it.reserved} reserved for orders or held by planned production batches; count again or release them first.`);
    if (n === Number(it.onHand)) return { stockItemId: i.stockItemId, ok: true, changed: false, error: null };
    it.onHand = n.toFixed(3);
    it.version += 1;
    return { stockItemId: i.stockItemId, ok: true, changed: true, error: null };
  });
  answers.set(b.key, { body: sent, out });
  return out.map((o) => ({ ...o }));
}
