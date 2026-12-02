import { suggestedBelowFloor } from './market';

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
