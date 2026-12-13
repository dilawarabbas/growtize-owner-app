import { api } from './client';
import * as s from './stock';

jest.mock('@/config', () => ({ API_BASE: 'https://portal.growtize.com/api/v2', DEMO: false }));
jest.mock('./client', () => ({ api: { get: jest.fn(async () => ({ total: 0, rows: [] })), post: jest.fn(async () => []) } }));

const get = api.get as jest.Mock;
const post = api.post as jest.Mock;
const row = (id: number, onHand = '1000.000', version = 4): s.SheetRow => ({ stockItemId: id, name: `Item ${id}`, unit: 'g', packaging: false, onHand, version });

describe('Stock count calls (contract §10)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads the sheet with only the filters given', async () => {
    await s.getCountSheet({ q: '  kalonji ', packaging: null, offset: 0 });
    await s.getCountSheet({ q: '', packaging: true, offset: 300 });
    expect(get.mock.calls.map((c) => [c[0], c[1].query])).toEqual([
      ['/stock/count-sheet', { q: 'kalonji' }],
      ['/stock/count-sheet', { packaging: 'yes', offset: 300 }],
    ]);
  });

  it('saves every counted item with the sheet’s version and on hand, a note or null, and the key', async () => {
    const counts = new Map([
      [51, { row: row(51), counted: '1,250' }],
      [52, { row: row(52, '20.000', 9), counted: '0' }],
    ]);
    await s.saveCount(counts, '  Shelf count ', 'key-12345678');
    expect(post).toHaveBeenCalledWith(
      '/stock/counts',
      {
        items: [
          { stockItemId: 51, counted: '1250', version: 4, onHand: '1000.000' },
          { stockItemId: 52, counted: '0', version: 9, onHand: '20.000' },
        ],
        note: 'Shelf count',
        key: 'key-12345678',
      },
      expect.anything(),
    );
    await s.saveCount(counts, '   ', 'key-12345679');
    expect(post.mock.calls[1][1].note).toBeNull();
  });
});

describe('countProblem: what Growtize would refuse, said before Save', () => {
  it('accepts 0 or more with at most 3 decimals, commas allowed', () => {
    for (const v of ['0', '950', '1,250', '12.5', '0.125']) expect(s.countProblem(v)).toBeNull();
  });
  it('refuses what is not a count', () => {
    expect(s.countProblem('')).toBe('Enter what you counted.');
    expect(s.countProblem('-3')).toBe('A count is 0 or more.');
    expect(s.countProblem('1.2345')).toBe('At most 3 decimals.');
    expect(s.countProblem('abc')).toBe('Enter a number.');
    expect(s.countProblem('1'.repeat(21))).toBe('That amount is too large.');
  });
});

describe('countDifference: counted against on hand, in the item’s unit', () => {
  it('is the signed difference', () => {
    expect(s.countDifference(row(1, '1000.000'), '950')).toBe(-50);
    expect(s.countDifference(row(1, '1000.000'), '1,000')).toBe(0);
    expect(s.countDifference(row(1, '2.500'), '3')).toBe(0.5);
  });
});

describe('the outcome of a save', () => {
  it('sorts outcomes into posted, same and refused, with the refusal text', () => {
    const out = s.sortOutcomes([
      { stockItemId: 1, ok: true, changed: true, error: null },
      { stockItemId: 2, ok: true, changed: false, error: null },
      { stockItemId: 3, ok: false, changed: false, error: 'The stock of X changed a moment ago. Look at it again, then try again.' },
    ]);
    expect(out.posted).toEqual([1]);
    expect(out.same).toEqual([2]);
    expect(out.refused).toEqual([{ stockItemId: 3, error: 'The stock of X changed a moment ago. Look at it again, then try again.' }]);
  });
});
