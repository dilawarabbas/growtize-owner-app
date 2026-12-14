import { realisedOutcome, type RealisedOrder } from './orders';

const row = (over: Partial<RealisedOrder>): RealisedOrder =>
  ({ id: 1, orderNo: 'PS-1', storeId: 1, placedAt: '2026-12-01T07:00:00.000Z', state: 'returned', outcome: 'returned', city: null, courierName: 'Sonic', revenue: '1000.00', contribution: '-400.00', marginPercent: null, ...over }) as RealisedOrder;

describe('realisedOutcome', () => {
  it('shows a return not received yet apart from one received', () => {
    expect(realisedOutcome(row({ provisional: true }))).toBe('not_received');
    expect(realisedOutcome(row({ provisional: false }))).toBe('returned');
  });
  it('keeps the outcome when the server does not say (before Growtize #247)', () => {
    expect(realisedOutcome(row({}))).toBe('returned');
    expect(realisedOutcome(row({ outcome: 'delivered' }))).toBe('delivered');
    expect(realisedOutcome(row({ outcome: 'lost', provisional: false }))).toBe('lost');
  });
});
