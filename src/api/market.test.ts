import { notCounted, profitAtPrice, suggestedBelowFloor, type CompetitorOffer, type CompetitorRow } from './market';

jest.mock('./client', () => ({ api: {} }));

const advice = (suggested: string | null, floor: string | null) => ({ suggested, floor });

describe('suggestedBelowFloor', () => {
  it('is true only when the suggested price is under our floor', () => {
    expect(suggestedBelowFloor(advice('1290.00', '1358.00'))).toBe(true);
    expect(suggestedBelowFloor(advice('1358.00', '1358.00'))).toBe(false);
    expect(suggestedBelowFloor(advice('1400.00', '1358.00'))).toBe(false);
  });

  it('is false when either price is missing', () => {
    expect(suggestedBelowFloor(advice(null, '1358.00'))).toBe(false);
    expect(suggestedBelowFloor(advice('1290.00', null))).toBe(false);
  });
});

describe('profitAtPrice', () => {
  it('gives the loss a sale and its share of our price when we sell below full cost', () => {
    expect(profitAtPrice('2750.00', '3000.00')).toEqual({ cost: 3000, amount: -250, pct: -250 / 2750 * 100 });
  });
  it('gives the profit a sale when we sell above full cost', () => {
    expect(profitAtPrice('1000.00', '800.00')).toEqual({ cost: 800, amount: 200, pct: 20 });
  });
  it('is null with no full cost, or no price to divide by', () => {
    expect(profitAtPrice('1000.00', null)).toBeNull();
    expect(profitAtPrice('0.00', '800.00')).toBeNull();
  });
});

const offer = (o: Partial<CompetitorOffer>): CompetitorOffer => ({ matchId: 1, state: 'confirmed', method: 'person', competitor: 'Shop A', name: '', url: null, price: '500', pack: { qty: '100', unit: 'ml' }, inStock: true, comparable: '500', seen: '2026-12-13T00:00:00Z', ...o });
const row = (offers: CompetitorOffer[], basis: CompetitorRow['basis'] = 'confirmed') => ({ pack: { qty: '100', unit: 'ml' }, basis, offers }) as unknown as CompetitorRow;

describe('notCounted (why the lowest and median leave an offer out, as Growtize does)', () => {
  it('counts an in-stock offer of the basis kind in our unit', () => {
    const o = offer({});
    expect(notCounted(row([o]), o)).toBeNull();
  });
  it('leaves out an offer that is out of stock, has no pack, or is in another unit', () => {
    const a = offer({ inStock: false });
    const b = offer({ matchId: 2, pack: null });
    const c = offer({ matchId: 3, pack: { qty: '100', unit: 'g' } });
    const r = row([a, b, c]);
    expect(notCounted(r, a)).toBe('out of stock');
    expect(notCounted(r, b)).toBe('pack size not known');
    expect(notCounted(r, c)).toBe('sold by another unit');
  });
  it('leaves out suggested matches when the figures rest on confirmed ones', () => {
    const s = offer({ matchId: 2, state: 'suggested', competitor: 'Shop B' });
    expect(notCounted(row([offer({}), s]), s)).toBe('match not checked yet');
  });
  it('counts one size per shop: the one nearest ours', () => {
    const near = offer({ matchId: 1, pack: { qty: '120', unit: 'ml' } });
    const far = offer({ matchId: 2, pack: { qty: '500', unit: 'ml' } });
    const r = row([far, near]);
    expect(notCounted(r, near)).toBeNull();
    expect(notCounted(r, far)).toBe('another of their sizes is nearer ours');
  });
});
