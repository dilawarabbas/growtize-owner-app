import { profitAtPrice, suggestedBelowFloor } from './market';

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
